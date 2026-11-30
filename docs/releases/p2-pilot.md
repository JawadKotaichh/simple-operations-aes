# P2 Connected pilot

The Workshop runs as a static app. The Connected gateway serves the account interface and an embedded Workshop. A private Synapse instance handles account authentication and device sessions. Local testing uses SQLite by default and production uses separate PostgreSQL databases for the gateway and Synapse.

| Capability | Behavior |
| --- | --- |
| Accounts | Enrollment with a password and invitation by default. Optional OIDC passkeys depend on the configured identity provider. Account settings cover device sessions, revocation, password changes and account deletion. |
| Cloud Vault | Upload AESX ciphertext and explicitly selected Workshop categories. The gateway checks ownership, version conflicts and quota. AESX secrets stay with the user. |
| Secure Links | Share ciphertext through a bearer link with an expiry and optional retrieval limit. The sender provides the AESX secret separately. Link owners can revoke future retrieval and clear access timestamps. |
| Workshop sync | Opt in to public Playground recipes, Academy progress or appearance. The browser encrypts each category with the sync passphrase. Conflicts can preserve a separate encrypted copy. Individual Local Vault packages can be copied to Cloud Vault. |
| Account deletion | Deactivation revokes sessions and removes hosted Vault data and links. Copies previously downloaded or retained in backups have separate lifecycles. |

Run the [local setup and checks](../../pilot/README.md) with synthetic data. See the [current test results](../../TEST_RESULTS.md), [production deployment guide](../PRODUCTION_DEPLOYMENT.md) and [release gates](../RELEASE_ACCEPTANCE.md).
