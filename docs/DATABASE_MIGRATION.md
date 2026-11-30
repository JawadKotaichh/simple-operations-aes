# Database migration

Local development defaults to SQLite. The production gateway uses `PILOT_GATEWAY_DATABASE_URL` and a bounded PostgreSQL pool. Gateway DDL runs in one transaction with a schema version and an advisory lock. The shared store serializes quota changes, revisions, account retirement and limited link redemption across independent connections. PostgreSQL serializes gateway transactions through a shared advisory lock. This favors correctness for the first production release and limits write throughput.

To migrate pilot records, stop both services and take a complete backup. Create an empty gateway database and run:

```sh
node --env-file=/path/to/private-migration.env pilot/migrate-sqlite.mjs /path/to/stopped/pilot.sqlite
```

The importer copies ciphertext, revisions, digests, access history, media reservations, tombstones and push subscriptions in one PostgreSQL transaction. It refuses a populated destination. Confirm row counts, open representative Vault revisions with their original secrets and test existing Secure Links on an isolated host before cutover. Keep the stopped SQLite database for rollback. Migrate Synapse separately with its supported `synapse_port_db` utility and preserve its server name, signing key and media directory. [Synapse PostgreSQL and SQLite migration](https://element-hq.github.io/synapse/latest/postgres.html)

`bash scripts/deploy/test-gateway-restore.sh` exercises PostgreSQL concurrency, SQLite import and restoration from an encrypted dump into a separate database. The test uses disposable local database storage and generated backup keys.
