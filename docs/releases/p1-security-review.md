# AESX local preview security review

Review scope covers shell v36, the local loopback server, the AESX writer and reader, Receive, Key Center and Vault. The writer and reader are unchanged from shell v35. The final compatibility and release decision remains open pending representative mobile and lower-memory measurements.

| Review area | Evidence and result |
| --- | --- |
| Format and cryptographic primitives | The binary content is sealed using Web Crypto AES-128-GCM. Each package generates a fresh content key and 96-bit nonce. The compact JWE protected segment is authenticated as received. Key mode uses AES Key Wrap. Password mode uses PBES2-HS256+A128KW with a random salt and bounded iteration count. Independent OpenSSL-backed fixtures passed both directions for both modes. |
| Untrusted envelope | Input and header lengths, five segments, base64url encoding, algorithm, IV/tag sizes and password work are checked within the reader. Parser regressions cover duplicate header names, wrong secrets, changed header, wrapped key, nonce, ciphertext and tag. |
| Authenticated content | Receive renders files only after authentication and the complete manifest check. Names and MIME hints are encrypted. Names are bounded and checked for unsafe paths and duplicates. Authentication failures leave no restored rows. Text preview inserts text and downloads use a generic content type. |
| Browser retention | The local server binds to loopback and the normal browser suite sees only same-origin GET requests. The service worker admits only known shell resources. Protected keys and package ciphertext require explicit saves. Generated and imported plaintext keys remain in page state, and copy actions are deliberate. |
| Interruption and storage | Cancellation discards results after any in-flight browser operation returns. The suite covers a removed Vault entry before and during authentication, stale key unlocks, transaction failure, interrupted separate batches and recovery. Checks of local records cannot recall a previously downloaded copy. |
| Resources | The contents are limited to 25 MiB aggregate and 64 entries. Windows process counters and a limited V8 old-space run give desktop evidence. The package uses contiguous buffers and can allocate much more than the input size. Physical phones and low-memory browsers still need direct measurements. |

The design assumes a trusted app origin, browser and operating system. Anyone holding a password-protected package can try password guesses offline. A clipboard, downloaded file or an already opened plaintext can outlive a page or local deletion. The implementation does not guarantee browser memory erasure. These boundaries remain documented in Help and the format decision.

The code review and interoperability results support keeping the approved preview profile for device testing. Freeze the wire format and resource limits after reviewing the pending evidence. No production security claim is made by this review.

[AESX format decision](../decisions/aesx-v1-proposal.md), [desktop benchmarks](aesx-validation.md), [JWE compact serialization](https://www.rfc-editor.org/rfc/rfc7516.html#section-3.1), [AES Key Wrap](https://www.rfc-editor.org/rfc/rfc7518.html#section-4.4), and [PBES2](https://www.rfc-editor.org/rfc/rfc7518.html#section-4.8).
