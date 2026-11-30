# Release acceptance

| Scope | Evidence and status |
| --- | --- |
| P1 AES, Lab, Academy, Playground, Protect, Receive, Key Center, Vault and offline support | Implemented. See [test results](../TEST_RESULTS.md) for actual runs and [Academy coverage](releases/academy-coverage.md) for the nine-module map. |
| P1 responsive, accessibility and AESX | Desktop automation and independent OpenSSL fixtures are available. Android and iOS device runs, representative constrained-device measurements, manual assistive technology and novice participant runs are pending. |
| P2 Connected flows | Native checks cover onboarding, Matrix trust, messaging, encrypted Vault, Secure Links, opt-in Workshop sync and account erasure. A two-homeserver TLS federation test passed locally. Provider-backed OIDC, WebAuthn and push and public federation still require live verification. |
| Static deployment | GitHub Pages is public and publishes the Workshop from main. Baseline homepage, Academy and service-worker responses were verified over HTTPS. [Baseline Pages run](https://github.com/JawadKotaichh/simple-operations-aes/actions/runs/46306260511) |
| Connected production | Native units, proxy configuration, PostgreSQL migrations and backup timer have automated and isolated test evidence. VPS deployment, public DNS, provider credentials, certificates, production restoration and capacity remain pending. |
| Independent security | An audit scope and threat model are ready. Independent approval is pending. |

Record the release commit, environment, commands, dates, failures and authorized exceptions before accepting either phase. See the [native installation guide](PRODUCTION_DEPLOYMENT.md), [security audit scope](PRODUCTION_SECURITY.md), [backup drill](BACKUP_AND_RECOVERY.md) and [testing instructions](../TESTING.md).

Manual checklists are available for [Android, iOS and low-memory devices](MOBILE_ACCEPTANCE.md), [screen readers and keyboard access](ACCESSIBILITY_ACCEPTANCE.md), [novice learners](NOVICE_USABILITY_TESTING.md), [independent AESX validation](AESX_FINAL_VALIDATION.md) and [independent security review](PRODUCTION_SECURITY.md).

## Repository protection

The repository currently has no effective protection rule on `main`. To require CI for future updates, open **Settings → Branches → Add branch protection rule**, enter `main`, enable **Require status checks to pass before merging**, and select the GitHub Actions checks **verify**, **browser**, **connected** and **connected-postgres**. Keep force pushes and deletions disabled. Save the rule after agreeing how maintainers should handle direct pushes and emergency releases.
