# AESX v1 release validation

The practical code uses Web Crypto with AES-128-GCM, a fresh random 96-bit nonce and a 128-bit authentication tag. A random content key is wrapped with AES Key Wrap. Password mode uses PBES2-HS256+A128KW and independent random salts. The protected header is authenticated as received. The teaching AES implementation stays in the Lab and Playground.

Unit tests exercise OpenSSL interoperability in both directions, equivalent protected header formats, duplicate keys, invalid encodings, wrong secrets, mutation, size limits, manifest and filename validation. Decryption exposes bytes only after authentication and validation. Protect reads combined files one at a time, clears temporary plaintext buffers and checks cancellation between file and cryptographic operations. Web Crypto calls already in flight can finish before cancellation returns.

The v1 wire format and provisional 25 MiB limit remain unchanged. Check the earlier native benchmarks and record new timings and representative physical-device memory values before freezing those limits. An authenticated streaming format would require its own published specification, cross-implementation tests and backward-compatible v1 support. See the [validation evidence](releases/aesx-validation.md) and [AESX profile](decisions/aesx-v1-proposal.md).
