# Project 6 requirements and evidence

EECE 455/632 Project 6 is **Simple-Operations AES**. The course brief calls for a user-friendly educational GUI with AES-128 lookup tables, hexadecimal input, separate round and key-expansion results, and 4×4 hexadecimal byte matrices.

| Requirement | Implementation and verification |
| --- | --- |
| AES-128 using lookup tables | SubBytes and SubWord index the 256-entry S-box. MixColumns uses precomputed multiplication-by-`02` and multiplication-by-`03` tables with byte XOR. Tests check the table entries against independent finite-field arithmetic. [AES source](../../src/aes.js) |
| Hexadecimal message and key | AES Lab accepts exactly 32 hex digits for each 128-bit input. Parser and browser tests cover invalid input. [Lab markup](../../index.html) |
| Separate round results | The Lab can select initial AddRoundKey and rounds 1–10 and inspect each operation. Independent arithmetic tests compare all round states for 20 message/key pairs. [AES tests](../../test/aes.test.js) |
| Separate key expansion | The key selector shows K0–K10 independently of the data state. The expanded-words view shows 44 words and their derivation. Tests check the published FIPS 197 round keys and an independent schedule. [AES tests](../../test/aes.test.js) |
| 4×4 hexadecimal byte matrices | The Lab renders the operation states and round keys as labeled matrices in AES column-major order. Browser tests exercise all rounds and keys, and unit tests verify the byte-to-matrix mapping. [Browser checks](../../scripts/workshop-browser.mjs) |
| Educational GUI | AES Lab provides guided walkthroughs and playback. Academy provides computed examples and practice. The academic demo runs without an account. [Evaluator guide](evaluator-guide.md) |

## Lookup-table strategy

HEXFIELD follows the byte-oriented implementation in the course lecture. ShiftRows uses byte indexing, AddRoundKey uses XOR, and the data flow keeps the individual operation states available for inspection. The lecture also describes a 32-bit optimization using four combined tables, T0–T3. The Project 6 brief specifies lookup tables without specifying a table layout.

The AESX file workflow also calls the lookup-table AES engine. AES-GCM and AES Key Wrap reuse the same block rounds without collecting the Lab's trace.

Independent verification includes published AES, GCM and Key Wrap known answers, seeded and random inputs checked against an arithmetic reference, and legacy AESX packages generated with OpenSSL. [Tests and current results](../../TEST_RESULTS.md)
