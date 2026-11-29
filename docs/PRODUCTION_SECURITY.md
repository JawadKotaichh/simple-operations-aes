# Production security and audit scope

| Boundary | Main risks | Controls to verify |
| --- | --- | --- |
| Static Workshop and browser | XSS, stale service worker, oversized packages and untrusted filenames | Same-origin shell allowlist, scoped cache migrations, text-only rendering and authenticated AESX validation. Review both the standalone and embedded build. |
| Gateway and homeserver | Stolen sessions, CSRF, SSRF, unsafe proxy paths and admission abuse | HTTPS, exact host/origin checks, bearer-only APIs, bounded bodies, normalized paths, rate limits and a private Synapse listener. Keep database and admin routes private at Caddy. |
| Messaging and media | Device impersonation, identity change, key rotation and leaked attachments | Matrix Rust/WASM, cross-signing, verified-device sending, ciphertext uploads and media authorization. Matrix annotation events expose the reaction and target event ID as protocol metadata. Message bodies and attachment keys remain encrypted. [Matrix reaction specification](https://spec.matrix.org/latest/client-server-api/#mreaction) |
| Vault, Workshop and links | Cross-account access, races, stale revisions, repeated redemption and secret leakage | Owner-scoped storage, encrypted packages, revision checks, atomic quota and redemption, hashed link tokens and explicit Workshop categories. |
| Operations | Backup exposure, signing-key loss, admin abuse and overretention | Restricted process accounts, protected config, encrypted backups, private administrative credentials, finite retention and tested restores. |

Give the independent reviewer the release commit, deployment settings with secrets removed, `docs/decisions/aesx-v1-proposal.md`, the Matrix policy module, the migration and backup notes, and the current test outputs. Ask them to review browser trust boundaries, authentication and account lifecycle, private-room and media policy, concurrency, failure handling, and crypto interoperability. Record each issue, impact, release owner and independent retest evidence in the review record. Independent audit approval is pending.
