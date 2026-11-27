# Project 6 acceptance

The Project 6 paragraph was extracted from the supplied course PDF on 2026-11-23 and matches the handoff.

| Requirement | Verified evidence |
| --- | --- |
| ACAD-01 · AES-128 using lookup tables | Literal tables in `src/aes.js` and exhaustive table/arithmetic tests |
| ACAD-02 · Hexadecimal message and key | Strict parser tests and browser inputs, including correction after an invalid message |
| ACAD-03 · Each round shown separately | Browser selects all 11 results; independent arithmetic tests compare every round for 20 input pairs |
| ACAD-04 · Each expanded key shown separately | Browser selects all 11 keys and expands 44 words; independent tests compare all words across 20 keys |
| ACAD-05 · 4×4 hexadecimal byte matrices | Browser verifies every standard-vector cell in all 22 matrices; unit tests verify column-major conversion |
| ACAD-06 · Actual computation | Two known-answer vectors and 400 OpenSSL comparisons, split evenly between random and deterministic inputs |
| ACAD-07 · Independent verification | Live Web Crypto comparison, deliberate mismatch detection test, and independent Node and arithmetic tests |

P0 academic acceptance recorded on 2026-11-23. See the evaluator guide and P0 release record for commands and evidence.
