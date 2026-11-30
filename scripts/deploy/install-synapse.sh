#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Run install-synapse.sh as root.' >&2; exit 1; }
venv=/opt/hexfield/synapse-venv
[[ -x $venv/bin/python ]] || python3 -m venv "$venv"
"$venv/bin/python" -m pip install 'matrix-synapse[oidc,postgres]==1.166.0'
"$venv/bin/python" -m pip check
