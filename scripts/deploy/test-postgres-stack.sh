#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$root"
pilot/.venv/bin/python -m unittest discover -s pilot/synapse -p test_compat.py
test_dir=$(mktemp -d)
logs=${HEXFIELD_TEST_LOG_DIR:-$test_dir/logs}
mkdir -p "$logs"
pg_bin=$(pg_config --bindir)
export PGHOST=$test_dir PGPORT=55433 PGDATABASE=postgres
export PILOT_TEST_ALICE=native-alice PILOT_TEST_ALICE_PASSWORD=synthetic-native-alice
export PILOT_TEST_BOB=native-bob PILOT_TEST_BOB_PASSWORD=synthetic-native-bob
export PILOT_TEST_ADMIN=native-admin PILOT_TEST_ADMIN_PASSWORD=synthetic-native-admin
export HEXFIELD_BROWSER_CHANNEL=${HEXFIELD_BROWSER_CHANNEL:-chromium}
export PILOT_REGISTRATION=invite
export PILOT_DB_HOST=$PGHOST PILOT_DB_PORT=$PGPORT PILOT_DB_USER=$(id -un) PILOT_DB_PASSWORD=synthetic-fixture
stack=
stop_stack() {
  if [[ -n $stack ]]; then kill -TERM "$stack" 2>/dev/null || true; wait "$stack" || true; stack=; fi
}
cleanup() {
  local result=$?
  stop_stack
  "$pg_bin/pg_ctl" -D "$test_dir/postgres" -m fast stop >/dev/null 2>&1 || true
  if [[ $result != 0 && -f $logs/current.log ]]; then tail -40 "$logs/current.log" >&2; fi
  printf 'Native test logs: %s\n' "$logs"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
"$pg_bin/initdb" -D "$test_dir/postgres" -A trust --no-locale --encoding=UTF8 >/dev/null
"$pg_bin/pg_ctl" -D "$test_dir/postgres" -l "$logs/postgres.log" -o "-k $test_dir -p $PGPORT -c listen_addresses=''" -w start

start_stack() {
  export PILOT_DATA=$1 PILOT_DB_NAME=$2
  export PILOT_GATEWAY_DATABASE_URL="postgresql:///$3?host=$PGHOST&port=$PGPORT"
  node pilot/local-stack.mjs start >> "$logs/current.log" 2>&1 &
  stack=$!
  for _ in {1..75}; do
    if curl -fsS http://127.0.0.1:4174/readyz >/dev/null 2>&1; then return; fi
    kill -0 "$stack" || return 1
    sleep 1
  done
  return 1
}

createdb live_synapse
createdb live_gateway
start_stack "$test_dir/live" live_synapse live_gateway
register=pilot/.venv/bin/register_new_matrix_user
"$register" -c "$PILOT_DATA/synapse/homeserver.yaml" --admin -u "$PILOT_TEST_ADMIN" -p "$PILOT_TEST_ADMIN_PASSWORD" http://127.0.0.1:8008
node scripts/p2-registration.mjs
node scripts/p2-load.mjs | tee "$logs/load.json"
node scripts/p2-browser.mjs
"$register" -c "$PILOT_DATA/synapse/homeserver.yaml" --no-admin -u native-sync -p synthetic-native-sync http://127.0.0.1:8008
PILOT_TEST_ALICE=native-sync PILOT_TEST_ALICE_PASSWORD=synthetic-native-sync PILOT_TEST_MEDIA_ERASURE=1 node scripts/p2-workshop.mjs

export HEXFIELD_RESTORE_FIXTURE=$test_dir/expected.json
node scripts/deploy/verify-stack-restore.mjs write
stop_stack
mv "$logs/current.log" "$logs/live.log"
mkdir "$test_dir/archive"
pg_dump --format=custom live_gateway > "$test_dir/archive/gateway.dump"
pg_dump --format=custom live_synapse > "$test_dir/archive/synapse.dump"
mv "$PILOT_DATA" "$test_dir/archive/service-data"
age-keygen -o "$test_dir/identity" 2>/dev/null
recipient=$(age-keygen -y "$test_dir/identity")
tar -c -f - -C "$test_dir/archive" gateway.dump synapse.dump service-data |
  age -r "$recipient" -o "$test_dir/stack.tar.age"
(cd "$test_dir" && sha256sum stack.tar.age > stack.sha256 && sha256sum --check stack.sha256)
mkdir "$test_dir/restore"
age -d -i "$test_dir/identity" "$test_dir/stack.tar.age" | tar -x -f - -C "$test_dir/restore"
createdb restored_gateway
createdb restored_synapse
pg_restore --exit-on-error --dbname=restored_gateway "$test_dir/restore/gateway.dump"
pg_restore --exit-on-error --dbname=restored_synapse "$test_dir/restore/synapse.dump"
test "$(sha256sum < "$test_dir/archive/service-data/synapse/matrix.signing.key")" = \
  "$(sha256sum < "$test_dir/restore/service-data/synapse/matrix.signing.key")"
start_stack "$test_dir/restore/service-data" restored_synapse restored_gateway
node scripts/deploy/verify-stack-restore.mjs read
