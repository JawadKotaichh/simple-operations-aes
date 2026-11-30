# Engineering decisions

- Use GitHub Pages for the static Workshop. The full app serves Workshop and Connected from the same Node server and page shell. Caddy provides HTTPS on the hosted setup.
- Use GitHub OAuth to identify users. SQLite stores HEXFIELD accounts, revocable sessions, encrypted files, Vault revisions and Secure Links. Development and deployment both use one database file.
- Keep AESX v1. Read file bundles sequentially and validate v1 on representative low-memory devices before raising limits or specifying a new format.

- Vault and protected-key bulk removal targets the IDs known to the confirming tab, including Vault entries hidden by filters; records subsequently saved elsewhere are preserved. A refresh failure after a committed mutation is reported separately from transaction failure.

- The static Workshop is public. A production Connected deployment, purchases and domain changes require separate approval.
- Track engineering verification separately from physical-device usability, independent security and AESX compatibility acceptance.
- Connected defaults to five sessions per account, a 30-day Vault revision retention window, a 250 MiB ciphertext quota, and a 24-hour default and seven-day maximum link lifetime. Share access timestamps are retained for seven days. The deployment can configure these limits.

- Academic AES uses byte-oriented lookup tables and preserves each operation state for teaching. AESX uses Web Crypto for practical encryption. [AES requirements](docs/academic/project-6-requirements.md) · [AESX proposal](docs/decisions/aesx-v1-proposal.md)
- AESX v1 is approved for local validation. The writer emits canonical headers and the reader accepts equivalent field order/whitespace with duplicate and unsupported field rejection. Password work and file limits remain provisional pending acceptance evidence.
- File Storage derives its encryption input locally from the stable account ID and a password per file. The server stores the encrypted contents and listing metadata.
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
