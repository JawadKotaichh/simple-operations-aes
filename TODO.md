# HEXFIELD implementation checklist

See [release acceptance](docs/RELEASE_ACCEPTANCE.md) for the current engineering and external validation scope. Historical checkpoints follow below.

- [ ] Record Android, iOS, assistive technology, constrained physical-device and novice usability evidence.
- [ ] Validate external WebAuthn and push providers, second-homeserver federation, public DNS and certificates, and a production restoration drill.
- [ ] Complete independent security review and measure representative production capacity.

## P0 — academic foundation
- [x] AES-128 lookup tables, 11 round states, 44 words, matrix orientation and independent tests.
- [x] Guest Showcase, keyboard and offline browser checks, release screenshots. See docs/releases/p0-readiness.md.

## P1 — local preview and release acceptance
- [x] Implement responsive navigation, Obsidian and White appearance, goal choices, command search and Help.
- [x] Implement Lab playback, computed transformations, expanded key exploration and inverse teaching.
- [x] Implement nine Academy modules, independently validated exercises, scoring, practice, mastery and opt-in progress.
- [x] Implement Playground Single Run, Compare and Avalanche with synchronized states and privacy-aware reports.
- [x] Verify the public trace and key schedules against published reference data and show the first mismatch.
- [x] Implement local authenticated encryption, Receive, single and batch workflows, Key Center and protected key storage.
- [x] Validate the AESX preview with independent interoperability, boundary, malformed and tamper tests.
- [x] Implement Vault, opt-in data controls, offline behavior and data deletion.
- [x] Review the local AESX implementation and measure Windows browser process memory at normal and constrained V8 settings.
- [x] Sign off the Windows local preview after the evaluator walkthrough, homepage Lab label fix, and desktop retest.
- [ ] Record physical mobile and representative lower-memory AESX results before the format and limits are frozen.
- [ ] Collect novice usability and keyboard feedback and resolve resulting findings. Spoken output is outside the requested acceptance run.
- [ ] Close the AESX security and compatibility review and sign off full P1 release acceptance.

## P2 — approved local pilot (after P1 engineering and security prerequisites)
- The synthetic-data implementation and verified journeys are documented in [P2 pilot evidence](docs/releases/p2-pilot.md). P1 AESX compatibility and independent P2 acceptance remain open.
- [x] Set up local federation-disabled Matrix homeserver, maintained SDK with Rust/WASM crypto and Element Web interoperability.
- [x] Implement and test pilot password sign-in, devices, verification and recovery with user-held secrets or trusted devices.
- [x] Implement and test encrypted direct/group chat, attachments, identity changes and membership/key-epoch transitions.
- [x] Implement protected sharing, revocation/expiry, automatic encrypted workshop sync, conflict handling and generic notifications.
- [x] Verify unapproved-device isolation, authorization, offline delivery, attachment integrity and device recovery in the local pilot.
- [x] Add native startup and SQLite backup/restore commands, Protect sharing, browser draft and hide preferences, room lifetime controls and notification categories.
- [ ] Complete the independent security review and production acceptance, including external identity and push services, load testing, deployment sessions, object storage and monitoring.

Public deployment, purchases and production security claims remain separately gated by the user.

The [P1 preview evidence](docs/releases/p1-preview.md) and [requirement audit](docs/releases/p1-requirement-audit.md) describe earlier acceptance runs.

## Earlier milestones

Next: continue P1 Protect/Receive failure paths, Vault concurrency, deep-link and release/security reconciliation. Expanded mobile More menu passed automated accessibility scans in Edge and Chrome desktop emulation; shell v29 migration passed. P1 engineering and external validation remain incomplete.

Next: complete remaining navigation/deep-link, Protect/Receive failure paths, Vault concurrency and release/security reconciliation. Mobile bottom navigation and More menu now work with deep-link indication and keyboard dismissal; Edge/Chrome desktop emulation passed with offline shell v28. P1 engineering and external validation remain incomplete.

Next: continue P1 route/deep-link and mobile navigation, Protect/Receive failure paths, Vault concurrency and release-contract/security reconciliation. Start choices can be dismissed and reopened from Help, with Edge/Chrome regression and v26 migration passing. P1 engineering is not complete; physical-device and human acceptance remain pending.

Next: continue P1 Protect/Receive failure and security review, Vault concurrency, and release-contract reconciliation. Delayed Lab verification no longer replaces stale-input feedback after an edit; Edge and Chrome passed the race test and v25 migration. P1 engineering is not complete; physical-device and human testing remain pending.

Next: continue Protect/Receive authentication and interrupted operation review, Vault cross-tab cases, and P1 release/security reconciliation. Receive now rejects oversized secrets before full-file reads; both browsers passed this, deletion during protected-key decryption and v24 migration. P1 engineering remains partial; external device and human testing remain pending.

Next: continue Protect/Receive interruption and authentication error-path review, cross-tab storage cases and the outstanding P1 release/security audit. Protected-key removal before unlock passed Edge and Chrome; removal during paused decryption passed Edge. Offline shell is v23. P1 remains incomplete and physical-device/human validation is pending.

Next: continue P1 Protect/Receive boundary and interruption review, direct protected-key concurrency, remaining Playground workflows and release/security audit. The verification center now checks three published FIPS round-1 operations with a tested injected mismatch; Edge and Chrome passed v22 regression. P1 engineering remains partial, with physical-device and human acceptance pending.

Next: continue P1 Playground comparison/avalanche and verification acceptance, protected-key concurrency and remaining release/security audit. Mathematics practice now shares the existing state-matrix lesson and preserves its progress index; the P1 curriculum is still grouped differently from the requested sequence. Playground execution A opens in the Lab, which can export a ciphertext-only report; audit remaining report and workflow contracts. Edge and Chrome passed v21 browser regression. P1 is not complete.

Next: reconcile the existing Academy's state-matrix/math topic grouping with the approved nine-topic curriculum without misattributing or discarding existing opt-in progress; then continue Playground journeys, verification reporting and the P1 security/workflow audit. `docs/releases/academy-coverage.md` identifies remaining curriculum gaps. The v18 offline fallback and targeted Academy changes passed full Edge and Chrome regressions; P1 is not complete.

Next: continue the remaining direct multi-tab protected-key/interruption cases in `src/protect-preview.js` and `scripts/p0-browser.mjs`, and reconcile the Academy topic grouping and outstanding curriculum/interaction gaps in `docs/releases/academy-coverage.md`. All-round byte explanations and history post-commit failure are now covered in Edge and Chrome; the v16 Academy updates passed Edge. P1 and P2 remain incomplete.

Storage work: aborted queued writes on synchronous failure, bounded bulk removal to confirmed known IDs, suppressed duplicate pending Vault saves and distinguished committed mutations from refresh failures. Continue direct multi-tab save/rename/delete/clear, protected-key and storage-interruption/failure audits; these tracks are not complete. That batch used offline shell v13.

Key Center deletion confirmations explain the risk of losing access to encrypted packages; Edge verified both prompts and deletion paths. Continue storage-failure and cross-tab concurrency audits.

Latest: protected-key save/unlock validation now focuses and associates errors with the relevant field and rejects oversized passwords before cryptography. Edge and Chrome passed the full browser suite and v11-to-v12 offline migration; `npm run verify` passed 38 tests. Continue storage failure, deletion and cross-tab concurrency audits.

2026-11-24 decision: Track P1 engineering/security prerequisites separately from external physical-device and human acceptance. Continue independent development while external validation is pending; begin the approved isolated local Matrix pilot after the engineering and security prerequisites are satisfied. Keep pilot limits configurable as recorded in DECISIONS.md. Public deployment and production claims remain gated.

Current working audit: `docs/releases/p1-requirement-audit.md`. External protocols: `docs/testing/physical-device-checklist.md` and `docs/testing/novice-usability-protocol.md`. Next: continue reconciling each master-plan contract, deepen Academy coverage, and complete outstanding responsive, offline, privacy and security acceptance. The intermittent 360 px overflow was traced to unwrapped challenge ciphertext; 30 immediate resizes passed in each desktop browser after the fix. External protocols are prepared, not executed.

Latest: separate-batch per-file progress/retry, goal links, cache write/eviction handling, a real-browser cache-upgrade check, WCAG 2.2 automated scan coverage, public-fixture and explicitly confirmed custom Lab trace export, and comparison return navigation are implemented; broader offline, security and P1 acceptance remain open. P1 engineering is not complete and the Matrix pilot has not started.

Edge and Chrome browser regressions passed in-app Reduce motion and full reference-trace forward/backward stepping; Edge also passed active speed-change rescheduling. A 30-resize Chrome audit found transient 362 px scrollWidth readings that cleared after one rendered frame with no protruding element identified. The responsive regression samples after that frame; continue broader device and responsive acceptance without claiming physical-device evidence.

Next: continue Academy interaction depth and local workflow/accessibility acceptance in src/app.js, index.html, src/protect-preview.js and scripts/p0-browser.mjs. State building, SubBytes completion, field multiplication and row rotations now have working practice interactions; continue the remaining P1 checklist above.

Outstanding P1 release evidence: representative physical mobile and lower-memory AESX measurements; manual screen-reader and novice usability checks; remaining broader browser and workflow acceptance. Do not freeze AESX compatibility or claim production readiness without its acceptance evidence. The approved local Matrix pilot follows P1 engineering and security prerequisites; unrelated external usability testing need not delay it. Public deployment and spending remain separately gated.

Latest tests: npm run verify passed 38 tests, lint, typecheck and build verification; Chrome passed the NIST 44-word schedule and injected mismatch checks. Edge and Chrome passed full Lab stepping. See TEST_RESULTS.md and PROGRESS.md for exact coverage.

Latest Lab audit: Chrome checked every byte's round-1 SubBytes, ShiftRows, MixColumns and AddRoundKey explanation using a non-reference plaintext and key, including independent field products, plus all 44 displayed word derivations and round-key linkage. Continue remaining rounds, Academy, P1 workflow and security acceptance.

Academy progress clearing resets binary and trace-diagnosis exercise state. Challenge-based personalized practice suggestions support opt-in persistence and clearing; Review can advance to the next module or mastery challenge with focus restored. Continue curriculum coverage and broader P1 acceptance.

Reference results show their public message, engine identifier and single-run time. The center now checks all 44 words against NIST FIPS 197 Appendix A.1 and reports the first mismatch; broader intermediate-state coverage and release review remain open.

Key-word copying now guards stale Lab inputs and delayed completion after selection changes; continue the broader Key Center and privacy audit.

Receive rejects an empty unlock secret before a full package read and exposes the error to the focused field; continue broader Receive security and workflow acceptance.

Offline shell v13 contains the current application updates; Edge and Chrome passed v12-to-v13 migration and offline regression. Continue broader offline and physical-device acceptance.

Edge and Chrome browser suites passed the Playground export guidance and bit-flip validation checks; Edge also passed round-order, state-builder feedback and activity-history count, persistence and clear/cancel checks. Next: continue P1 local workflows and accessibility acceptance; physical-device and manual assistive-technology/usability evidence remains outstanding.

The Edge suite also passed reference-test failure recovery, Web Crypto unavailability, and navigation from both public fixtures to the Lab. Continue P1 acceptance and exercise depth; do not treat these automated checks as the outstanding manual or physical-device evidence.

Vault rename now handles a package removed in another connection without recreating it, restores keyboard focus and keeps the selected Receive label current. Edge and Chrome covered these workflows. Continue P1 local workflow and accessibility acceptance; physical-device and manual evidence is still required.
