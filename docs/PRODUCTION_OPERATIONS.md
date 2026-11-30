# HEXFIELD operations

- Use `/livez` to check the HTTP process and `/readyz` to check SQLite readiness. After setting GitHub credentials, exercise the GitHub sign-in flow separately.
- The service journal records operation names, HTTP status and duration. A host-local collector can read `http://127.0.0.1:4173/internal/metrics` for database and upload metrics. Caddy keeps this endpoint private.
- `HEXFIELD_DB` selects the on-disk SQLite file. Keep its parent directory writable only by the app service. Sessions, link records and encrypted file contents share the database.
- `MAX_TRUSTED_DEVICES`, `DEFAULT_SHARE_HOURS`, `MAX_SHARE_HOURS`, `SHARE_ACCESS_DAYS`, `VAULT_VERSION_DAYS`, and `CIPHERTEXT_QUOTA_MIB` control Connected limits and retention.
- Users can revoke HEXFIELD sessions or delete their own hosted data in **Account**. Rotating the GitHub OAuth secret requires updating `gateway.env` and restarting the Node service.
