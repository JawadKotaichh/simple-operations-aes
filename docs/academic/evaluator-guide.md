# Project 6 evaluator guide

1. Install Node.js 20 or later. In this folder run `npm test`, then `npm start`. Open the printed local URL; no account is required.
2. Under Project Showcase choose Free testing. Enter message `00112233445566778899AABBCCDDEEFF` and key `000102030405060708090A0B0C0D0E0F`, then select Compute trace. The expected ciphertext is `69C4E0D86A7B0430D8CDB78070B4C55A`. Browser Web Crypto independently checks the result when available.
3. Select each round 0–10. The matrix is the result of that round's AddRoundKey, with bytes mapped as `state[row][column] = bytes[4*column+row]`. Round 10 omits MixColumns.
4. Select each key K0–K10. Expand the words section to inspect all 44 words and the selected key's word derivation. K10 for the standard key is `13111D7FE3944A17F307A78B4D2B30C5`.
5. Change both fields to 32 zeroes and compute. The expected output is `66E94BD4EF8A2C3B884CFA59CA342B2E`. Try a malformed input; an error identifies it and preserves the preceding computed trace.
6. The literal S-box and precomputed GF multiplication tables are in `src/aes.js`; `test/aes.test.js` checks the tables, known outputs, independent key expansion, and random and seeded OpenSSL comparisons.

Guided presentation offers a short five-step walkthrough. See the P0 release record for browser, offline and accessibility evidence. Educational AES exposes intermediate values and must not be used for confidential data.
