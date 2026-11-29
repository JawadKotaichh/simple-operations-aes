# Engineering decisions

- Use GitHub Pages for the static Workshop and a native Linux gateway and Synapse behind Caddy. Keep SQLite for development and independent PostgreSQL databases in production.
- Use Synapse invitation tokens by default. Public password registration and federation require deployment configuration. Link OIDC accounts explicitly when invitation-only mode is active.
- Keep AESX v1. Read file bundles sequentially and validate v1 on representative low-memory devices before raising limits or specifying a new format.

- Vault and protected-key bulk removal targets the IDs known to the confirming tab, including Vault entries hidden by filters; records subsequently saved elsewhere are preserved. A refresh failure after a committed mutation is reported separately from transaction failure.

- 2026-11-24: The product target is the complete HEXFIELD platform, potentially public-facing later; development remains local. Public deployment, purchases, domain registration and production security approval remain separate decisions.
- Separate P1 engineering completion and security prerequisites from external physical-device and human-usability acceptance. Pending external testing must not block unrelated development; the isolated Matrix pilot may begin once the required engineering and security prerequisites are met. Do not represent external acceptance or AESX compatibility as complete without evidence.
- The local Matrix pilot's approved provisional limits are configurable: 5 trusted devices per account, 25 group participants, 30-day server ciphertext retention, 250 MiB per account, 24-hour default and 7-day maximum sharing-link lifetime, and 7-day minimal share-access record retention. Actual enforcement and retention deletion must be tested, not presumed.

- Academic AES is table-driven and isolated from practical encryption. Practical preview uses Web Crypto; see docs/decisions/aesx-v1-proposal.md.
- AESX v1 is approved for local validation. The writer emits canonical headers and the reader accepts equivalent field order/whitespace with duplicate and unsupported field rejection. Password work and file limits remain provisional pending acceptance evidence.
- Development remains local and private. Matrix with Rust/WASM crypto is approved for an isolated pilot after P1 engineering and security prerequisites; unrelated external usability testing does not block the pilot. See docs/decisions/p2-messaging-proposal.md.
- Recovery is via a trusted device or user-held secret. Public deployment, spending and production claims need separate user approval.
- Current implementation uses Node and browser JavaScript. Its baseline and security boundaries are described under docs/decisions.
- Protected Key Center storage uses the provisional password AESX profile with an independently random content key and is explicit opt-in. The key label remains visible locally. Password or all recovery copies lost means the protected key cannot be recovered.
- Local key persistence wraps a generated unlock key with the provisional password-protected AESX profile. The database stores the encrypted package and public label. This is an opt-in preview until AESX validation completes.
- White appearance is a local user preference. Obsidian remains the initial default.
- Reduced motion can be explicitly selected and remembered locally; the system reduced-motion preference is still respected.
- Academy remediation reflects the most recently scored challenge; only bounded missed-question indices are stored, and only when lesson progress saving is enabled. No answers or entered secrets are stored for this feature.
- The verification center compares all 44 words of the public NIST FIPS 197 (2023) Appendix A.1 AES-128 schedule. Its report records the result and first mismatching index without including key words.
- Responsive regression measures after a rendered frame following each resize. A separate stress script also checks immediate post-resize widths; mastery-challenge ciphertext is allowed to wrap to prevent horizontal overflow.
History is stored only after explicit opt-in, contains action/result/timestamp only, and is capped at 100. It uses the existing IndexedDB with a v3 history store. A browser regression verifies the v2-to-v3 upgrade preserves packages and protected keys.
