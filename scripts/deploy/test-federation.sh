#!/usr/bin/env bash
set -euo pipefail
umask 077
root=$(cd -- "$(dirname -- "$0")/../.." && pwd)
cd "$root"
fixture=$(mktemp -d)
python=$root/pilot/.venv/bin/python
register=$root/pilot/.venv/bin/register_new_matrix_user
pids=()
cleanup() {
  local result=$?
  if ((${#pids[@]})); then kill "${pids[@]}" 2>/dev/null || true; wait "${pids[@]}" 2>/dev/null || true; fi
  if [[ $result != 0 ]]; then for log in "$fixture"/*.log; do tail -30 "$log" || true; done; fi
  rm -rf -- "$fixture"
}
trap cleanup EXIT
trap 'exit 1' INT TERM
openssl req -x509 -newkey rsa:2048 -noenc -days 1 -subj /CN=localhost \
  -addext subjectAltName=DNS:localhost -keyout "$fixture/key.pem" -out "$fixture/cert.pem" 2>/dev/null
export PILOT_FEDERATION=1 PILOT_REGISTRATION=closed PYTHONPATH=$root/pilot/synapse
for index in 0 1; do
  public_port=$((18448+index))
  private_port=$((18008+index))
  export PILOT_MATRIX_NAME=localhost:$public_port PILOT_PUBLIC_ORIGIN=https://localhost:$public_port
  export PILOT_SYNAPSE_DATA=$fixture/node-$index PILOT_ACCOUNT_LIFECYCLE=$fixture/lifecycle-$index
  "$python" pilot/synapse/launch.py --prepare
  config=$PILOT_SYNAPSE_DATA/homeserver.yaml
  "$python" - "$config" "$private_port" "$fixture/cert.pem" <<'PY'
from pathlib import Path
import sys
import yaml

path = Path(sys.argv[1])
config = yaml.safe_load(path.read_text())
config["listeners"][0]["port"] = int(sys.argv[2])
config["federation_custom_ca_list"] = [sys.argv[3]]
config["federation_verify_certificates"] = True
config["ip_range_whitelist"] = ["127.0.0.1/32", "::1/128"]
path.write_text(yaml.safe_dump(config))
PY
  "$python" -m synapse.app.homeserver -c "$config" --generate-keys
  "$python" -m synapse.app.homeserver -c "$config" > "$fixture/node-$index.log" 2>&1 &
  pids+=("$!")
done
cat > "$fixture/Caddyfile" <<EOF
{
  admin off
  auto_https disable_redirects
}
https://localhost:18448 {
  tls $fixture/cert.pem $fixture/key.pem
  reverse_proxy 127.0.0.1:18008
}
https://localhost:18449 {
  tls $fixture/cert.pem $fixture/key.pem
  reverse_proxy 127.0.0.1:18009
}
EOF
XDG_CONFIG_HOME=$fixture/caddy-config XDG_DATA_HOME=$fixture/caddy-data \
  caddy run --config "$fixture/Caddyfile" --adapter caddyfile > "$fixture/caddy.log" 2>&1 &
pids+=("$!")
for index in 0 1; do
  for _ in {1..45}; do
    if curl -fsS --cacert "$fixture/cert.pem" "https://localhost:$((18448+index))/_matrix/client/versions" >/dev/null 2>&1; then break; fi
    sleep 1
  done
  "$register" -c "$fixture/node-$index/homeserver.yaml" --no-admin -u "federation-$index" \
    -p "synthetic-federation-$index" "http://127.0.0.1:$((18008+index))"
done
NODE_EXTRA_CA_CERTS=$fixture/cert.pem node scripts/deploy/verify-federation.mjs
