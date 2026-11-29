#!/usr/bin/env bash
set -euo pipefail
[[ $EUID == 0 ]] || { echo 'Run configure-postgres.sh as root.' >&2; exit 1; }
runuser -u postgres -- psql --no-psqlrc --set=ON_ERROR_STOP=1 postgres <<'SQL'
SELECT 'CREATE ROLE hexfield_gateway LOGIN CONNECTION LIMIT 12'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hexfield_gateway') \gexec
SELECT 'CREATE ROLE hexfield_synapse LOGIN CONNECTION LIMIT 15'
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hexfield_synapse') \gexec
SELECT 'CREATE DATABASE hexfield_gateway OWNER hexfield_gateway'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'hexfield_gateway') \gexec
SELECT $$CREATE DATABASE hexfield_synapse OWNER hexfield_synapse ENCODING 'UTF8' LC_COLLATE 'C' LC_CTYPE 'C' TEMPLATE template0$$
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'hexfield_synapse') \gexec
REVOKE ALL ON DATABASE hexfield_gateway FROM PUBLIC;
REVOKE ALL ON DATABASE hexfield_synapse FROM PUBLIC;
SQL
