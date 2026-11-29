#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$root"
test_dir=$(mktemp -d)
pg_bin=$(pg_config --bindir)
export PGHOST=$test_dir PGPORT=55432 PGDATABASE=postgres
trap '"$pg_bin/pg_ctl" -D "$test_dir/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf -- "$test_dir"' EXIT
"$pg_bin/initdb" -D "$test_dir/data" -A trust --no-locale --encoding=UTF8 >/dev/null
"$pg_bin/pg_ctl" -D "$test_dir/data" -l "$test_dir/postgres.log" -o "-k $test_dir -p $PGPORT -c listen_addresses=''" -w start
createdb release_gateway
psql --no-psqlrc --set=ON_ERROR_STOP=1 --command="ALTER DATABASE release_gateway SET default_transaction_isolation TO 'repeatable read'" >/dev/null
export PILOT_TEST_DATABASE_URL="postgresql:///release_gateway?host=$PGHOST&port=$PGPORT"
node --test pilot/checks/postgres.mjs
createdb migration_gateway
export PILOT_TEST_DATABASE_URL="postgresql:///migration_gateway?host=$PGHOST&port=$PGPORT"

export FIXTURE_SQLITE=$test_dir/fixture.sqlite
node --input-type=module <<'JS'
import { openStore } from './pilot/store.mjs';
import { loadPolicy } from './pilot/policy.mjs';
import { buildPackage } from './src/aesx-draft.js';
const store = openStore(process.env.FIXTURE_SQLITE, loadPolicy({}));
const key = '00112233445566778899AABBCCDDEEFF';
const payload = Buffer.from(await buildPackage([{ name: 'restore.txt', type: 'file', bytes: Buffer.from('synthetic restore') }], { mode: 'key', secret: key }));
const row = await store.write('@restore:hexfield.local', { kind: 'package', payload });
await store.write('@restore:hexfield.local', { id: row.id, expected: 1, kind: 'package', payload });
await store.close();
JS
PILOT_GATEWAY_DATABASE_URL=$PILOT_TEST_DATABASE_URL node pilot/migrate-sqlite.mjs "$FIXTURE_SQLITE"
age-keygen -o "$test_dir/identity" 2>/dev/null
recipient=$(age-keygen -y "$test_dir/identity")
pg_dump --format=custom migration_gateway | age -r "$recipient" -o "$test_dir/db.age"
(cd "$test_dir" && sha256sum db.age > db.sha256 && sha256sum --check db.sha256)
createdb restored_gateway
age -d -i "$test_dir/identity" "$test_dir/db.age" | pg_restore --exit-on-error --dbname=restored_gateway
export PILOT_TEST_DATABASE_URL="postgresql:///restored_gateway?host=$PGHOST&port=$PGPORT"
node --input-type=module <<'JS'
import assert from 'node:assert/strict';
import { openPostgresStore } from './pilot/store.mjs';
import { loadPolicy } from './pilot/policy.mjs';
import { openPackage } from './src/aesx-draft.js';
const store = await openPostgresStore(process.env.PILOT_TEST_DATABASE_URL, loadPolicy({}));
const owner = '@restore:hexfield.local';
try {
  const [row] = await store.list(owner);
  assert.equal(row.revision, 2);
  for (const revision of [1, 2]) {
    const payload = await store.read(owner, row.id, revision);
    const [entry] = await openPackage(payload.toString(), '00112233445566778899AABBCCDDEEFF');
    assert.equal(Buffer.from(entry.bytes).toString(), 'synthetic restore');
  }
  console.log('Encrypted PostgreSQL backup, SQLite migration and isolated AESX restoration verified.');
} finally { await store.close(); }
JS
