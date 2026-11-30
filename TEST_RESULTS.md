# Test results

## 2026-11-30 UI-preserving integration

- Integrated upstream commits `3e80817` and `b376bcf` over the current UI checkpoint `87b367a`. The Workshop keeps its compact layouts, sequential lessons, spatial AES/key animations, combined comparison/bit-flip workflow, Encrypt/Open tabs and separate Saved files/Keys routes.
- `npm run verify` passed syntax, lint, type checking, 44 unit tests and build integrity. `npm --prefix pilot test` passed all 12 gateway tests; both npm audits reported zero vulnerabilities.
- Edge passed the current Workshop suite, Encrypt/Open round trips, tamper and wrong-password rejection, inert text previews, cancellation during key derivation/authentication, cross-tab saved-file removal, separate-file recovery, responsive layouts and accessibility. The connected UI suite passed sign-in/registration validation and fixture-panel layout/accessibility checks.
- A build at `/simple-operations-aes/` passed navigation, legacy links, Saved files/Keys and offline reload. True 200% browser zoom passed in both themes.
- Native Synapse/PostgreSQL, federation and encrypted deployment restore were not rerun locally: this Windows environment lacks the required Linux services and installed Synapse. The existing GitHub workflows remain responsible for those live integration checks. Earlier readiness evidence below predates this merge.

## 2026-11-29 readiness follow-up

- `npm run verify` passed syntax, lint, type checking, 43 tests including AES known-answer and AESX/OpenSSL interoperability, and static build integrity. Edge passed the full browser regression and automated accessibility checks, production-style subpath navigation and offline reload, and the separate 200% zoom audit.
- `npm --prefix pilot test` passed 12 gateway tests on Windows and native Ubuntu. Regressions cover the chunked media byte limit, concurrent VAPID initialization, sanitized key corruption errors, and pending, failed and expired push delivery. Both npm audits and the installed Synapse environment's `pip-audit` found no known vulnerabilities.
- `bash scripts/deploy/test-gateway-restore.sh` passed cross-pool concurrency with the database default set to repeatable read, deletion racing a Vault write, media reservation cleanup, SQLite migration and restoration of both Vault revisions.
- `PILOT_TEST_ELEMENT=1 PILOT_TEST_PUSH_WORKER=1 bash scripts/deploy/test-postgres-stack.sh` passed on the native fixture with Synapse 1.166.0. It covered signup, messaging and reactions through Element Web, Workshop sync in both modes, cancellation of a pending sync request, account and media erasure, simulated browser push, and restoration of both PostgreSQL databases, the signing key, media and decryptable Vault ciphertext. An earlier run timed out during recovery setup. The complete rerun passed. A short loopback load sample completed 96 requests with three retries and no terminal failures.
- `bash scripts/deploy/test-federation.sh` passed two-home-server private-room federation with certificate verification. The Synapse version guard passed two tests. All deployment shell scripts passed `bash -n`, Caddy validated the proxy configuration and `systemd-analyze verify` accepted the units with the isolated Synapse executable path.
- Hosted baseline commit `3e80817` passed all four CI jobs. The Pages rerun succeeded after enabling GitHub Actions publishing and returned HTTP 200 for the homepage, Academy and service worker. [CI baseline](https://github.com/JawadKotaichh/simple-operations-aes/actions/runs/46306260472) · [Pages baseline](https://github.com/JawadKotaichh/simple-operations-aes/actions/runs/46306260511)

## 2026-11-29 native release checks

- `npm run verify` passed syntax, lint, TypeScript, 43 unit tests and 19-file static build integrity. Edge 158.0.4370.45 passed the P0/P1 suite with axe and the 320, 360, 375, 390, 430, 768, 1024, 1280 and 1920 px viewport checks. Edge also passed the separate 200% zoom run in both themes and a `/simple-operations-aes/` static deep-link and offline reload test.
- Edge with a 128 MiB V8 old-space cap restored exact Blob fixture bytes in four AESX cases. Key mode took 55 ms to seal and 53 ms to open one 25 MiB file, and 57 ms and 46 ms for five 5 MiB files. Password mode took 106 ms and 100 ms for 1 MiB, and 151 ms and 142 ms for 25 MiB. Sampled browser private-byte increases for those runs were approximately 151, 115, 8 and 83 MiB, respectively. The process samples were taken 87–91 ms apart at the widest intervals. These counters came from desktop Windows processes with 47.6 GiB of host memory.
- `npm --prefix pilot test` passed 10 gateway tests, including invitation validation, media reconciliation, Vault ownership and revision races, limited redemption, push against a test transport and OIDC gateway redirects. Both npm audits and `pip-audit` on the installed Synapse environment reported no known vulnerabilities.
- Native Ubuntu validation used Node 24.16.0, Synapse 1.166.0 and PostgreSQL 18.6. Two concurrent invitation registrations succeeded and an exhausted token was rejected. Explicit public mode accepted a new account and rejected a duplicate username. Chromium verified guided signup, device enrollment, password change, logout, direct/group encrypted messaging, attachments, offline delivery, device recovery and revocation, group removal, guest sharing and Cloud Vault retrieval. Encrypted messages and standard reactions traveled in both directions with Element Web 1.12.36.
- The isolated load sample completed 96 Vault and Secure Link requests with four workers across two synthetic accounts in 215 ms, or 446.5 requests per second. One transient busy response succeeded on retry. There were zero terminal failures. P95 was 15.6 ms for Vault writes, 12.4 ms for Vault reads and 26.3 ms for link creation. Gateway RSS rose from 95 to 110 MiB, used 229 ms of CPU time and finished with four idle database connections and no queued queries. This was a short loopback burst.
- The connected browser run passed linked and single-tab Workshop sync, appearance sync, conflict copies, Local Vault ciphertext transfer and authenticated account and media erasure.
- `bash scripts/deploy/test-gateway-restore.sh` passed PostgreSQL cross-pool concurrency, SQLite migration, age encryption, checksum validation and decryption of both restored revisions in a separate database. `bash scripts/deploy/test-postgres-stack.sh` restored both databases, the Synapse signing key, media and decryptable Vault ciphertext on a separate local stack.
- `bash scripts/deploy/test-federation.sh` passed private room invitation, join and state exchange between two native Synapse homeservers using certificate-verified TLS. Native Caddy accepted both proxy configurations. The service units passed `systemd-analyze verify` with the isolated Python executable path. Shell syntax and Synapse Python compilation passed.

2026-11-25 Windows v37 sign-off: `npm run verify` passed all 41 tests and build checks. The full Chrome 158.0.8127.37 and Edge 158.0.4370.33 suites verified the renamed homepage action, click and Enter navigation, Lab focus, and cache migration. Both browsers passed the 200% zoom audit. Edge also verified keyboard activation from the cached homepage while offline. Physical mobile testing is deferred.

2026-11-25 sign-off pass on Windows: v36 passed all 41 automated tests and both full browser suites. Both Chrome and Edge passed true 200% zoom across the tool destinations and 30 resize cycles. The new 320 px and 1024 px cases exposed homepage and header overflow, which was corrected before the final runs. The Windows accessibility tree exposed a labelled matrix toggle with its row, column, value, round and operation. Spoken output was excluded by request. Chrome's Protect and Receive screens rejected a file one byte over the limit and restored exact SHA-256 hashes and filenames for a 25 MiB single file and five-file password bundle. Chrome and Edge also recorded native Windows counters for four exact AESX round trips, with Edge launched at a 128 MiB V8 old-space setting. The physical mobile/lower-memory run and novice keyboard tasks are still pending. See `docs/testing/p1-signoff-worksheet.md`.

2026-11-25: `npm run verify` passed 41 automated tests, ESLint, type checking and static build integrity. Full P0 and P1 browser regressions passed in Chrome 158.0.8127.37 and Edge 158.0.4370.33 on Windows desktop. Coverage includes the responsive Lab layout, Academy module order and saved topic IDs, Single Run, keyboard-driven Avalanche, recipe-pair reports, all 40 published operation states and round keys, the independent 44-word schedule, injected late-round mismatch, authenticated MIME hints, both Vault removal races, cross-tab history and progress opt-out, offline v34-to-v35 migration, and an assertion that the primary journeys issue only same-origin GET requests. Edge's synthetic AESX benchmark restored exact bytes for all four cases, including a 25 MiB file and a five-entry 25 MiB bundle. Physical-device, native memory and manual participant evidence remains pending.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck and build. Full Edge 158.0.4370.33 and Chrome 158.0.8127.37 browser suites passed the expanded mobile More menu automated WCAG-tag scan and v28-to-v29 migration. An initial duplicate test variable prevented all checks from starting; after fixing it, the next browser runs exposed a missing axe injection after reload. Both setup issues were corrected before the successful runs. Physical-device and manual screen-reader testing remain pending.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck and build integrity. Full Edge 158.0.4370.33 and Chrome 158.0.8127.37 suites passed 360 px mobile navigation, More menu Enter/Escape/focus, Vault deep-link indication, existing automated accessibility/responsive checks and v27-to-v28 cache migration. No physical mobile or manual assistive-technology test was performed.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck, build and integrity verification. Full Edge 158.0.4370.33 and Chrome 158.0.8127.37 suites passed start-choice dismissal, persistence, reopening/focus, existing automated accessibility and viewport checks, and v25-to-v26 migration. Manual accessibility and physical-device testing were not performed.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck, build and integrity checks. Full Edge 158.0.4370.33 and Chrome 158.0.8127.37 suites passed delayed Web Crypto verification after an input edit and v24-to-v25 cache migration. Initial runs timed out in the subsequent stale-export check because its setup had not recomputed the trace after the new input edit; both reruns passed after correcting that test setup. Manual/device evidence remains pending.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck, build and integrity checks. Full Edge 158.0.4370.33 and Chrome 158.0.8127.37 browser runs (`$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser`, and `chrome`) passed Receive's oversized-secret rejection before full-file read, protected-key deletion during paused decryption, and v23-to-v24 migration. Physical-device and manual human validation remain pending.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck and build. Full `$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser` and equivalent Chrome command passed the two-tab protected-key removal-before-unlock case and v22-to-v23 migration on Edge 158.0.4370.33 and Chrome 158.0.8127.37. A subsequent Edge run passed removal while decrypt was paused and confirmed no key was exposed. Chrome did not run that additional paused-decrypt case. The final storage check is not a revocation guarantee, and human/device checks remain pending.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck and build verification. Full Edge 158.0.4370.33 and Chrome 158.0.8127.37 browser suites (`$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser`, and `chrome`) passed the FIPS round-1 operation fixtures, an intentionally altered SubBytes fixture with the expected first mismatch, and offline shell v21-to-v22 migration. These checks do not replace physical-device or human accessibility acceptance.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck, build and integrity verification. Full `$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser` and equivalent Chrome command passed on Edge 158.0.4370.33 and Chrome 158.0.8127.37. The suites covered the combined mathematics lesson's binary/field controls and generated XOR answer, initial AddRoundKey example, execution A to Lab and return, ciphertext-only report with custom inputs omitted, and v20-to-v21 migration. Manual accessibility and physical-device evidence remains pending.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck, build and integrity verification. Both `$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser` and the equivalent Chrome command passed on Edge 158.0.4370.33 and Chrome 158.0.8127.37. They checked stale comparison protection when an input changes without an input event and v18-to-v19 offline migration. Physical-device and manual human checks remain pending.

2026-11-24: `npm run verify` passed 39 tests, lint, typecheck, build and integrity verification. Full `$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser` and equivalent `chrome` runs passed on Edge 158.0.4370.33 and Chrome 158.0.8127.37. Coverage includes Review-to-practice focus, direct authentication remediation, final-round challenge question on randomized retries, current-cache-only offline fallback with an unrelated cached response, and v17-to-v18 migration. Manual assistive-technology and physical-device testing remains pending.

2026-11-24: `npm run verify` passed 38 tests, lint, typecheck, build and integrity verification. `$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser` passed on Edge 158.0.4370.33 and the equivalent `chrome` command passed on Chrome 158.0.8127.37 for all-round/byte Lab explanation checks, history post-commit refresh failure and v14-to-v15 migration. Following the Academy text additions, `npm run verify` and the full Edge suite passed again, including all nine misconception displays and v15-to-v16 migration; Chrome was not rerun on v16. An intermediate Edge run failed its cache assertion because shell source changed while that run was active; the subsequent clean run passed. Physical-device and manual human evidence remains pending.

2026-11-24: `npm run verify` passed 38 tests plus lint, typecheck, build and build integrity. `$env:HEXFIELD_BROWSER_CHANNEL='msedge'; npm run test:browser` passed with Edge 158.0.4370.33, including an older IndexedDB connection blocking an upgrade, recovery after it closes, and v13-to-v14 offline migration. The first sandboxed Edge launch failed; the successful run used the approved outside-sandbox execution. Chrome and physical-device/human testing were not run for this change.

2026-11-24: `npm run verify` passed 38 tests, lint, typecheck and build. Full Edge and Chrome suites passed synchronous failure after a queued Vault delete with rollback, a committed save followed by injected refresh failure and reload, duplicate save-click suppression, separate-connection saves during Vault and protected-key bulk removal, and a real two-tab delete-versus-rename case without resurrection. Both suites passed offline v12-to-v13 migration. Broader concurrent operations, actual storage interruption and physical-device testing remain open.

2026-11-24: Full Edge browser regression checked the protected-key deletion warnings and existing cancellation/deletion flows. `npm run verify` passed 38 tests, lint, typecheck and build.

2026-11-24: `npm run verify` passed 38 tests, lint, typecheck and build verification. Full Edge and Chrome suites passed protected-key missing-key, missing-label, empty and oversized save-password, empty unlock-password, focus, invalid-state clearing, wrong-password and successful recovery checks. Both suites passed v11-to-v12 offline cache migration. Automated checks do not replace human assistive-technology or physical-device testing.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Full Edge and Chrome browser suites passed all four inverse-operation pairs, error feedback, revealed-solution behavior and an automated accessibility scan. Manual assistive-technology/usability testing remains outstanding.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Full local Edge and Chrome suites passed unlock-method secret clearing and existing workflows. Initial runs exposed a blur-triggered layout shift that could prevent a submit click; moving guidance updates to category changes during input fixed it, and both reruns passed.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Full local Edge and Chrome browser suites verified a generated four-cell SubBytes exercise against independently tested S-box values, error feedback, revealed-solution credit, mobile-width overflow and an axe scan. Manual assistive-technology/usability testing remains outstanding.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Full Edge and Chrome suites checked generated AES-field multiplication against independent arithmetic and row rotations against an independently arranged matrix, including incorrect answers and solution-reveal credit. A subsequent Edge run scanned both exercises with axe and checked 57 × 02 = AE and 80 × 02 = 1B explanations. Automated tests do not replace manual assistive-technology/usability testing.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Full local Edge and Chrome browser suites verified keyboard-operated state building, error feedback, all 16 reference-byte positions, practice credit, reset, mobile-width overflow and an axe scan. Manual screen-reader and novice usability checks remain outstanding.

2026-11-24: The full Edge browser suite passed bit-by-bit AddRoundKey checks for rounds 1, 9 and 10, including final-round ShiftRows input. Latest `npm run verify` passed 28 tests, lint, typecheck and build verification before this browser-test-only addition.

2026-11-24: Full local Edge and Chrome browser suites verified that empty passwords and passwords over 1,024 characters are rejected without reading selected files. Latest `npm run verify` passed 28 tests, lint, typecheck and build verification before this browser-test-only addition.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. The full Edge browser suite passed Vault filtered-count and no-match messages, together with existing workflows. Manual screen-reader/usability evidence remains outstanding.

2026-11-24: Full local Edge and Chrome browser suites passed 360, 768, 1280 and 1920 px responsive viewport checks for horizontal overflow and 16-cell matrix layout. These viewport simulations are not physical-device or memory measurements. Latest `npm run verify` passed 28 tests, lint, typecheck and build verification before this test-only addition.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. The full Edge browser suite passed eleven-row comparison table value checks and an axe scan of the expanded table, alongside existing workflows. Automated checks do not replace manual screen-reader evaluation.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. The full Edge browser suite passed keyboard byte selection and verified that the selected-byte text includes the current round and operation. Manual screen-reader evaluation remains outstanding.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Full local Edge and Chrome browser suites passed the AddRoundKey bit table against the known 33 XOR 03 = 30 example, alongside mobile accessibility and existing workflows. These automated checks do not replace manual assistive-technology testing.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. The full Edge browser suite checked the actual key for each of the eleven selected rounds, including a round/key-gallery mismatch case, and passed the existing workflows.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. The full Edge browser suite passed secret-field guidance/status associations, invalid input focus and existing local workflows. Automated checks do not replace manual screen-reader testing.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Full local Edge and Chrome browser suites passed early rejection of invalid manual keys without reading selected files, accessible focus and error state, and existing workflows. An earlier interrupted Edge run timed out on repeated smooth-scroll navigation; after setting reduced-motion for that repeated navigation section, both complete browser runs passed.

2026-11-24: `npm run verify` passed 26 tests, lint, typecheck and build verification. The full local Edge browser suite passed short-password guidance, long-password caveat, secret exclusion and accessible input association, alongside existing workflows.

2026-11-24: `npm run verify` passed 26 tests, lint, typecheck and build verification, including bounded header inspection of key/password packages and malformed/duplicate headers. Full local Edge and Chrome browser suites passed public-header preview, stale asynchronous selection protection, malformed input, Vault selection/removal and existing authenticated Receive behavior. Public header details are explicitly unverified until authentication.

2026-11-24: `npm run verify` passed all 25 tests, lint, typecheck and build verification. The full local Edge browser suite passed an IndexedDB protected-key save regression that changes the password while the write is queued, verifies the newer input survives, and removes the saved test record.

2026-11-24: `npm run verify` passed all 25 tests, lint, typecheck and build verification. The full local Edge browser suite passed cancellation and confirmation of clearing multiple saved public recipes, alongside the existing workflows.

2026-11-24: `npm run verify` passed all 25 tests, lint, typecheck and build verification. Full local Edge and Chrome browser suites passed individually requested challenge hints, input description associations, practice hints, challenge scoring and existing workflows. These automated checks do not replace manual screen-reader or novice usability testing.

2026-11-24: `npm run verify` passed 25 tests, lint, typecheck and build verification. The full Edge browser suite passed the topic-specific practice hint and accessible description check. The preceding full Edge and Chrome suites passed every operation-to-lesson mapping and restoration of changed key and Lab mode selections. Manual assistive-technology testing remains outstanding.

2026-11-24: `npm run verify` passed 25 tests, lint, typecheck and build verification. The full Edge browser suite passed the new key-expansion-to-Academy link and restoration of the selected expanded word and key. The immediately preceding Edge and Chrome suites passed the round-operation contextual navigation and challenge changes.

2026-11-24: `npm run verify` passed 25 tests plus lint, typecheck and build verification. Full Edge and Chrome local browser suites passed Lab-to-Academy navigation, restoration of the same trace, safe behavior after recomputing the trace, and deterministic coverage of both round-order and authentication question variants. Physical-device and manual accessibility/usability evidence remains outstanding.

2026-11-24: Full local Edge and Chrome browser suites passed deterministic tests for both matching and mismatching generated ciphertext comparisons, including scoring feedback. Only the test controls the random branch selection; application randomness remains unchanged.

2026-11-24: `npm run verify` passed 25 tests, lint, typecheck and build verification. Full Edge and Chrome local browser suites passed after adding variable trace-diagnosis and ciphertext-comparison questions to fresh challenges; their displayed answers were calculated in the browser test. Manual accessibility, usability and physical-device evidence is not yet available.

2026-11-24: `npm run verify` passed 25 tests, lint, typecheck and build verification. Local Edge and Chrome browser suites passed fresh challenge generation/scoring, keyboard focus, Unicode package recovery, privacy help and existing offline workflows. A later Edge run passed the progress-clear review/challenge reset. The UTF-8 boundary test includes exact-limit, over-limit, multibyte and unpaired-surrogate cases. Physical-device, screen-reader and user-study evidence remains outstanding.

2026-11-24: `npm run verify` passed 24 tests and build/lint/type checks. Full local Edge and Chrome browser suites passed Academy solution-credit checks, manual Lab playback interruption, cancellation of Encrypt and Receive, cancellation during the second item of a password-protected batch, and subsequent successful operations. The first Edge batch-cancellation test timed out observing a transient status; the revised test subscribes before submission and passed in both browsers. Physical-device and manual accessibility evidence is still outstanding.

2026-11-24: `npm run verify` passed 24 tests, lint, typecheck and build verification. `HEXFIELD_BROWSER_CHANNEL=msedge npm run test:browser` passed locally, including guarded full comparison export cancellation/acceptance, custom-input redaction, public recipe metadata, stale controls, replay and independently calculated OpenSSL final-round distance. Physical-device, screen-reader and usability evidence remains outstanding.

2026-11-23: Latest recorded `npm run verify` passed lint, typecheck, build and 23 automated tests. Latest recorded Edge browser suite passed P0/P1 interactions including independent AES checks, offline use, Vault renaming and key schedule word selection. See TESTING.md for specific commands and evidence. Desktop AESX timing and sampled heap results are in docs/releases/aesx-validation.md. Physical-device and full accessibility validation remain pending.

2026-11-23: `npm run verify` passed 23 tests after AESX duplicate-name rejection. Tests cover duplicate names in the writer, NFC-equivalent names, and an independently encrypted authenticated manifest containing case-equivalent duplicate names.

2026-11-23: `npm run verify` passed 23 tests. The first Edge run timed out after an incorrect password because the asynchronous handler referenced event.currentTarget after an await; fixed by retaining the button reference. The rerun passed, including wrong-secret retry, encrypted key storage without plaintext key/password, offline reload, recovery and deletion, and Vault clearing.

2026-11-23: Protected key local browser test passed save, storage inspection, reload, wrong-password retry, recovery and deletion, plus Vault clear. Its first attempt failed on an async event-target reference, fixed and rerun. White theme first failed axe contrast on seven controls; after targeted CSS correction, Edge desktop and 390px browser accessibility scans passed, including preference persistence. `npm run verify` passed 23 tests before the final CSS-only correction. No physical phone or manual screen-reader was tested.

2026-11-23: `npm run verify` passed 23 tests. Edge offline browser suite passed generated XOR practice by independently XORing displayed operands. Existing P0/P1 browser regression passed. Physical-device and manual assistive-technology tests remain outstanding.

2026-11-23: `npm run verify` passed 24 tests, including 256 cases per generated Academy exercise against independent mathematical calculations. `npm run typecheck` and `npm run lint` passed. Edge offline browser regression passed all generated exercise interactions. Two test-only failures were corrected: returning to lesson 0 before its hint assertion and comparing the practiced lesson set independent of insertion order.

2026-11-23: `npm run verify` passed 24 tests, including independent AES key schedule and field arithmetic validation for 256 generated exercise inputs. The Edge offline browser suite passed interaction checks for generated exercises in all nine topics.

2026-11-23: `npm run verify` passed 24 tests. Edge offline browser regression verified local history is off by default, records only after opt-in, persists across reload, excludes test content and key, and clears on confirmation. IndexedDB v3 upgrade from an existing v2 profile has not yet been explicitly tested.

2026-11-23: `npm run test:browser` passed in Edge with a new populated IndexedDB v2-to-v3 upgrade regression. Existing package and protected-key records remained accessible and the v3 history store was created.

2026-11-23: `npm run verify` passed 24 tests and the Edge offline suite passed worked-solution behavior, including that revealing a solution does not mark a practice task solved.

2026-11-23: Edge offline browser regression passed an additional axe WCAG A/AA scan after interactive P1 controls were populated. The scan supplements earlier desktop/mobile checks and does not replace manual assistive-technology testing.

2026-11-23: `npm run verify` passed 24 tests. The first Edge browser run found a leading-space mismatch in remediation link text; corrected the UI text and the offline regression passed on rerun. Manual assistive-technology validation remains open.

2026-11-23: `npm run verify` passed 24 tests, lint, typecheck, build and manifest checks. Edge offline regression passed expanded lesson and remediation focus checks plus selected-word/key synchronization. Two initial browser failures—anchor focus loss and missing selected-word label—were fixed before the successful rerun.

2026-11-23: `npm run verify` passed 24 tests and the Edge offline browser suite passed protected-key bulk removal and cancellation. The suite also continued passing P0, Academy, Playground and local AESX checks.

2026-11-23: `npm run verify` passed 24 tests. Edge offline browser regression passed protected-key bulk deletion and cancellation, Vault-to-Receive authentication, and clearing the Receive preview when the selected package is removed.

2026-11-23: `npm run verify` passed 24 tests. The Edge offline browser suite passed combined-package selection/removal and independent recovery of the remaining file, then rechecked the file-picker reset behavior.

2026-11-23: `npm run verify` passed 24 tests. Edge offline browser regression passed stale comparison guards, invalid input preservation and re-enabling export after a valid run.

2026-11-24: `npm run verify` passed 24 tests. Edge offline browser regression passed Vault label sorting and date search, and reran after changing date matching to local calendar time.

2026-11-24: `npm run verify` passed 24 tests and build checks. The Edge offline browser suite verified downloaded custom comparison JSON does not contain the entered key or message and contains 11 computed round distances.
2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification after the state-builder feedback change. Browser regression was not run: Playwright's bundled browser was unavailable and Edge exited during sandboxed launch. New state-builder assertions and existing round-order browser checks remain pending.

2026-11-24: `npm run verify` passed all 28 tests and build, lint and typecheck. Edge browser regression passed round-order and state-builder feedback and the history count, empty state, reload, cancelled clear and confirmed clear. These automated checks do not replace physical-device or manual assistive-technology testing.

2026-11-24: Edge browser suite passed inverse-operation error clearing for all four pairs and the existing local workflows. `npm run verify` passed 28 tests, lint, typecheck and build verification.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Edge and Chrome browser suites passed redacted-report reproducibility guidance, public/custom/stale cases, and bit-flip invalid-field feedback; Chrome additionally checked the full-export description association.

2026-11-24: Edge browser regression verified both comparison matrix names include their selected round and operation. `npm run verify` passed 28 tests, lint, typecheck and build verification.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Edge browser suite passed reference run failure/retry, Web Crypto unavailable fallback, and both fixture-to-Lab navigation and ciphertext checks.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification after the reference summary. Edge browser suite passed match and unavailable summaries; Chrome also passed a deliberately mismatched Web Crypto result, plus the existing failure/retry and fixture navigation checks.

2026-11-24: `npm run verify` passed 28 tests, lint, typecheck and build verification. Edge and Chrome browser suites passed Vault rename validation, focus, deleted-record race and selected Receive label synchronization. Chrome ran before the final input-disable-while-saving adjustment; Edge passed after it.

2026-11-24: Physical-device performance/memory and human usability/screen-reader evaluations remain pending external validation; desktop browser emulation and automated checks must not be represented as those results.

2026-11-24: `npm run verify` passed 28 tests plus lint, typecheck and build. Edge browser suite passed Protect/Receive file drop, authenticated opt-in text preview and generated Academy trace diagnosis (positions 0, 7, 15, incorrect/correct answers, revealed-solution credit and axe scan). Chrome browser suite passed file drop and preview including a delayed stale-preview case before the new Academy exercise. A separate desktop Chrome benchmark restored all synthetic cases exactly; see `docs/releases/aesx-validation.md` for results and measurement limits. No physical-device or human test is claimed.

2026-11-24: Expanded axe runs to include WCAG 2.2 AA tags. Initial Chrome scan failed `target-size` for `#inverse-answer`; after increasing its target size, Chrome and Edge browser suites passed their automated scans. `npm run verify` passed 30 tests including cache-write failure, offline fallback/eviction and current-cache preservation. Browser suites also passed generated trace diagnosis and separate-batch failure followed by retry. These scans and simulated cache faults do not replace human testing or every WCAG check.

2026-11-24: `npm run verify` passed 30 tests, lint, typecheck and build. Chrome browser suite passed public trace export for the FIPS and zero fixtures, custom/stale export disabling, comparison return state/focus, WCAG 2.2 automated checks, unsafe-markup text preview and existing workflows.

2026-11-24: `npm run verify` passed 32 tests, including repeated AESX key-mode wrap/nonce and password-mode salt/nonce checks with successful restoration; lint, typecheck and build verification passed. Finite sample checks do not prove randomness.

2026-11-24: `npm run verify` passed 33 tests, lint, typecheck and build verification. New AESX tests cover authenticated manifest count/length/UTF-8 boundaries using independently sealed payloads. Edge browser regression passed cache-eviction status, restoration, simulated service-worker registration failure and real offline workflows; Chrome passed the cache-eviction status workflow before the registration-failure test was added.

2026-11-24: `npm run verify` passed 33 tests, lint, typecheck and build. Chrome and Edge browser suites passed custom trace export confirmation/cancellation and content checks; Edge additionally verified a programmatically changed stale input cannot be exported.

2026-11-24: `npm run verify` passed 33 tests, lint, typecheck and build. Edge browser suite checked 02 and 03 field-practice results against independently computed values, hints, revealed-solution credit and automated accessibility checks.

2026-11-24: `npm run verify` passed 33 tests, lint, typecheck and build. Chrome and Edge browser suites passed manual Key Center import validation/clearing; Edge additionally checked localStorage exclusion, use in Protect and clearing. No guarantee of secure erasure from JavaScript memory is claimed.

2026-11-24: `npm run verify` passed 33 tests, lint, typecheck and build. Edge browser suite verified Key Center clipboard cancellation and success; Chrome additionally checked simulated clipboard failure. Clipboard state and browser memory erasure are not guaranteed by these tests.

2026-11-24: Chrome browser suite passed an actual service-worker v9-to-v10 cache activation/cleanup test with an unrelated cache preserved, alongside IndexedDB migration and existing workflows. The latest `npm run verify` passed 33 tests before this browser-test-only change.

2026-11-24: `npm run verify` passed 34 tests, lint, typecheck and build. Chrome browser regression verified a deliberately altered round-1 reference reports its first mismatch and fails the fixture; Edge passed the normal reference workflow. The deliberately altered fixture existed only in an isolated test context.

2026-11-24: Edge browser regression passed isolated deliberately altered round-1 and K10 reference fixtures, each reporting the correct first byte and failing the fixture. `npm run verify` passed 34 tests, lint, typecheck and build after the avalanche explanation update.

2026-11-24: Chrome browser suite passed Academy blank-answer feedback association and invalid-state reset alongside existing workflows and axe checks. `npm run verify` passed 34 tests, lint, typecheck and build verification.

2026-11-24: `npm run verify` passed 34 tests, lint, typecheck and build after separate-batch per-file retry. Chrome and Edge browser suites verified a failed second file can be retried without re-reading the first and no incomplete batch is exposed. Edge additionally verified cancellation during retry and rejection after a programmatic input change. No secure-erasure guarantee or physical-device memory claim is made.

2026-11-24: Chrome browser regression additionally exercised separate-batch retry with a manual key and independently opened both resulting packages, confirming their filenames and exact bytes. The same suite covered generated-key retry, cancellation and changed-input safeguards.

2026-11-24: `npm run verify` passed 35 tests, lint, typecheck and build. New AESX tests reject unsafe filenames both during construction and when independently sealed in an authenticated manifest.

2026-11-24: Edge browser regression passed a three-file separate-batch case in which file 2 failed once, file 3 stayed waiting, retry resumed at file 2 without rereading file 1, and file 3 restored with its exact name and bytes. The latest `npm run verify` passed 35 tests before this browser-test-only addition.

2026-11-24: `npm run verify` passed 35 tests, lint, typecheck and build. Edge browser suite verified generated-package key copy cancellation, success and delayed completion after package selection changes. Clipboard persistence and secure erasure are not guaranteed.

2026-11-24: `npm run verify` passed 36 tests, lint, typecheck and build; the new test rejects oversized single/aggregate content and oversized serialized envelopes.

2026-11-24: `npm run verify` passed 36 tests, lint, typecheck and build after the Reduce motion setting. The new browser assertions were not run: automatic approval review failed because the workspace spend cap was reached, so the Edge action was not executed. No browser or manual accessibility pass is claimed for this change.

2026-11-24: `npm run verify` passed 36 tests, lint, typecheck and build after adding independently authenticated truncated-payload and malformed-manifest cases. The browser regression for the new motion setting remains unrun because automatic approval review could not complete at the workspace spend cap.

2026-11-24: `npm run verify` passed 37 tests, lint, typecheck and build, including independent checks of all 256 binary-to-hex exercises. Edge browser regression passed the binary exercise, reduced-motion setting and existing workflows. An earlier run exposed a stale-status wait in the Vault test (corrected), and a later run detected 360 px overflow; the next run passed without a layout change, so the intermittent overflow is not considered resolved.

2026-11-24: `npm run verify` passed 37 tests, lint, typecheck and build. Edge and Chrome browser suites passed binary practice and motion-setting checks; Edge also passed scoped Lab validation focus. One mobile overflow identified the header Help link and navigation wrapping was added. A subsequent Chrome run reported 360 px overflow without identifying a protruding element, then passed on rerun; responsive stability remains open rather than being declared fixed.

2026-11-24: `npm run verify` passed 37 tests, lint, typecheck and build. Edge and Chrome browser suites passed the full reference-trace forward/backward Lab stepping checks, boundaries and focus; Edge additionally passed the immediate playback-speed rescheduling test. A focused Chrome test performed 30 desktop-to-360 px resizes; transient 362 px scrollWidth readings with no identified protruding element cleared after a rendered frame. The main responsive regression now samples after that frame. Physical-device results remain pending.

2026-11-24: Chrome browser regression additionally traversed every stage forward and backward for a non-reference input and passed the immediate playback-speed rescheduling check. `npm run verify` most recently passed 37 tests before this browser-test-only addition.

2026-11-24: Edge browser regression checked all 16 byte inspectors across round-1 SubBytes, ShiftRows, MixColumns and AddRoundKey for a custom plaintext, including independently computed field products. The first run revealed a test-state leak (byte 15 remained selected) causing a later XOR assertion to fail; resetting byte 0 fixed the test and the full rerun passed. `npm run verify` passed 37 tests before the browser-test-only correction.

2026-11-24: Edge full browser regression passed an audit of all 44 key-word descriptions and selected round-key displays for a custom-input trace. `npm run verify` passed 37 tests, lint, typecheck and build. This complements, rather than replaces, the independent key-schedule oracle tests.

2026-11-24: Chrome browser suite passed full forward/reverse Lab stepping, 16 first-round byte explanations and 44 word/key linkage checks using a non-reference plaintext and key. `npm run verify` most recently passed 37 tests before this browser-test-only update.

2026-11-24: `npm run verify` passed 37 tests, lint, typecheck and build. Full Edge and Chrome suites passed grouped key-word selection, keyboard focus, 360 px layout and automated axe scans. The initial Chrome grouped scan failed because the axe script had not been reloaded after page navigation; fixed the test and reran. Focused resize diagnostics identified unwrapped mastery-challenge ciphertext; after the CSS fix, 30 immediate 1440-to-360 px resizes passed in each browser. These are not physical-device or manual accessibility results.

2026-11-24: `npm run verify` passed 37 tests, lint, typecheck and build. Chrome browser suite verified that clearing Academy progress resets the binary and trace-diagnosis answers/results and permits independent credit on a new example.

2026-11-24: `npm run verify` passed 37 tests, lint, typecheck and build. Edge browser regression passed personalized remediation navigation, populated axe scan, opt-in persistence, invalid saved-index handling and progress clearing; Chrome passed the main remediation workflow. The first Edge run identified `aria-prohibited-attr` on the suggestions container; adding `role=group` corrected it and the rerun passed.

2026-11-24: Chrome full browser suite passed Academy next-module and final-module-to-challenge navigation and focus checks. `npm run verify` passed 37 tests, lint, typecheck and build.

2026-11-24: Edge full browser suite passed public-reference message, engine and single-run timing display checks. `npm run verify` passed 37 tests, lint, typecheck and build.

2026-11-24: Chrome full browser suite verified empty Receive secret feedback, focus and no full file read before rejection, plus the existing package workflows. `npm run verify` passed 37 tests, lint, typecheck and build.

2026-11-24: `npm run verify` passed 37 tests, lint, typecheck and build. Edge full browser suite passed v10-to-v11 offline shell migration, offline workflows and Receive invalid-state clearing when a Vault package is selected.

2026-11-24: Chrome full browser suite also passed v10-to-v11 offline shell migration, offline workflows and clearing the stale Receive invalid state on Vault selection.

2026-11-24: Edge full browser regression passed key-word copy stale-input refusal and delayed clipboard completion after changing selection; `npm run verify` passed 37 tests, lint, typecheck and build.

2026-11-24: `npm run verify` passed 38 tests, lint, typecheck and build, including all 11 AES-128 round keys from NIST FIPS 197 Appendix A.1. Chrome browser regression verified the 44-word schedule result, key-redacted report and a deliberately altered w4 reference reporting failure. The altered fixture existed only in an isolated test context.

