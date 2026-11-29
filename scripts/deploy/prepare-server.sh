#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Run prepare-server.sh as root.' >&2; exit 1; }
command -v node >/dev/null
node -e 'if (Number(process.versions.node.split(".")[0]) < 24) process.exit(1)'
apt-get update
apt-get install -y age build-essential ca-certificates caddy curl git libpq-dev postgresql postgresql-client python3 python3-dev python3-venv
getent group hexfield-lifecycle >/dev/null || groupadd --system hexfield-lifecycle
for service in gateway synapse; do
  account=hexfield-$service
  id "$account" >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin "$account"
  install -d -o "$account" -g "$account" -m 0700 "/var/lib/$account"
done
install -d -o hexfield-synapse -g hexfield-lifecycle -m 2770 /var/lib/hexfield-lifecycle
install -d -m 0700 /etc/hexfield /var/backups/hexfield
install -d -m 0755 /opt/hexfield/releases /etc/caddy/hexfield.d
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
for template in gateway synapse backup; do
  target=/etc/hexfield/$template.env
  [[ -e $target ]] || install -m 0600 "$root/deploy/$template.env.example" "$target"
done
