# P0 local release

> Historical release record. For the current build, see the [evaluator guide](../academic/evaluator-guide.md) and [release acceptance](../RELEASE_ACCEPTANCE.md).

Verified on 2026-11-23 with Node 24 and headless Edge. `npm run verify` passes syntax checks, ESLint, strict TypeScript checks of the AES modules, 15 automated tests, and the static build with manifest verification.

`npm run test:browser` verifies guided and free modes, keyboard focus, all 22 displayed round and key matrices, all 44 words, known ciphertexts, Web Crypto parity, an invalid message, stage selection, byte inspection, the final-round omission, real offline reload, and the Explore route opened offline. It also verifies the mobile width and runs an automated axe WCAG A/AA scan on desktop. The scan covers automatically detectable issues. CI is configured and has not run on a remote.

Evidence: [desktop capture](screenshots/p0-desktop.png) and [mobile capture](screenshots/p0-mobile.png).

Run `npm ci`, `npm run verify` and `npx playwright install chromium` for a fresh test setup, then `npm run test:browser`. With Edge installed, PowerShell can use `$env:HEXFIELD_BROWSER_CHANNEL='msedge'` and skip the Chromium download. Run `npm start` and open the printed URL followed by `/showcase` or `/explore`. See the evaluator guide for the course demonstration.
