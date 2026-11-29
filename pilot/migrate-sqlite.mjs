import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { openPostgresStore } from './store.mjs';
import { loadPolicy } from './policy.mjs';

const tables = {
  records: ['id', 'owner', 'kind', 'revision', 'updated'],
  versions: ['id', 'revision', 'payload', 'replaced'],
  links: ['id', 'owner', 'token_digest', 'payload', 'expires', 'max_requests', 'requests', 'revoked'],
  accesses: ['link', 'accessed'],
  media_allocations: ['id', 'owner', 'bytes'],
  media_pending: ['id', 'started'],
  retired_accounts: ['owner'],
  push_subscriptions: ['owner', 'device', 'id', 'subscription'],
};

const source = process.argv[2];
const connectionString = process.env.PILOT_GATEWAY_DATABASE_URL;
if (!source || !connectionString) throw new Error('Supply a stopped SQLite database and set PILOT_GATEWAY_DATABASE_URL.');
const sqlite = new DatabaseSync(source, { readOnly: true });
const client = new pg.Client({ connectionString });
try {
  const initialized = await openPostgresStore(connectionString, loadPolicy());
  await initialized.close();
  await client.connect();
  sqlite.exec('BEGIN');
  await client.query('BEGIN ISOLATION LEVEL READ COMMITTED');
  await client.query('SELECT pg_advisory_xact_lock(309344106)');
  for (const table of Object.keys(tables)) {
    if ((await client.query(`SELECT 1 FROM ${table} LIMIT 1`)).rowCount) throw new Error('Destination must be empty.');
  }
  const counts = {};
  for (const [table, columns] of Object.entries(tables)) {
    if (table === 'media_pending' && !sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'media_pending'").get()) continue;
    const names = columns.join(', ');
    const parameters = columns.map((_, index) => '$' + (index + 1)).join(', ');
    const rows = sqlite.prepare(`SELECT ${names} FROM ${table}${table === 'accesses' ? ' ORDER BY rowid' : ''}`).iterate();
    counts[table] = 0;
    for (const row of rows) {
      const args = columns.map(column => row[column] instanceof Uint8Array ? Buffer.from(row[column]) : row[column]);
      await client.query(`INSERT INTO ${table} (${names}) VALUES (${parameters})`, args);
      counts[table] += 1;
    }
  }
  await client.query('COMMIT');
  console.log(JSON.stringify({ event: 'gateway_sqlite_imported', counts }));
} catch {
  await client.query('ROLLBACK').catch(() => {});
  console.error('Gateway migration failed. Check database access, schema, and the empty destination requirement.');
  process.exitCode = 1;
} finally {
  sqlite.close();
  await client.end();
}
