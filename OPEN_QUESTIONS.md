# Decisions and outstanding gates

Open production inputs include the gateway host and DNS, OIDC and push provider settings, backup custody, a public Matrix peer for production federation verification, load targets and independent audit acceptance. See [release acceptance](docs/RELEASE_ACCEPTANCE.md) for current gates.

Local AESX v1 validation is approved using compact JWE, AES-128-GCM, AES Key Wrap and PBES2-HS256+A128KW. The writer remains canonical. The reader accepts equivalent field order and JSON whitespace while rejecting duplicates and unsupported fields. A passing interoperability, tamper, performance and memory suite is required before freezing compatibility or marking the practical tools production-ready. The writer's 600,000 PBKDF2 iterations and the initial 25 MiB per-file limit remain provisional. [AESX design](docs/decisions/aesx-v1-proposal.md)

Matrix is approved for an isolated P2 pilot after the P1 engineering and security prerequisites are satisfied; unrelated external usability testing does not block the pilot. Use Rust crypto through WASM, a federation-disabled local homeserver and Element Web for interoperability. The provisional device, group, retention, sharing and storage limits are approved and must remain configurable; see DECISIONS.md. Real acceptance must verify policy for room keys on unverified devices alongside device trust, recovery, group changes, attachment handling and access restrictions. [P2 pilot](docs/decisions/p2-messaging-proposal.md)

Public deployment, hosting purchases, domain registration, irreversible actions and production security claims still require separate approval. Publish credible retention and recovery behavior before any connected launch.
