# Architecture decisions

- Educational AES primitives in `src/aes.js` provide classroom traces. The separate AESX codec uses browser Web Crypto.
- The app uses native browser JavaScript and a Node server with SQLite. Tests use Node’s built-in runner and Playwright. [Current decisions](../../DECISIONS.md) · [Test commands](../../TESTING.md)
