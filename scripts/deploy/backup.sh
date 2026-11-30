#!/usr/bin/env bash
set -euo pipefail
umask 077
[[ $EUID == 0 ]] || exit 1
exec 9>/run/lock/hexfield-backup.lock
flock --nonblock 9
: "${HEXFIELD_BACKUP_RECIPIENT:?Configure the public age recipient}"
directory=${HEXFIELD_BACKUP_DIR:-/var/backups/hexfield}
retention=${HEXFIELD_BACKUP_RETENTION_DAYS:-14}
[[ $retention =~ ^[1-9][0-9]{0,2}$ ]] || exit 1
service_file=${HEXFIELD_BACKUP_PG_SERVICE_FILE:-}
if [[ -n $service_file && ( ! -f $service_file || $(stat -Lc '%u:%a' -- "$service_file") != 0:600 ) ]]; then
  echo 'The PostgreSQL backup service file must be a root-owned 0600 file.' >&2
  exit 1
fi
install -d -m 0700 -- "$directory"
staging=$(mktemp -d "$directory/.backup.XXXXXXXX")
running=()
cleanup() {
  local result=$?
  if ((${#running[@]})); then systemctl start "${running[@]}" || result=1; fi
  rm -rf -- "$staging"
  exit "$result"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
for unit in hexfield-gateway hexfield-synapse; do
  if systemctl is-active --quiet "$unit"; then running+=("$unit"); fi
done
if ((${#running[@]})); then systemctl stop "${running[@]}"; fi
for database in hexfield_gateway hexfield_synapse; do
  if [[ -n $service_file ]]; then
    PGSERVICEFILE=$service_file pg_dump --no-password --format=custom --dbname="service=$database" > "$staging/$database.dump"
  else
    runuser -u postgres -- pg_dump --no-password --format=custom --host=/var/run/postgresql --port=5432 "$database" > "$staging/$database.dump"
  fi
  pg_restore --list "$staging/$database.dump" >/dev/null
done
readlink -f /opt/hexfield/current > "$staging/release.txt"
paths=(etc/hexfield var/lib/hexfield-gateway var/lib/hexfield-synapse var/lib/hexfield-lifecycle etc/caddy/Caddyfile)
for optional in etc/caddy/hexfield.d etc/systemd/system/caddy.service.d/hexfield-host.conf; do
  if [[ -e /$optional ]]; then paths+=("$optional"); fi
done
name=hexfield-$(date -u +%Y%m%dT%H%M%SZ)
tar -c -f - -C "$staging" hexfield_gateway.dump hexfield_synapse.dump release.txt -C / "${paths[@]}" |
  age --recipient "$HEXFIELD_BACKUP_RECIPIENT" --output "$staging/$name.tar.age"
if ((${#running[@]})); then systemctl start "${running[@]}"; running=(); fi
(
  cd "$staging"
  sha256sum "$name.tar.age" > "$name.sha256"
  sha256sum --check "$name.sha256"
)
mv -n -- "$staging/$name.tar.age" "$staging/$name.sha256" "$directory/"
find "$directory" -maxdepth 1 -type f \( -name 'hexfield-*.tar.age' -o -name 'hexfield-*.sha256' \) -mtime "+$retention" -delete
