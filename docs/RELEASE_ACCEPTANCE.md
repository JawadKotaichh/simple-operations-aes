# Release acceptance

| Scope | Evidence and status |
| --- | --- |
| P1 AES, Lab, Academy, Playground, Protect, Receive, Key Center, Vault and offline support | Implemented. See [test results](../TEST_RESULTS.md) for actual runs and [Academy coverage](releases/academy-coverage.md) for the nine-module map. |
| P1 responsive, accessibility and AESX | Desktop automation and independent OpenSSL fixtures are available. Android and iOS device runs, representative constrained-device measurements, manual assistive technology and novice participant runs are pending. |
| P2 Connected flows | Native checks cover onboarding, Matrix trust, messaging, encrypted Vault, Secure Links, opt-in Workshop sync and account erasure. A two-homeserver TLS federation test passed locally. Provider-backed OIDC, WebAuthn and push and public federation still require live verification. |
| Native deployment | Deployment units, proxy configuration, PostgreSQL migrations, backup timer and Pages workflow are in the repository. Verify public DNS, certificates, production restoration and capacity on the deployed host. |
| Independent security | An audit scope and threat model are ready. Independent approval is pending. |

Record the release commit, environment, commands, dates, failures and authorized exceptions before accepting either phase. See the [native installation guide](PRODUCTION_DEPLOYMENT.md), [security audit scope](PRODUCTION_SECURITY.md), [backup drill](BACKUP_AND_RECOVERY.md) and [testing instructions](../TESTING.md).
