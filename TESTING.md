# Testing

## Current release commands

- `npm run verify` and `npm run test:browser` for Workshop unit, lint, types, build, accessibility, viewport and offline tests.
- `node scripts/p1-zoom-audit.mjs` for actual browser zoom. Build with `HEXFIELD_BASE_PATH=/simple-operations-aes/` and run `node scripts/pages-browser.mjs` for subpath navigation and offline reload.
- `npm --prefix pilot run build` and `npm --prefix pilot test` for Connected build and gateway authorization, media, registration, cookies and push checks.
- `npm run test:connected-ui` after the Connected build for sign-in validation, account disclosures, responsive panels and accessibility. Authenticated layouts use fixture visibility; real account behavior remains in the `p2-*` suites.
- `node scripts/p2-registration.mjs`, `node scripts/p2-browser.mjs`, `node scripts/p2-workshop.mjs` and `node scripts/p2-load.mjs` against a local Synapse stack and disposable accounts. See [Connected setup](pilot/README.md) for browser and credential settings.
- `bash scripts/deploy/test-gateway-restore.sh` on Linux with native PostgreSQL and age for cross-pool concurrency, SQLite import and encrypted restore. See [deployment verification](docs/PRODUCTION_DEPLOYMENT.md) for Caddy and systemd checks.
- `bash scripts/deploy/test-postgres-stack.sh` for the native browser and full local restore suite, and `bash scripts/deploy/test-federation.sh` for a two-homeserver TLS test. Both need the native Synapse virtual environment.
- `npm audit --audit-level=high` and `npm --prefix pilot audit --audit-level=high` for the npm dependency trees.

The [mobile](docs/MOBILE_ACCEPTANCE.md), [accessibility](docs/ACCESSIBILITY_ACCEPTANCE.md) and [novice usability](docs/NOVICE_USABILITY_TESTING.md) protocols describe manual evidence to collect.

The browser suite now follows the simplified interface: sequential Academy stages, a single-question challenge, two Playground modes, Encrypt/Open tabs and separate Saved files/Keys routes. Assertions for removed Search, goals, Deep Dive, Recipes and Reference controls have been retired. Historical results below describe earlier interfaces and are not evidence for the current build.

2026-11-23: `npm test` on Node v24.16.0: 3 tests passed, 0 failed. Tests cover strict input, two column-major matrices and all 256 entries of each lookup table against independently calculated field arithmetic. No browser, integration, encryption oracle or accessibility tests have been run. `pdftotext` was unavailable; Python `pypdf` was not installed.

2026-11-23 continued: `npm test` passed 6 tests including FIPS intermediate operations, round 1, K1/K10, known standard and zero vectors, final-round omission and 200 random Node/OpenSSL comparisons. Attempt to open localhost in the in-app browser failed because the automatic origin approval review timed out; no UI, responsive, accessibility or screenshot verification was obtained.

2026-11-23: `npm test`: 7 tests passed, including deliberate mismatch and unequal-length comparison. Browser on localhost: standard and zero vectors displayed expected ciphertext and Web Crypto match; invalid message showed an error and preserved the previous trace; guided mode opened; round 10 and K10 were selected in the previous browser check. Full E2E, mobile, offline and accessibility testing remains outstanding.

2026-11-23: `npm test`: 8 tests passed, including Hamming distance and a one-bit avalanche check. Browser check: one-bit flip changed Message B and showed 1 differing bit in Round 0 and 65 in Round 10; round 10 selector displayed both computed ciphertext matrices. Export and mobile were not tested.

2026-11-23: `npm test` passed 8 tests and `node --check src/app.js` passed after adding Academy. Academy has not yet been browser-tested; the earlier preview tab was unavailable. No Academy mastery or progress tests exist.

2026-11-23: `npm test` passed 9 tests, including native AES-GCM round trip, distinct generated nonces, tampering, wrong key and short ciphertext rejection. Browser confirmed lesson 1 correct-answer feedback. Service worker offline and local progress persistence were not tested. Extracted Project 6 text from the provided PDF using bundled pypdf and confirmed it matches the handoff.

2026-11-23: `npm test`: 10 tests passed, including all expanded words checked against independent arithmetic key expansion for 20 random keys. `node --check src/app.js` and `node --check sw.js` passed. Browser selected rounds 0–10 and K0–K10, confirming each selected label and 16 matrix cells. This is not a full accessibility, offline, mobile or screenshot test.

Browser checks: Guided Next reached step 2, 44 word elements were present, and Web Crypto reported a match after reload. At an emulated 390×844 viewport, initial header overflow was fixed; after reload the document scroll width equaled its client width (375 CSS pixels). This is a responsive smoke check, not a full mobile/accessibility audit.

2026-11-23: Added a reproducible 200-case seeded OpenSSL comparison (seed `4a17c0de`); all 11 automated tests pass. Browser checks verified Enter activates Round 2 and keeps focus on its selector, editing warns that the trace is stale, and recomputing the zero vector yields the expected ciphertext with a Web Crypto match. Captured a genuine Round 10 view in the browser session; it has not been saved as a project screenshot artifact. Full offline and accessibility verification, automated browser suite and release evidence are still pending.

2026-11-23: `npm test` passed 14 tests. New tests compare every round with an independent arithmetic implementation for 20 random message/key pairs, and simulate shell installation, replacement, network failure, cache fallback and excluded requests. These service-worker unit tests do not establish actual offline browser behavior.

2026-11-23: `npm run check`, `npm run build` and `npm test` passed (14 tests). In the browser, after reload, the skip link, labeled round selector group and four scoped column headers were present, and the standard ciphertext remained correct. This was a structural smoke check, not a screen-reader audit.

2026-11-23: `npm run check`, `npm run build` and `npm test` passed (15 tests). Browser verified guided step 4 selects Round 10 and K10; checked the hex output and all 16 column-major cells for each of 11 rounds and 11 keys, with zero discrepancies against the independently tested engine outputs. An isolated local test server on port 4191 could not be reached from the in-app browser (connection timeout), so no real offline reload was tested; the test server was stopped.

2026-11-23: `npm run verify` passed: syntax checks, 15 tests, build and integrity/control checks for six static files. It is not a browser E2E, lint or typecheck.
 
2026-11-23: P0 release verification passed in headless Edge using npm run test:browser. The first sandboxed launch failed; the authorized isolated browser run succeeded. The desktop axe WCAG scan reported no violations. Both PNG captures were generated from the running app. npm run verify passed with lint, strict AES module checking and all 15 tests.
 
2026-11-23: P1 browser automation exercised playback, the Lab before-state, Academy feedback, Stage comparison, selected key-bit avalanche, and AESX Protect and Receive with the network disabled. Confirmed that a wrong secret produces no restored content, and explicit Vault saves survive an offline reload. The 25 MiB synthetic key-mode benchmark restored exact bytes in Edge. After replacing the base64 conversion path, one run measured 58 ms seal and 136 ms open. Memory high-water and password timings across devices remain open. Node/OpenSSL interoperability passes in both directions for key and password modes, with tamper, wrong-secret and malformed-header cases.
 
The browser suite also checked a real downloadable separate batch package, a second file's exact bytes, distinct generated unlock keys, Vault persistence, the Key Center clear action, the S-box lookup, and the tool search. Strict TypeScript checking covers the two AES modules and the AESX draft codec.
 
P1 test addendum: confirmed reordered and spaced protected headers with independent OpenSSL fixtures in both modes, including a 650,000-iteration fixture. Rewriting the header after sealing fails tag validation. Malformed encodings, duplicate literal and escaped field names, unsupported algorithms, unknown fields and unsafe iteration counts are rejected. The 22-test verify suite includes 100 random inverse AES comparisons with OpenSSL. Desktop Edge and Chrome offline browser runs exercised inverse lesson, mastery threshold, and downloadable public reference reports. Browser measurements are recorded in docs/releases/aesx-validation.md and its linked JSON reports.
 
Final validation pass for these changes: 23 automated tests, lint, typecheck, static build and manifest checks passed. Both desktop Chromium browsers passed the offline application suite, including separate and opt-in Academy progress persisted across reload and public fixture export. Browser test startup now requests a free loopback port to avoid collisions. Updated benchmarks after direct ciphertext decoding measured up to about 217 MiB in sampled heap/backing storage deltas. Release bounds remain provisional.

2026-11-23: `npm run verify` passed 23 tests; isolated Edge browser regression passed, including the revised lesson hint, stage dependency highlights, reduced-motion and public recipe storage. Physical-device and full assistive-technology testing remain outstanding.

2026-11-23: Edge browser regression passed all nine new practice tasks and an incorrect-answer retry. `npm run verify` passed lint, typecheck, build and 23 tests.

2026-11-23: `npm run verify` and the Edge browser regression passed after adding Academy progress counters. Browser checks verified nine task results, one hint and three attempts on the first task, opt-in persistence and no input message in the saved record.

2026-11-23: `npm run verify` passed 23 tests. The Edge browser suite verified selection of w4, RotWord 0D0E0F0C, SubWord D7AB76FE, Rcon 01000000, resulting word D6AA74FD and K1 selection.

2026-11-23: `npm run verify` and the local Edge suite passed. The browser suite covered Vault rename, filter and offline reload persistence.

2026-11-23: Edge browser acceptance passed opt-in protected key save/reload/unlock/delete and Vault clear. `npm run verify` passed 23 tests. The first wrong-password retry run failed due to an asynchronous event-target reference; fixed and retested.

2026-11-23: Protected key save/reload/wrong-password/unlock/delete and Vault clear passed isolated Edge offline tests. White theme preference and automated desktop/mobile-width axe checks passed after correcting initial contrast failures. Full screen-reader and physical-device testing remain outstanding.
