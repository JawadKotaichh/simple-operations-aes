# Production security and audit scope

| Boundary | Main risks | Controls to verify |
| --- | --- | --- |
| Static Workshop and browser | XSS, stale service worker, oversized packages and untrusted filenames | Same-origin shell allowlist, scoped cache migrations, text-only rendering and authenticated AESX validation. Review both the standalone and embedded build. |
| Gateway and homeserver | Stolen sessions, CSRF, SSRF, unsafe proxy paths and admission abuse | HTTPS, exact host/origin checks, bearer-only APIs, bounded bodies, normalized paths, rate limits and a private Synapse listener. Keep database and admin routes private at Caddy. |
| Messaging and media | Device impersonation, identity change, key rotation and leaked attachments | Matrix Rust/WASM, cross-signing, verified-device sending, ciphertext uploads and media authorization. Matrix annotation events expose the reaction and target event ID as protocol metadata. Message bodies and attachment keys remain encrypted. [Matrix reaction specification](https://spec.matrix.org/latest/client-server-api/#mreaction) |
| Vault, Workshop and links | Cross-account access, races, stale revisions, repeated redemption and secret leakage | Owner-scoped storage, encrypted packages, revision checks, atomic quota and redemption, hashed link tokens and explicit Workshop categories. |
| Operations | Backup exposure, signing-key loss, admin abuse and overretention | Restricted process accounts, protected config, encrypted backups, private administrative credentials, finite retention and tested restores. |

Give the independent reviewer the release commit, deployment settings with secrets removed, `docs/decisions/aesx-v1-proposal.md`, the Matrix policy module, the migration and backup notes, and the current test outputs. Ask them to review browser trust boundaries, authentication and account lifecycle, private-room and media policy, concurrency, failure handling, and crypto interoperability. Record each issue, impact, release owner and independent retest evidence in the review record. Independent audit approval is pending.

## Independent acceptance checklist

| Check | Method and expected result | Evidence and acceptance |
| --- | --- | --- |
| Browser trust and account isolation | Exercise hostile origins, tab replacement, logout during sync, account switching, and direct Vault and media requests using two synthetic accounts. Reject unauthorized access and preserve user-selected conflict outcomes. | Record redacted HTTP status, origin and sync outcomes. Accept when the reviewer finds no unauthorized transfer or stale write to another account. |
| Matrix and providers | Validate external WebAuthn and recovery, session revocation, device limits, retained media deletion, push endpoints and real two-server federation with the proposed configuration. Check least-privilege handling of the gateway’s Synapse admin token. | Record server/provider versions and redacted outcomes. Resolve findings involving authentication bypass, cross-account delivery or unexpected retention. |
| Storage, integrity and recovery | Interrupt concurrent writes and backup operations, restore a copy, verify authorized decryption and review key custody and log hygiene. | Record database, media and archive checksums and retained access boundaries. Accept when restored content and access controls match expectations and no secrets appear in logs. |

The Synapse adapter uses the private homeserver handle, device datastore and media repository for device counts, erased-account checks, local media listings and deletion. Synapse 1.166.0 is the supported version. The gateway uses documented Matrix APIs for sign-in and public Synapse Admin APIs for reconciliation. The version guard and native lifecycle regressions cover compatibility for this release. Independent review still needs to assess the broad reconciliation credential, server-side media deletion windows, external provider policies, browser storage on shared profiles and behavior during sustained load or failover.
