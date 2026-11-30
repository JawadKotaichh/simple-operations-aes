import { sqliteDatabase } from './database.mjs';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const digest = token => createHash('sha256').update(token).digest('hex');

export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const vaultSchema = `
    CREATE TABLE IF NOT EXISTS hexfield_accounts (
      id TEXT PRIMARY KEY, github_id TEXT UNIQUE NOT NULL, login TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hexfield_sessions (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL REFERENCES hexfield_accounts (id) ON DELETE CASCADE,
      token_digest TEXT UNIQUE NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS hexfield_sessions_owner ON hexfield_sessions (owner);
    CREATE TABLE IF NOT EXISTS hexfield_records (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL, kind TEXT NOT NULL,
      revision INTEGER NOT NULL, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS hexfield_records_owner ON hexfield_records (owner);
    CREATE TABLE IF NOT EXISTS hexfield_versions (
      id TEXT NOT NULL REFERENCES hexfield_records (id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, payload BLOB NOT NULL, replaced INTEGER,
      PRIMARY KEY (id, revision)
    );
    CREATE TABLE IF NOT EXISTS hexfield_files (
      id TEXT PRIMARY KEY REFERENCES hexfield_records (id) ON DELETE CASCADE,
      name TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS hexfield_links (
      id TEXT PRIMARY KEY, owner TEXT NOT NULL,
      token_digest TEXT UNIQUE NOT NULL, payload BLOB,
      expires INTEGER NOT NULL, max_requests INTEGER,
      requests INTEGER NOT NULL DEFAULT 0, revoked INTEGER
    );
    CREATE INDEX IF NOT EXISTS hexfield_links_owner ON hexfield_links (owner);
    CREATE TABLE IF NOT EXISTS hexfield_accesses (
      link TEXT NOT NULL REFERENCES hexfield_links (id) ON DELETE CASCADE, accessed INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS hexfield_accesses_link ON hexfield_accesses (link, accessed);
    CREATE TABLE IF NOT EXISTS hexfield_retired_accounts (owner TEXT PRIMARY KEY);
  `;

export function openStore(path, policy, now = Date.now) {
  return storeFor(sqliteDatabase(path, vaultSchema), policy, now);
}

function storeFor(db, policy, now) {
  const operations = ({ get, all, run }) => {
    function sweep(time) {
      run('DELETE FROM hexfield_sessions WHERE expires <= ?', time);
      run('DELETE FROM hexfield_accesses WHERE accessed <= ?', time - policy.accessRetention);
      run('UPDATE hexfield_links SET payload = NULL WHERE payload IS NOT NULL AND expires <= ?', time);
      run('DELETE FROM hexfield_links WHERE payload IS NULL AND coalesce(revoked, expires) <= ?', time - policy.accessRetention);
      run('DELETE FROM hexfield_versions WHERE replaced <= ?', time - policy.versionRetention);
    }
    function usage(owner) {
      return (get(`
        SELECT CAST(coalesce((SELECT sum(length(v.payload)) FROM hexfield_versions v
          JOIN hexfield_records r ON r.id = v.id WHERE r.owner = ?), 0)
        + coalesce((SELECT sum(length(payload)) FROM hexfield_links WHERE owner = ?), 0) AS BIGINT) AS bytes
      `, owner, owner)).bytes;
    }
    function requireSpace(owner, bytes) {
      if (retired(owner)) throw new RequestError(403, 'This account was deleted.');
      if (usage(owner) + bytes > policy.quotaBytes) throw new RequestError(413, 'Ciphertext storage quota exceeded.');
    }
    const retired = owner => Boolean(get('SELECT 1 FROM hexfield_retired_accounts WHERE owner IN (?, ?)', digest(owner), owner));
    function record(owner, id, file = false) {
      const result = get('SELECT id, kind, revision, updated FROM hexfield_records WHERE owner = ? AND id = ?', owner, id);
      if (!result || (result.kind === 'file') !== file) throw new RequestError(404, 'Record unavailable.');
      return result;
    }
    const workshop = (owner, kind) =>
      get('SELECT id, kind, revision, updated FROM hexfield_records WHERE owner = ? AND kind = ?', owner, kind);
    function clear(owner) {
      run('DELETE FROM hexfield_records WHERE owner = ?', owner);
      run('DELETE FROM hexfield_links WHERE owner = ?', owner);
    }
    return {
      healthy: () => get('SELECT 1'),
      storageMetrics: () => get(`SELECT
        CAST(coalesce((SELECT sum(length(payload)) FROM hexfield_versions), 0) AS BIGINT) AS vault_bytes,
        CAST(coalesce((SELECT sum(length(payload)) FROM hexfield_links), 0) AS BIGINT) AS share_bytes`),
      sweep: () => sweep(now()),
      usage,
      retired,
      workshop,
      startSession(githubId, login, previousToken) {
        const time = now();
        const owner = get('SELECT id FROM hexfield_accounts WHERE github_id = ?', githubId)?.id ?? randomUUID();
        if (previousToken) run('DELETE FROM hexfield_sessions WHERE token_digest = ?', digest(previousToken));
        const count = get('SELECT count(*) AS count FROM hexfield_sessions WHERE owner = ? AND expires > ?', owner, time).count;
        if (count >= policy.maxDevices) throw new RequestError(409, 'Session limit reached. Sign out of another session and try again.');
        run('INSERT INTO hexfield_accounts VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET login = excluded.login', owner, githubId, login);
        const token = randomBytes(32).toString('base64url');
        run('INSERT INTO hexfield_sessions VALUES (?, ?, ?, ?, ?)', randomUUID(), owner, digest(token), time, time + 7 * 86_400_000);
        return token;
      },
      session(token) {
        return get(`SELECT s.id, s.owner, s.created, a.login FROM hexfield_sessions s
          JOIN hexfield_accounts a ON a.id = s.owner WHERE s.token_digest = ? AND s.expires > ?`, digest(token), now());
      },
      sessions(owner) {
        return all('SELECT id, created FROM hexfield_sessions WHERE owner = ? AND expires > ? ORDER BY created DESC', owner, now());
      },
      endSession(owner, id) {
        run('DELETE FROM hexfield_sessions WHERE owner = ? AND id = ?', owner, id);
      },
      endOtherSessions(owner, id) {
        run('DELETE FROM hexfield_sessions WHERE owner = ? AND id <> ?', owner, id);
      },
      retire(owner) {
        run('INSERT INTO hexfield_retired_accounts VALUES (?) ON CONFLICT DO NOTHING', digest(owner));
        run('DELETE FROM hexfield_retired_accounts WHERE owner = ?', owner);
        run('DELETE FROM hexfield_accounts WHERE id = ?', owner);
        clear(owner);
      },
      list: owner => all("SELECT id, kind, revision, updated FROM hexfield_records WHERE owner = ? AND kind <> 'file' ORDER BY updated DESC, id", owner),
      listFiles: owner => all(`SELECT r.id, f.name, r.updated FROM hexfield_files f
        JOIN hexfield_records r ON r.id = f.id WHERE r.owner = ? ORDER BY r.updated DESC, r.id`, owner),
      versions(owner, id) {
        record(owner, id);
        return all('SELECT revision, replaced FROM hexfield_versions WHERE id = ? ORDER BY revision DESC', id);
      },
      read(owner, id, revision, file = false) {
        const current = record(owner, id, file);
        const result = get('SELECT payload FROM hexfield_versions WHERE id = ? AND revision = ?', id, revision ?? current.revision);
        if (!result) throw new RequestError(404, 'Revision unavailable.');
        return result.payload;
      },
      write(owner, { id = randomUUID(), expected, expectedId, kind, payload, name }) {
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
          if ((get('SELECT count(*) AS count FROM hexfield_records WHERE owner = ?', owner)).count >= 200) {
            throw new RequestError(409, 'Record limit reached.');
          }
          run('INSERT INTO hexfield_records VALUES (?, ?, ?, 1, ?)', id, owner, kind, time);
          if (kind === 'file') run('INSERT INTO hexfield_files (id, name) VALUES (?, ?)', id, name);
        } else {
          const current = record(owner, id);
          if (current.revision !== expected) throw new RequestError(409, 'Cloud revision changed.');
          if (current.kind !== kind) throw new RequestError(400, 'Record category cannot change.');
          const count = (get('SELECT count(*) AS count FROM hexfield_versions WHERE id = ?', id)).count;
          if (count >= 30) {
            if (!kind.startsWith('workshop-')) throw new RequestError(409, 'Revision limit reached. Save a separate copy.');
            run('DELETE FROM hexfield_versions WHERE id = ? AND revision = (SELECT min(revision) FROM hexfield_versions WHERE id = ?)', id, id);
          }
          run('UPDATE hexfield_versions SET replaced = ? WHERE id = ? AND revision = ?', time, id, expected);
          run('UPDATE hexfield_records SET revision = ?, updated = ? WHERE id = ?', expected + 1, time, id);
        }
        requireSpace(owner, payload.byteLength);
        run('INSERT INTO hexfield_versions (id, revision, payload) VALUES (?, ?, ?)', id, (expected ?? 0) + 1, payload);
        return record(owner, id, kind === 'file');
      },
      remove(owner, id, expected, file = false) {
        const current = record(owner, id, file);
        if (current.revision !== expected) throw new RequestError(409, 'Cloud revision changed.');
        run('DELETE FROM hexfield_records WHERE owner = ? AND id = ?', owner, id);
      },
      links: owner => all('SELECT id, expires, revoked, requests, max_requests AS "maxRequests" FROM hexfield_links WHERE owner = ? ORDER BY expires DESC', owner),
      createLink(owner, payload, hours, maxRequests) {
        const time = now();
        sweep(time);
        if ((get('SELECT count(*) AS count FROM hexfield_links WHERE owner = ?', owner)).count >= 100) {
          throw new RequestError(409, 'Share link limit reached.');
        }
        requireSpace(owner, payload.byteLength);
        const token = randomBytes(32).toString('base64url');
        const id = randomUUID();
        const expires = time + hours * 3_600_000;
        run('INSERT INTO hexfield_links (id, owner, token_digest, payload, expires, max_requests) VALUES (?, ?, ?, ?, ?, ?)',
          id, owner, digest(token), payload, expires, maxRequests);
        return { id, token, expires };
      },
      revoke(owner, id) {
        const result = run('UPDATE hexfield_links SET revoked = coalesce(revoked, ?), payload = NULL WHERE owner = ? AND id = ?', now(), owner, id);
        if (!result.changes) throw new RequestError(404, 'Share unavailable.');
      },
      redeem(token) {
        const time = now();
        const link = get('SELECT id, payload, max_requests, requests FROM hexfield_links WHERE token_digest = ? AND expires > ? AND payload IS NOT NULL',
          digest(token), time);
        if (!link || (link.max_requests !== null && link.requests >= link.max_requests)) {
          throw new RequestError(404, 'Share unavailable.');
        }
        const count = link.requests + 1;
        run('UPDATE hexfield_links SET requests = ?, payload = CASE WHEN max_requests = ? THEN NULL ELSE payload END WHERE id = ?', count, count, link.id);
        run('INSERT INTO hexfield_accesses (link, accessed) VALUES (?, ?)', link.id, time);
        // Retain bounded recent access metadata, even for unlimited links.
        run(`DELETE FROM hexfield_accesses WHERE link = ? AND rowid NOT IN
          (SELECT rowid FROM hexfield_accesses WHERE link = ? ORDER BY accessed DESC, rowid DESC LIMIT 100)`, link.id, link.id);
        return link.payload;
      },
      history(owner, id, clear = false) {
        if (!get('SELECT 1 FROM hexfield_links WHERE owner = ? AND id = ?', owner, id)) throw new RequestError(404, 'Share unavailable.');
        if (clear) run('DELETE FROM hexfield_accesses WHERE link = ?', id);
        return all('SELECT accessed FROM hexfield_accesses WHERE link = ? AND accessed > ? ORDER BY accessed DESC, rowid DESC', id, now() - policy.accessRetention);
      },
      clear,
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
