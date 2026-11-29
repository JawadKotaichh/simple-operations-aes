#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Run configure-proxy.sh as root.' >&2; exit 1; }
host=${1:?Supply the gateway domain}
[[ $host =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || { echo 'Supply a DNS hostname.' >&2; exit 1; }
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
file=/etc/caddy/Caddyfile
if [[ -e $file ]] && ! cmp -s -- "$root/deploy/Caddyfile" "$file"; then
  echo 'Merge deploy/Caddyfile into the existing Caddy configuration explicitly.' >&2
  exit 1
fi
HEXFIELD_HOST=$host caddy validate --config "$root/deploy/Caddyfile" --adapter caddyfile
[[ -e $file ]] || install -m 0644 "$root/deploy/Caddyfile" "$file"
install -d -m 0755 /etc/systemd/system/caddy.service.d
override=/etc/systemd/system/caddy.service.d/hexfield-host.conf
if [[ -e $override ]]; then
  cmp -s -- "$override" <(printf '[Service]\nEnvironment=HEXFIELD_HOST=%s\n' "$host") || exit 1
else
  printf '[Service]\nEnvironment=HEXFIELD_HOST=%s\n' "$host" > "$override"
fi
systemctl daemon-reload
