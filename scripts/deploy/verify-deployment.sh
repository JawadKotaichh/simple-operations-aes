#!/usr/bin/env bash
set -euo pipefail
origin=${1:?Supply the connected HTTPS origin}
[[ $origin =~ ^https://[a-z0-9.-]+$ ]] || exit 1
curl --fail --silent --show-error --max-time 10 "$origin/readyz"
curl --fail --silent --show-error --max-time 10 "$origin/academy" >/dev/null
curl --fail --silent --show-error --max-time 10 "$origin/connected" >/dev/null
status=$(curl --silent --show-error --max-time 10 --output /dev/null --write-out '%{http_code}' "$origin/internal/metrics")
[[ $status == 404 ]]
