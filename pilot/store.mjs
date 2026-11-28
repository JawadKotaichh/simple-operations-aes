import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const digest = token => createHash('sha256').update(token).digest('hex');

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function openStore(path, policy, now = Date.now) {
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS records (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL,
      revision INTEGER NOT NULL, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS records_owner ON records (owner);
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT NOT NULL REFERENCES records ON DELETE CASCADE,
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
      link TEXT NOT NULL REFERENCES links ON DELETE CASCADE, accessed INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS accesses_link ON accesses (link, accessed);
    CREATE TABLE IF NOT EXISTS media_allocations (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, bytes INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS media_allocations_owner ON media_allocations (owner);
    CREATE TABLE IF NOT EXISTS retired_accounts (owner TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      owner TEXT NOT NULL, device TEXT NOT NULL, id TEXT UNIQUE NOT NULL, subscription TEXT NOT NULL,
      PRIMARY KEY(owner, device)
    );
  `);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  function transact(operation) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = operation();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function sweep(time) {
    run('DELETE FROM accesses WHERE accessed <= ?', time - policy.accessRetention);
    run('UPDATE links SET payload = NULL WHERE payload IS NOT NULL AND expires <= ?', time);
    run('DELETE FROM links WHERE payload IS NULL AND coalesce(revoked, expires) <= ?', time - policy.accessRetention);
    run('DELETE FROM versions WHERE replaced <= ?', time - policy.versionRetention);
  }
  function usage(owner) {
    return get(`
      SELECT coalesce((SELECT sum(length(v.payload)) FROM versions v
        JOIN records r ON r.id = v.id WHERE r.owner = ?), 0)
      + coalesce((SELECT sum(length(payload)) FROM links WHERE owner = ?), 0)
      + coalesce((SELECT sum(bytes) FROM media_allocations WHERE owner = ?), 0) AS bytes
    `, owner, owner, owner).bytes;
  }
  function requireSpace(owner, bytes) {
    if (retired(owner)) throw new RequestError(403, 'This account was deleted.');
    if (usage(owner) + bytes > policy.quotaBytes) throw new RequestError(413, 'Ciphertext storage quota exceeded.');
  }
  const retired = owner => Boolean(get('SELECT 1 FROM retired_accounts WHERE owner IN (?, ?)', digest(owner), owner));
  function record(owner, id) {
    const result = get('SELECT id, kind, revision, updated FROM records WHERE owner = ? AND id = ?', owner, id);
    if (!result) throw new RequestError(404, 'Record unavailable.');
    return result;
  }
  const workshop = (owner, kind) =>
    get('SELECT id, kind, revision, updated FROM records WHERE owner = ? AND kind = ?', owner, kind);
  return {
    close: () => db.close(),
    healthy: () => get('SELECT 1 FROM sqlite_schema LIMIT 1'),
    sweep: () => transact(() => sweep(now())),
    usage,
    retired,
    workshop,
    pushForDevice: (owner, device) => get('SELECT id, subscription FROM push_subscriptions WHERE owner = ? AND device = ?', owner, device),
    pushById: id => get('SELECT subscription FROM push_subscriptions WHERE id = ?', id),
    savePush(owner, device, id, subscription) {
      if (retired(owner)) throw new RequestError(403, 'This account was deleted.');
      run('INSERT INTO push_subscriptions VALUES (?, ?, ?, ?) ON CONFLICT(owner, device) DO UPDATE SET subscription = excluded.subscription',
        owner, device, id, subscription);
    },
    removePush(id) { run('DELETE FROM push_subscriptions WHERE id = ?', id); },
    retire(owner) {
      transact(() => {
        run('INSERT OR IGNORE INTO retired_accounts VALUES (?)', digest(owner));
        run('DELETE FROM retired_accounts WHERE owner = ?', owner);
        run('DELETE FROM records WHERE owner = ?', owner);
        run('DELETE FROM links WHERE owner = ?', owner);
        run('DELETE FROM media_allocations WHERE owner = ?', owner);
        run('DELETE FROM push_subscriptions WHERE owner = ?', owner);
      });
    },
    reserveMedia(owner, bytes) {
      return transact(() => {
        sweep(now());
        requireSpace(owner, bytes);
        const id = randomUUID();
        run('INSERT INTO media_allocations VALUES (?, ?, ?)', id, owner, bytes);
        return id;
      });
    },
    releaseRejectedMedia(id) {
      run('DELETE FROM media_allocations WHERE id = ?', id);
    },
    list: owner => all('SELECT id, kind, revision, updated FROM records WHERE owner = ? ORDER BY updated DESC, id', owner),
    versions(owner, id) {
      record(owner, id);
      return all('SELECT revision, replaced FROM versions WHERE id = ? ORDER BY revision DESC', id);
    },
    read(owner, id, revision) {
      const current = record(owner, id);
      const result = get('SELECT payload FROM versions WHERE id = ? AND revision = ?', id, revision ?? current.revision);
      if (!result) throw new RequestError(404, 'Revision unavailable.');
      return result.payload;
    },
    write(owner, { id = randomUUID(), expected, expectedId, kind, payload }) {
      return transact(() => {
        const time = now();
        sweep(time);
        if (kind.startsWith('workshop-')) {
          const current = workshop(owner, kind);
          if ((current?.revision ?? 0) !== expected || current?.id !== expectedId) {
            throw new RequestError(409, 'Workshop revision changed.');
          }
          if (current) id = current.id;
          else expected = undefined;
        }
        if (expected === undefined) {
          if (get('SELECT count(*) AS count FROM records WHERE owner = ?', owner).count >= 200) {
            throw new RequestError(409, 'Record limit reached.');
          }
          run('INSERT INTO records VALUES (?, ?, ?, 1, ?)', id, owner, kind, time);
        } else {
          const current = record(owner, id);
          if (current.revision !== expected) throw new RequestError(409, 'Cloud revision changed.');
          if (current.kind !== kind) throw new RequestError(400, 'Record category cannot change.');
          const count = get('SELECT count(*) AS count FROM versions WHERE id = ?', id).count;
          if (count >= 30) {
            if (!kind.startsWith('workshop-')) throw new RequestError(409, 'Revision limit reached. Save a separate copy.');
            run('DELETE FROM versions WHERE id = ? AND revision = (SELECT min(revision) FROM versions WHERE id = ?)', id, id);
          }
          run('UPDATE versions SET replaced = ? WHERE id = ? AND revision = ?', time, id, expected);
          run('UPDATE records SET revision = ?, updated = ? WHERE id = ?', expected + 1, time, id);
        }
        requireSpace(owner, payload.byteLength);
        run('INSERT INTO versions (id, revision, payload) VALUES (?, ?, ?)', id, (expected ?? 0) + 1, payload);
        return record(owner, id);
      });
    },
    remove(owner, id, expected) {
      const deleted = run('DELETE FROM records WHERE owner = ? AND id = ? AND revision = ?', owner, id, expected);
      if (!deleted.changes) {
        record(owner, id);
        throw new RequestError(409, 'Cloud revision changed.');
      }
    },
    links: owner => all('SELECT id, expires, revoked, requests, max_requests AS maxRequests FROM links WHERE owner = ? ORDER BY expires DESC', owner),
    createLink(owner, payload, hours, maxRequests) {
      return transact(() => {
        const time = now();
        sweep(time);
        if (get('SELECT count(*) AS count FROM links WHERE owner = ?', owner).count >= 100) {
          throw new RequestError(409, 'Share link limit reached.');
        }
        requireSpace(owner, payload.byteLength);
        const token = randomBytes(32).toString('base64url');
        const id = randomUUID();
        const expires = time + hours * 3_600_000;
        run('INSERT INTO links (id, owner, token_digest, payload, expires, max_requests) VALUES (?, ?, ?, ?, ?, ?)',
          id, owner, digest(token), payload, expires, maxRequests);
        return { id, token, expires };
      });
    },
    revoke(owner, id) {
      const result = run('UPDATE links SET revoked = coalesce(revoked, ?), payload = NULL WHERE owner = ? AND id = ?', now(), owner, id);
      if (!result.changes) throw new RequestError(404, 'Share unavailable.');
    },
    redeem(token) {
      return transact(() => {
        const time = now();
        const link = get('SELECT id, payload, max_requests, requests FROM links WHERE token_digest = ? AND expires > ? AND payload IS NOT NULL',
          digest(token), time);
        if (!link || (link.max_requests !== null && link.requests >= link.max_requests)) {
          throw new RequestError(404, 'Share unavailable.');
        }
        const count = link.requests + 1;
        run('UPDATE links SET requests = ?, payload = CASE WHEN max_requests = ? THEN NULL ELSE payload END WHERE id = ?', count, count, link.id);
        run('INSERT INTO accesses VALUES (?, ?)', link.id, time);
        // Retain bounded recent access metadata, even for unlimited links.
        run(`DELETE FROM accesses WHERE link = ? AND rowid NOT IN
          (SELECT rowid FROM accesses WHERE link = ? ORDER BY accessed DESC, rowid DESC LIMIT 100)`, link.id, link.id);
        return link.payload;
      });
    },
    history(owner, id, clear = false) {
      if (!get('SELECT 1 FROM links WHERE owner = ? AND id = ?', owner, id)) throw new RequestError(404, 'Share unavailable.');
      if (clear) run('DELETE FROM accesses WHERE link = ?', id);
      return all('SELECT accessed FROM accesses WHERE link = ? AND accessed > ? ORDER BY accessed DESC, rowid DESC', id, now() - policy.accessRetention);
    },
    clear(owner) {
      transact(() => {
        run('DELETE FROM records WHERE owner = ?', owner);
        run('DELETE FROM links WHERE owner = ?', owner);
      });
    },
  };
}
