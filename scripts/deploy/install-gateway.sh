#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Run install-gateway.sh as root.' >&2; exit 1; }
source_dir=$(cd -- "$(dirname -- "$0")/../.." && pwd)
commit=$(git -c safe.directory="$source_dir" -C "$source_dir" rev-parse --verify "${1:-HEAD}^{commit}")
release=/opt/hexfield/releases/$commit
if [[ ! -d $release ]]; then
  staging=$(mktemp -d /opt/hexfield/releases/.staging.XXXXXXXX)
  trap 'rm -rf -- "$staging"' EXIT
  git -c safe.directory="$source_dir" -C "$source_dir" archive "$commit" | tar -xf - -C "$staging"
  chown -R hexfield-gateway:hexfield-gateway "$staging"
  runuser -u hexfield-gateway -- npm --prefix "$staging/pilot" ci --cache "$staging/.npm-cache"
  runuser -u hexfield-gateway -- npm --prefix "$staging/pilot" run build
  chown -R root:root "$staging"
  chmod 0755 "$staging"
  mv -T -- "$staging" "$release"
  trap - EXIT
fi
for unit in gateway.service synapse.service backup.service backup.timer; do
  install -m 0644 "$release/deploy/hexfield-$unit" "/etc/systemd/system/hexfield-$unit"
done
link=/opt/hexfield/.current-$$
ln -s "$release" "$link"
mv -Tf -- "$link" /opt/hexfield/current
systemctl daemon-reload
printf 'Prepared release %s\n' "$commit"
