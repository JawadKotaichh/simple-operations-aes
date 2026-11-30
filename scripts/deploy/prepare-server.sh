#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Run prepare-server.sh as root.' >&2; exit 1; }
command -v node >/dev/null
node -e 'if (Number(process.versions.node.split(".")[0]) < 24) process.exit(1)'
apt-get update
apt-get install -y ca-certificates caddy curl git
id hexfield-gateway >/dev/null 2>&1 || useradd --system --user-group --no-create-home --shell /usr/sbin/nologin hexfield-gateway
install -d -o hexfield-gateway -g hexfield-gateway -m 0700 /var/lib/hexfield-db
install -d -m 0700 /etc/hexfield
install -d -m 0755 /opt/hexfield/releases
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
target=/etc/hexfield/gateway.env
[[ -e $target ]] || install -m 0600 "$root/deploy/gateway.env.example" "$target"
