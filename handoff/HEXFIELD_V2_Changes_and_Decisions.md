# HEXFIELD V2 — What Changed and What Still Needs Approval

> Historical design handoff. For current setup, features and grading steps, see the [README](../README.md) and [Project 6 evaluator guide](../docs/academic/evaluator-guide.md).

## Confirmed and locked

- Project 6's exact text now grounds the academic P0 rubric.
- Table-driven AES uses a correct Rijndael S-box and precomputed GF multiplication lookup tables; T-tables are **not specified** by the professor.
- Show Round 0 + every round result 1–10 separately. Show each K0–K10 as 4×4 hexadecimal state; compute 44 words.
- Require column-major state mapping and independent test vectors (including zero-key/zero-block).
- HEXFIELD branding and black/citron direction are final product-design choices; White remains a secondary theme, no permanent left sidebar.
- P0 can proceed without further questions; P1 and P2 do not delay it.
- Expanded Codex implementation sequence, acceptance evidence and genuine grader walkthrough.

## Choices Codex should not silently assume

- P1: finalize and test `.aesx` serialization, authenticated metadata, password KDF/key wrapping, safe file-size caps before shipping compatible packages.
- P2: decide whether the target is a real public platform or restricted demonstration; then approve identity provider and account recovery policy, hosting budget, domain, data region, retention and quotas.
- Public launch: perform a name/trademark/domain check and agree whether to open-source the repository.

## Recommended action

Begin P0 now. Review genuine AES test evidence and the instructor-facing Showcase before authorizing the full P1. Build P2 only after the security architecture is approved.
