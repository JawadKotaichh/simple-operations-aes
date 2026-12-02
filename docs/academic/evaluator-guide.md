# Project 6 evaluator guide

Install Node.js 24 or later. From the repository root, run `npm ci` and `npm start`. Open [AES Lab](http://127.0.0.1:4173/lab). The Lab is available without signing in.

1. Select **Encrypt** and **Explore**. Set both input formats to **HEX**. Enter message `00112233445566778899AABBCCDDEEFF` and key `000102030405060708090A0B0C0D0E0F`. Select **Run AES** and check the ciphertext against `69C4E0D86A7B0430D8CDB78070B4C55A`.
2. In **Encryption**, select round **0** for the initial AddRoundKey, then select rounds **1** through **10** individually. Under **Operation**, select **AddRoundKey** to display the completed round state. The **Output** matrix shows four rows of four hex bytes. Round 10 omits MixColumns.
3. In **Key expansion**, select **K0** through **K10** independently of the encryption round. Open **Expanded words** to inspect the 44 words. Select **Derivation** to see how the selected round key is built. For the reference key, K10 is `13111D7FE3944A17F307A78B4D2B30C5` in column-major byte order.
4. Replace both inputs with 32 zeros and select **Run AES**. The expected ciphertext is `66E94BD4EF8A2C3B884CFA59CA342B2E`. Try an invalid message to see the input error, then use **Reset** to restore the reference example.
5. Use **Guided** for a walkthrough, or choose **Watch** in the trace toolbar and press **Play** to animate the individual operations.

In a serialized state, byte index `4 * column + row` maps to the cell at that row and column. [Project 6 requirements](project-6-requirements.md)

## Verify the implementation

Run `npm test` for lookup-table, known-answer, round-state, key-schedule and legacy AESX compatibility checks. Run `npm run test:browser` for the browser walkthrough. [Testing instructions](../../TESTING.md)

The Lab displays intermediate states and keys for teaching. Use public examples in the Lab.
