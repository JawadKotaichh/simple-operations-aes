# Production security and audit scope

| Boundary | Main risks | Controls to verify |
| --- | --- | --- |
| Static Workshop and browser | XSS, stale service worker, oversized packages and untrusted filenames | Same-origin shell allowlist, scoped cache migrations, text-only rendering and authenticated AESX validation. Review both the standalone and embedded build. |
| Gateway and homeserver | Stolen sessions, CSRF, SSRF, unsafe proxy paths and admission abuse | HTTPS, exact host/origin checks, bearer-only APIs, bounded bodies, normalized paths, rate limits and a private Synapse listener. Keep database and admin routes private at Caddy. |
| Vault, Workshop and links | Cross-account access, races, stale revisions, repeated redemption and secret leakage | Owner-scoped storage, encrypted packages, revision checks, atomic quota and redemption, hashed link tokens and explicit Workshop categories. |
| Operations | Backup exposure, signing-key loss, admin abuse and overretention | Restricted process accounts, protected config, encrypted backups, private administrative credentials, finite retention and tested restores. |

Give the independent reviewer the release commit, deployment settings with secrets removed, `docs/decisions/aesx-v1-proposal.md`, the Matrix policy module, the migration and backup notes, and the current test outputs. Ask them to review browser trust boundaries, authentication and account lifecycle, account route restrictions, concurrency, failure handling, and crypto interoperability. Record each issue, impact, release owner and independent retest evidence in the review record. Independent audit approval is pending.

## Independent acceptance checklist

| Check | Method and expected result | Evidence and acceptance |
| --- | --- | --- |
| Browser trust and account isolation | Exercise hostile origins, tab replacement, logout during sync, account switching, and direct Vault and Secure Link requests using two synthetic accounts. Reject unauthorized access and preserve user-selected conflict outcomes. | Record redacted HTTP status, origin and sync outcomes. Accept when the reviewer finds no unauthorized transfer or stale write to another account. |
| Matrix and providers | Validate external WebAuthn and recovery, session revocation, device limits and the identity endpoint allowlist with the proposed configuration. | Record server/provider versions and redacted outcomes. Resolve findings involving authentication bypass, cross-account access or unexpected retention. |
| Storage, integrity and recovery | Interrupt concurrent writes and backup operations, restore a copy, verify authorized decryption and review key custody and log hygiene. | Record database and archive checksums and retained access boundaries. Accept when restored content and access controls match expectations and no secrets appear in logs. |

The Synapse adapter uses the private device datastore to enforce the session limit. Synapse 1.166.0 is the supported version. The gateway forwards only allowlisted account routes and handles account registration and lifecycle cleanup locally. Review the external provider policy, browser storage on shared profiles, and behavior under sustained load or failover.
