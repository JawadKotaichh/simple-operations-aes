import { sqliteDatabase, postgresDatabase } from './database.mjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const digest = token => createHash('sha256').update(token).digest('hex');

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const schema = `
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL,
      revision INTEGER NOT NULL, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS records_owner ON records (owner);
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT NOT NULL REFERENCES records (id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, payload BLOB NOT NULL, replaced INTEGER,
      PRIMARY KEY (id, revision)
    );
    CREATE TABLE IF NOT EXISTS links (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL,
      token_digest TEXT UNIQUE NOT NULL, payload BLOB,
      expires INTEGER NOT NULL, max_requests INTEGER,
      requests INTEGER NOT NULL DEFAULT 0, revoked INTEGER
    );
    CREATE INDEX IF NOT EXISTS links_owner ON links (owner);
    CREATE TABLE IF NOT EXISTS accesses (
      link TEXT NOT NULL REFERENCES links (id) ON DELETE CASCADE, accessed INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS accesses_link ON accesses (link, accessed);
    CREATE TABLE IF NOT EXISTS media_allocations (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, bytes INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS media_allocations_owner ON media_allocations (owner);
    CREATE TABLE IF NOT EXISTS media_pending (
      id TEXT PRIMARY KEY REFERENCES media_allocations (id) ON DELETE CASCADE, started INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS retired_accounts (owner TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      owner TEXT NOT NULL, device TEXT NOT NULL, id TEXT UNIQUE NOT NULL, subscription TEXT NOT NULL,
      PRIMARY KEY(owner, device)
    );
  `;

export function openStore(path, policy, now = Date.now) {
  return storeFor(sqliteDatabase(path, schema), policy, now);
}

export async function openPostgresStore(url, policy, now = Date.now) {
  return storeFor(await postgresDatabase(url, schema), policy, now);
}

function storeFor(db, policy, now) {
  const operations = ({ get, all, run }) => {
    async function sweep(time) {
      await run('DELETE FROM accesses WHERE accessed <= ?', time - policy.accessRetention);
      await run('UPDATE links SET payload = NULL WHERE payload IS NOT NULL AND expires <= ?', time);
      await run('DELETE FROM links WHERE payload IS NULL AND coalesce(revoked, expires) <= ?', time - policy.accessRetention);
      await run('DELETE FROM versions WHERE replaced <= ?', time - policy.versionRetention);
    }
    async function usage(owner) {
      return (await get(`
        SELECT CAST(coalesce((SELECT sum(length(v.payload)) FROM versions v
          JOIN records r ON r.id = v.id WHERE r.owner = ?), 0)
        + coalesce((SELECT sum(length(payload)) FROM links WHERE owner = ?), 0)
        + coalesce((SELECT sum(bytes) FROM media_allocations WHERE owner = ?), 0) AS BIGINT) AS bytes
      `, owner, owner, owner)).bytes;
    }
    async function requireSpace(owner, bytes) {
      if (await retired(owner)) throw new RequestError(403, 'This account was deleted.');
      if (await usage(owner) + bytes > policy.quotaBytes) throw new RequestError(413, 'Ciphertext storage quota exceeded.');
    }
    const retired = async owner => Boolean(await get('SELECT 1 FROM retired_accounts WHERE owner IN (?, ?)', digest(owner), owner));
    async function record(owner, id) {
      const result = await get('SELECT id, kind, revision, updated FROM records WHERE owner = ? AND id = ?', owner, id);
      if (!result) throw new RequestError(404, 'Record unavailable.');
      return result;
    }
    const workshop = (owner, kind) =>
      get('SELECT id, kind, revision, updated FROM records WHERE owner = ? AND kind = ?', owner, kind);
    return {
      healthy: () => get('SELECT 1'),
      storageMetrics: () => get(`SELECT
        CAST(coalesce((SELECT sum(length(payload)) FROM versions), 0) AS BIGINT) AS vault_bytes,
        CAST(coalesce((SELECT sum(length(payload)) FROM links), 0) AS BIGINT) AS share_bytes,
        CAST(coalesce((SELECT sum(bytes) FROM media_allocations), 0) AS BIGINT) AS reserved_media_bytes,
        (SELECT count(*) FROM media_pending) AS pending_media_allocations`),
      sweep: () => sweep(now()),
      usage,
      retired,
      workshop,
      pushForDevice: (owner, device) => get('SELECT id, subscription FROM push_subscriptions WHERE owner = ? AND device = ?', owner, device),
      pushById: id => get('SELECT subscription FROM push_subscriptions WHERE id = ?', id),
      async savePush(owner, device, id, subscription) {
        if (await retired(owner)) throw new RequestError(403, 'This account was deleted.');
        await run('INSERT INTO push_subscriptions VALUES (?, ?, ?, ?) ON CONFLICT(owner, device) DO UPDATE SET subscription = excluded.subscription',
          owner, device, id, subscription);
      },
      async removePush(id, subscription) {
        const deleted = subscription === undefined ? await run('DELETE FROM push_subscriptions WHERE id = ?', id) :
          await run('DELETE FROM push_subscriptions WHERE id = ? AND subscription = ?', id, subscription);
        return Boolean(deleted.changes);
      },
      async retire(owner) {
        await run('INSERT INTO retired_accounts VALUES (?) ON CONFLICT DO NOTHING', digest(owner));
        await run('DELETE FROM retired_accounts WHERE owner = ?', owner);
        await run('DELETE FROM records WHERE owner = ?', owner);
        await run('DELETE FROM links WHERE owner = ?', owner);
        await run('DELETE FROM media_allocations WHERE owner = ?', owner);
        await run('DELETE FROM push_subscriptions WHERE owner = ?', owner);
      },
      async reserveMedia(owner, bytes) {
        await sweep(now());
        await requireSpace(owner, bytes);
        const id = randomUUID();
        await run('INSERT INTO media_allocations VALUES (?, ?, ?)', id, owner, bytes);
        await run('INSERT INTO media_pending VALUES (?, ?)', id, now());
        return id;
      },
      async releaseRejectedMedia(id) {
        await run('DELETE FROM media_allocations WHERE id = ?', id);
      },
      mediaOwners: () => all('SELECT DISTINCT owner FROM media_allocations ORDER BY owner'),
      async mediaSnapshot(owner) {
        const rows = await all(`SELECT a.id, p.started FROM media_allocations a
          LEFT JOIN media_pending p ON p.id = a.id WHERE a.owner = ? ORDER BY a.id`, owner);
        if (rows.some(row => row.started !== null && row.started > now() - 300_000)) return null;
        return rows.map(row => row.id);
      },
      async reconcileMedia(owner, snapshot, bytes) {
        if (await retired(owner)) return false;
        const rows = await all('SELECT id FROM media_allocations WHERE owner = ? ORDER BY id', owner);
        if (JSON.stringify(rows.map(row => row.id)) !== JSON.stringify(snapshot)) return false;
        await run('DELETE FROM media_allocations WHERE owner = ?', owner);
        if (bytes) await run('INSERT INTO media_allocations VALUES (?, ?, ?)', randomUUID(), owner, bytes);
        return true;
      },
      list: owner => all('SELECT id, kind, revision, updated FROM records WHERE owner = ? ORDER BY updated DESC, id', owner),
      async versions(owner, id) {
        await record(owner, id);
        return all('SELECT revision, replaced FROM versions WHERE id = ? ORDER BY revision DESC', id);
      },
      async read(owner, id, revision) {
        const current = await record(owner, id);
        const result = await get('SELECT payload FROM versions WHERE id = ? AND revision = ?', id, revision ?? current.revision);
        if (!result) throw new RequestError(404, 'Revision unavailable.');
        return result.payload;
      },
      async write(owner, { id = randomUUID(), expected, expectedId, kind, payload }) {
        const time = now();
        await sweep(time);
        if (kind.startsWith('workshop-')) {
          const current = await workshop(owner, kind);
          if ((current?.revision ?? 0) !== expected || current?.id !== expectedId) {
            throw new RequestError(409, 'Workshop revision changed.');
          }
          if (current) id = current.id;
          else expected = undefined;
        }
        if (expected === undefined) {
          if ((await get('SELECT count(*) AS count FROM records WHERE owner = ?', owner)).count >= 200) {
            throw new RequestError(409, 'Record limit reached.');
          }
          await run('INSERT INTO records VALUES (?, ?, ?, 1, ?)', id, owner, kind, time);
        } else {
          const current = await record(owner, id);
          if (current.revision !== expected) throw new RequestError(409, 'Cloud revision changed.');
          if (current.kind !== kind) throw new RequestError(400, 'Record category cannot change.');
          const count = (await get('SELECT count(*) AS count FROM versions WHERE id = ?', id)).count;
          if (count >= 30) {
            if (!kind.startsWith('workshop-')) throw new RequestError(409, 'Revision limit reached. Save a separate copy.');
            await run('DELETE FROM versions WHERE id = ? AND revision = (SELECT min(revision) FROM versions WHERE id = ?)', id, id);
          }
          await run('UPDATE versions SET replaced = ? WHERE id = ? AND revision = ?', time, id, expected);
          await run('UPDATE records SET revision = ?, updated = ? WHERE id = ?', expected + 1, time, id);
        }
        await requireSpace(owner, payload.byteLength);
        await run('INSERT INTO versions (id, revision, payload) VALUES (?, ?, ?)', id, (expected ?? 0) + 1, payload);
        return await record(owner, id);
      },
      async remove(owner, id, expected) {
        const deleted = await run('DELETE FROM records WHERE owner = ? AND id = ? AND revision = ?', owner, id, expected);
        if (!deleted.changes) {
          await record(owner, id);
          throw new RequestError(409, 'Cloud revision changed.');
        }
      },
      links: owner => all('SELECT id, expires, revoked, requests, max_requests AS "maxRequests" FROM links WHERE owner = ? ORDER BY expires DESC', owner),
      async createLink(owner, payload, hours, maxRequests) {
        const time = now();
        await sweep(time);
        if ((await get('SELECT count(*) AS count FROM links WHERE owner = ?', owner)).count >= 100) {
          throw new RequestError(409, 'Share link limit reached.');
        }
        await requireSpace(owner, payload.byteLength);
        const token = randomBytes(32).toString('base64url');
        const id = randomUUID();
        const expires = time + hours * 3_600_000;
        await run('INSERT INTO links (id, owner, token_digest, payload, expires, max_requests) VALUES (?, ?, ?, ?, ?, ?)',
          id, owner, digest(token), payload, expires, maxRequests);
        return { id, token, expires };
      },
      async revoke(owner, id) {
        const result = await run('UPDATE links SET revoked = coalesce(revoked, ?), payload = NULL WHERE owner = ? AND id = ?', now(), owner, id);
        if (!result.changes) throw new RequestError(404, 'Share unavailable.');
      },
      async redeem(token) {
        const time = now();
        const link = await get('SELECT id, payload, max_requests, requests FROM links WHERE token_digest = ? AND expires > ? AND payload IS NOT NULL',
          digest(token), time);
        if (!link || (link.max_requests !== null && link.requests >= link.max_requests)) {
          throw new RequestError(404, 'Share unavailable.');
        }
        const count = link.requests + 1;
        await run('UPDATE links SET requests = ?, payload = CASE WHEN max_requests = ? THEN NULL ELSE payload END WHERE id = ?', count, count, link.id);
        await run('INSERT INTO accesses (link, accessed) VALUES (?, ?)', link.id, time);
        // Retain bounded recent access metadata, even for unlimited links.
        await run(`DELETE FROM accesses WHERE link = ? AND rowid NOT IN
          (SELECT rowid FROM accesses WHERE link = ? ORDER BY accessed DESC, rowid DESC LIMIT 100)`, link.id, link.id);
        return link.payload;
      },
      async history(owner, id, clear = false) {
        if (!await get('SELECT 1 FROM links WHERE owner = ? AND id = ?', owner, id)) throw new RequestError(404, 'Share unavailable.');
        if (clear) await run('DELETE FROM accesses WHERE link = ?', id);
        return all('SELECT accessed FROM accesses WHERE link = ? AND accessed > ? ORDER BY accessed DESC, rowid DESC', id, now() - policy.accessRetention);
      },
      async clear(owner) {
        await run('DELETE FROM records WHERE owner = ?', owner);
        await run('DELETE FROM links WHERE owner = ?', owner);
      },
    };
  };
  return {
    ...Object.fromEntries(Object.keys(operations({})).map(name => [
      name, (...args) => db.transaction(connection => operations(connection)[name](...args)),
    ])),
    close: () => db.close(),
    databaseMetrics: () => db.metrics(),
  };
}
