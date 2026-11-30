import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

const { Pool } = pg;
const migrationLock = 309_344_106;

export function sqliteDatabase(path, schema) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL; PRAGMA secure_delete = ON;');
  db.exec(schema);
  let queue = Promise.resolve();
  let pending = 0;
  const connection = {
    get: (sql, ...args) => db.prepare(sql).get(...args),
    all: (sql, ...args) => db.prepare(sql).all(...args),
    run: (sql, ...args) => db.prepare(sql).run(...args),
  };
  return {
    transaction(operation) {
      pending += 1;
      const next = queue.then(async () => {
        db.exec('BEGIN IMMEDIATE');
        try {
          const result = await operation(connection);
          db.exec('COMMIT');
          return result;
        } catch (error) {
          db.exec('ROLLBACK');
          throw error;
        }
      }).finally(() => { pending -= 1; });
      queue = next.catch(() => {});
      return next;
    },
    metrics: () => ({ engine: 'sqlite', pending }),
    async close() { await queue; db.close(); },
  };
}

export async function postgresDatabase(connectionString, schema) {
  const pool = new Pool({ connectionString, max: 8, connectionTimeoutMillis: 5000, statement_timeout: 15_000 });
  pool.on('error', () => console.error(JSON.stringify({ event: 'database_idle_connection_error' })));
  async function transaction(operation) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
      // Match SQLite's serialized write transactions, including quota and link redemption.
      await client.query('SELECT pg_advisory_xact_lock($1)', [migrationLock]);
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }
  try {
    await transaction(async client => {
      await client.query('CREATE TABLE IF NOT EXISTS gateway_schema (version INTEGER PRIMARY KEY)');
      const { version } = (await client.query('SELECT max(version) AS version FROM gateway_schema')).rows[0];
      if (version > 2) throw new Error('Gateway database schema is newer than this application.');
      if (version !== 2) {
        const postgresSchema = schema.replaceAll(' BLOB', ' BYTEA').replaceAll(' INTEGER', ' BIGINT')
          .replace('CREATE TABLE IF NOT EXISTS accesses (', 'CREATE TABLE IF NOT EXISTS accesses (rowid BIGSERIAL PRIMARY KEY,');
        await client.query(postgresSchema);
        await client.query('INSERT INTO gateway_schema VALUES (2)');
      }
    });
  } catch (error) {
    await pool.end();
    throw error;
  }
  return {
    transaction: operation => transaction(client => {
      const query = async (sql, args) => {
        let index = 0;
        const result = await client.query(sql.replaceAll('?', () => '$' + (++index)), args);
        for (const field of result.fields) {
          if (field.dataTypeID !== 20) continue;
          for (const row of result.rows) if (row[field.name] !== null) {
            const value = Number(row[field.name]);
            if (!Number.isSafeInteger(value)) throw new Error('Database integer exceeds the supported range.');
            row[field.name] = value;
          }
        }
        return result;
      };
      return operation({
        get: async (sql, ...args) => (await query(sql, args)).rows[0],
        all: async (sql, ...args) => (await query(sql, args)).rows,
        run: async (sql, ...args) => ({ changes: (await query(sql, args)).rowCount }),
      });
    }),
    metrics: () => ({ engine: 'postgres', connections: pool.totalCount, idle: pool.idleCount, pending: pool.waitingCount }),
    close: () => pool.end(),
  };
}
