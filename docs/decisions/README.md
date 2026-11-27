# Architecture decisions

- Educational AES primitives are isolated in `src/aes.js`; they are for tracing, not confidential data. Practical encryption will use a separate platform cryptography path.
- Initial tests use Node's built-in test runner without dependencies; the eventual UI stack and full tooling remain to be selected.
