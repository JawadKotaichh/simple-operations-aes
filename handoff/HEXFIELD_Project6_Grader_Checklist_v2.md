# HEXFIELD — Project 6 Instructor/Grader Checklist (V2)

> Historical design handoff. For current setup, features and grading steps, see the [README](../README.md) and [Project 6 evaluator guide](../docs/academic/evaluator-guide.md).

This is excerpted from the complete implementation master plan. The professor’s quoted requirements are the authority. This file is a quick reference, not a replacement for the master plan.

# 21. Final locked Project 6 contract and demonstration checklist

This section is the **final authoritative academic interpretation** based on the professor's exact words supplied on 23 November 2026, not a creative extension or an invented rubric.

> Project-6. Simple-Operations AES  
> Implement AES-128 using lookup tables.  
> The software should be able to show the results for each round separately and the key expansion for each round separately.  
> The software should take inputs of the Message and Key in Hexadecimal and it should display the results in Hexadecimal as a State of (4 by 4) byte Matrix.

## 21.1 Requirement-to-visible-evidence matrix

| Lecturer's statement | Implementation requirement | What an instructor can inspect without source-code knowledge | How Codex verifies it |
|---|---|---|---|
| AES-128 | Real 16-byte block + 16-byte key algorithm, 10 rounds | Enter any valid hex pair, run it, view round-by-round ciphertext | Known-answer and randomized independent reference tests |
| Using lookup tables | Literal AES S-box, precomputed table-driven GF products for MixColumns, inspectable round constants | Optional educational S-box browser and a short “Lookup tables used” explanation in Showcase | Unit tests for all 256 table entries, explicit source review and documentation |
| Each round separately | Round 0 initial AddRoundKey, labeled rounds 1–10; immutable results after compute until new run | Click 0, 1, 2, …, 10; see their separate 4×4 matrices and serialized hex | Trace length = 11; direct byte-by-byte checks vs known reference |
| Key expansion for each round separately | Derive exactly 44 32-bit words; present round keys K0–K10 | Choose any K; see 4×4 matrix + hex; optional word derivation | 44 words, 11 keys, correct FIPS schedule tests |
| Hex message and key | Exactly 32 hex digits per field for one AES block | Independent inputs, clear errors on too short/long/non-hex | Boundary and invalid-input tests |
| Hex 4×4 matrix results | Column-major 16-byte AES state, each cell two uppercase hex digits | Clearly labeled rows/columns; final Round 10 matrix | Serialization/mapping test: `matrix[r][c] = bytes[4*c+r]` |

**Note:** “Using lookup tables” does **not** explicitly say “AES T-tables.” Use the documented S-box + finite-field lookup-table interpretation and preserve code modularity for future professor clarification. T-table support is **not a delivery prerequisite** unless the instructor later supplies additional written instructions.

## 21.2 Standard expected output and matrix, correctly oriented

Use the following public AES-128 known-answer test in onboarding, verification, browser tests and the instructor demo:

```text
Message  00112233445566778899AABBCCDDEEFF
Key      000102030405060708090A0B0C0D0E0F
Output   69C4E0D86A7B0430D8CDB78070B4C55A
```

When the output is displayed **as a 4×4 column-major byte state**, the final matrix must be:

```text
      C0  C1  C2  C3
R0    69  6A  D8  70
R1    C4  7B  CD  B4
R2    E0  04  B7  C5
R3    D8  30  80  5A
```

The original master key `K0` must display as:

```text
      C0  C1  C2  C3
R0    00  04  08  0C
R1    01  05  09  0D
R2    02  06  0A  0E
R3    03  07  0B  0F
```

**Warning for Codex:** Never display the first 16 serialized bytes row by row as `69 C4 E0 D8` in the top row; that is *column*-serialization, not the correct visual row layout. The serialization invariant is `state[row, column] = bytes[4 × column + row]`.

A useful second oracle is the AES-128 **all-zero** case:

```text
Message  00000000000000000000000000000000
Key      00000000000000000000000000000000
Output   66E94BD4EF8A2C3B884CFA59CA342B2E
```

Both values are independently established AES-128 reference outputs, not “passes” unless the actual program computes and compares them.

## 21.3 Tables, round ordering, and key-schedule proof

- S-box: 256 correct bytes, indexed by the incoming byte; for example `SBOX[0x00] = 0x63` and `SBOX[0x53] = 0xED`.
- Field products: table-driven `×02` and `×03` in AES's `GF(2^8)` polynomial basis; tables are generated/verified once and defined deterministically. Test every entry against an independent field-multiplication oracle, including values requiring reduction modulo `0x11B`.
- Round constants: correct `Rcon` sequence used every fourth word for AES-128.
- Initial step: `state0 = plaintext XOR K0`.
- Rounds 1–9: `SubBytes → ShiftRows → MixColumns → AddRoundKey`.
- Round 10: `SubBytes → ShiftRows → AddRoundKey`, **without** `MixColumns`.
- Key expansion: `w[0]…w[43]`; `K[r]` comprises `w[4r]…w[4r+3]` for `r = 0…10`.
- Keep UI stage terminology distinct from *round result*. An intermediate `SubBytes` state is **not** the final result of that round.
- Stage-level before/after animations are valuable for the product and should be fully correct, but they are not extra text in the Project 6 assignment.

## 21.4 Precise grader walkthrough

1. Start the application on a clean device or clean browser profile; **do not require an account**.
2. Open **Project Showcase → Free Testing**, with `Message` and `Key` clearly labeled and both editable.
3. Paste the reference plaintext/key; run the actual computation and reveal the 32-character ciphertext.
4. View **Round 0 (Initial AddRoundKey)** and click through **Rounds 1–10**. Every round must be independently selectable and show **its own 4×4 hexadecimal matrix**.
5. Open the **Key Schedule** and click **K0–K10** individually, with the 11 corresponding 4×4 matrices. Show the 44 words/derivations when requested.
6. View the result from Round 10 and compare it against the reference ciphertext. Open the operation order for Round 10 and confirm MixColumns is absent.
7. Replace the key and plaintext with another valid vector; verify no prior output is reused or left stale.
8. Test invalid hex; see inline field errors that identify the issue without corrupting the last valid computed trace.
9. Demonstrate where the literal lookup tables and their test files live in the repository.
10. Provide test command outputs and genuine screenshots—not recreated or altered evidence.

## 21.5 P0 “ready for submission” checklist

- [ ] AES-128 algorithm is computed for any valid input pair, not a fixed reference slide.
- [ ] The S-box and GF multiplication lookup tables are inspectable; table tests pass.
- [ ] The initial AddRoundKey and all ten end-of-round outputs are independently accessible.
- [ ] All 11 round keys and the 44-word schedule are computed and accessible.
- [ ] Every state and round key is rendered as a 4×4 array of two-digit hex bytes with correct mapping.
- [ ] Input error messages are accurate, focusable, and do not silently pad/convert/truncate.
- [ ] The standard and zero vectors pass, and additional independent oracle comparisons pass.
- [ ] Round 10 demonstrably omits MixColumns.
- [ ] Showcase Guided and Free modes operate without login or network after initial resources are available.
- [ ] A course evaluator can complete the walkthrough using the standalone Workshop.
- [ ] Source code, README, test logs, screenshots and requirement checklist reflect what actually works.

