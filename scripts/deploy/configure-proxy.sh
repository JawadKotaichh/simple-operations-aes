#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Run configure-proxy.sh as root.' >&2; exit 1; }
host=${1:?Supply the gateway domain}
[[ $host =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || { echo 'Supply a DNS hostname.' >&2; exit 1; }
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
file=/etc/caddy/Caddyfile
mode=${2:-}
if [[ -n $mode && $mode != --use-existing ]]; then exit 1; fi
config=$root/deploy/Caddyfile
if [[ $mode == --use-existing ]]; then
  [[ -f $file ]] || exit 1
  config=$file
elif [[ -e $file ]] && ! cmp -s -- "$config" "$file"; then
  echo 'Merge deploy/Caddyfile into the existing configuration and retry with --use-existing.' >&2
  exit 1
fi
HEXFIELD_HOST=$host caddy validate --config "$config" --adapter caddyfile
override=/etc/systemd/system/caddy.service.d/hexfield-host.conf
if [[ -e $override ]]; then
  cmp -s -- "$override" <(printf '[Service]\nEnvironment=HEXFIELD_HOST=%s\n' "$host") || exit 1
else
  install -d -m 0755 /etc/systemd/system/caddy.service.d
  printf '[Service]\nEnvironment=HEXFIELD_HOST=%s\n' "$host" > "$override"
fi
[[ -e $file ]] || install -m 0644 "$config" "$file"
systemctl daemon-reload
