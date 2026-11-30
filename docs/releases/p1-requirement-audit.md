# P1 requirement audit

> Historical release record. For the current build, see the [evaluator guide](../academic/evaluator-guide.md) and [release acceptance](../RELEASE_ACCEPTANCE.md).

Source: `handoff/HEXFIELD_Master_Implementation_Plan_FINAL_v2.md`, sections 3–5, 8.1–8.12, 10–11, 13–14 and 22.3. This is the local release inventory. Individual test evidence is in `PROGRESS.md` and `TEST_RESULTS.md`.

| Master-plan area | Local implementation | Remaining acceptance |
| --- | --- | --- |
| 8.1 Design, navigation, welcome, themes | Near-black and White appearance, goal choices, top navigation, mobile More, search and deep links. The Lab layout places its matrix and selected-byte inspector side by side when space permits. | Visual sign-off against the approved concept and physical portrait/landscape checks. |
| 8.2 Lab Watch, Explore, Deep Dive | Computed stage states, byte dependencies and XOR, operation animations, playback controls, lesson return and trace exports. | Manual interaction and assistive-technology review. |
| 8.3 Key explorer | Eleven matrices and 44 words in flat and grouped views, exact derivations, round linkage and guarded copy. | Manual interaction and assistive-technology review. |
| 8.4 Academy and mastery | Nine modules in the agreed order with stable progress IDs, Watch matrices, complete-round selection, practice, Review, mastery and opt-in progress. | Novice comprehension, task completion and manual assistive-technology checks. |
| 8.5 Playground | Single Run, Compare and Avalanche, both executions linked to the same Lab stage, synchronized distance tables and chart, saved public recipe comparison and redacted exports. | Novice comprehension of the experiments and exports. |
| 8.6 Verification | Published ciphertext, 40 operation states and 11 keys from Appendix C.1, an independent 44-word schedule check, browser check, first mismatch and reports. | Desktop evidence is recorded in the test log. |
| 8.7 Protect, Receive and batch | Web Crypto AES-GCM for text, single, separate and combined files, bounded header preview, authenticated MIME hints and downloads, retry and cancellation. Receive rechecks selected Vault packages before displaying authenticated content. | Physical mobile and lower-memory tests, native process memory measurements and final AESX security and compatibility acceptance. |
| 8.8 Key Center | Volatile generated, manual and unlocked protected keys, explicit reveal/copy/use, opt-in wrapped storage and deletion. | Manual key handling and accessibility checks. |
| 8.9 Vault and history | Ciphertext import, save, filter, date and label search, rename, export and remove. Related progress, keys and recipes are linked. Activity logging is opt-in and responds to opt-out in another tab. | Manual data-management walkthrough. |
| 8.10 Offline | Shell caching, offline readiness, eviction and version checks, guest local operation, no cloud queue. | Physical mobile replay and manual browser storage testing. |
| 8.11 Help, accessibility, privacy | Keyboard command search, contextual Lab practice, secret guidance, data deletion controls, automated axe scans and no external requests in the primary automated journeys. | Human assistive-technology and novice evaluation. |
| 8.12 P1 release gate | Desktop evidence, draft package specification and security limits are recorded. | AESX compatibility freeze and full P1 release acceptance remain open. |

See the [P1 preview and evidence](p1-preview.md), the [physical-device checklist](../testing/physical-device-checklist.md) and the [novice and assistive-technology protocol](../testing/novice-usability-protocol.md). The local Matrix pilot remains behind the previously agreed engineering and security prerequisites in [DECISIONS.md](../../DECISIONS.md).

## Earlier validation milestones

The expanded mobile More menu passed automated WCAG-tag scans in Edge and Chrome desktop emulation with larger touch targets. Human assistive-technology and physical-device acceptance remains pending.

Mobile bottom navigation and More links, route indicators, Escape/focus behavior and v28 migration passed Edge and Chrome desktop emulation. Actual mobile and manual assistive-technology evidence remains pending; broader navigation acceptance remains partial.

The starting choices can be dismissed and reopened from Help; Edge and Chrome tested persistence and focus. Other navigation, responsive and manual accessibility acceptance remains open.

Lab edits now invalidate pending Web Crypto verification; Edge and Chrome tested a delayed result after an input edit. Further Lab and P1 engineering acceptance remains open.

Receive rejects overlong secrets before a full package read, verified in Edge and Chrome. Both browsers also tested protected-key deletion during paused decryption. Other Protect/Receive and P1 security acceptance remains open.

Protected-key unlock reloads the record and rechecks it after decryption. Edge and Chrome tested removal before unlock, and Edge tested removal while decryption was paused. This is a stale-record safeguard, not revocation of already obtained keys or an atomic guarantee against later deletion.

The verification center now compares published FIPS round-1 SubBytes, ShiftRows and MixColumns states; Edge and Chrome confirmed an injected SubBytes mismatch and first-byte reporting. Full verification/report acceptance remains open.

The existing state-matrix lesson now includes binary, XOR and field practice and a computed AddRoundKey example without moving its progress index. Playground can open a single execution in the Lab and export a ciphertext-only report. Edge and Chrome exercised the new workflows and report omissions. Academy navigation now follows the requested topic sequence while preserving progress identities; browser regression remains pending. Broader curriculum, Playground and security contracts remain partial.

Playground export, Lab navigation and public-recipe saving now validate the current input values against the computed comparison even if no input event fired. Edge and Chrome tested a programmatic input change and stale-state protection. Further P1 workflow acceptance remains open.

Academy Review now offers a focused route back to practice, authentication remediation opens the relevant help, and every fresh challenge retains the final-round exception. The coefficient matrix and inverse S-box concepts are explained. Offline fallback now reads only the current shell cache; Edge and Chrome verified eviction with a conflicting unrelated cache and v17-to-v18 migration. Academy grouping and broader P1 engineering acceptance remain partial.

All available Lab stages and all 16 byte explanations across rounds 0–10 were checked for a custom trace in Edge and Chrome, including independent MixColumns field products. History deletion now reports a committed removal even if refreshing fails; both browsers tested the failure and reload. Academy misconceptions and foundations text were expanded, with remaining curriculum gaps in `academy-coverage.md`. These are targeted checks, not completion of the corresponding tracks.

An older database connection blocking an upgrade now produces recovery guidance; Edge tested the two-tab block and reload after release. Offline shell v14 migration passed Edge. This does not complete the wider concurrency or interruption audit.

Edge and Chrome tested a real two-tab Vault delete-versus-rename case; separate-connection concurrent-save/bulk-clear and injected rollback and post-commit refresh failures also passed. Other multi-tab and interruption cases remain open.

Storage hardening aborts queued writes after synchronous failures, scopes bulk removal to confirmed IDs, and distinguishes committed writes from refresh failures. Direct multi-tab and broader interruption/failure evidence is still required.

Key Center save/unlock field validation and focus, including oversized-password rejection, passed desktop Edge and Chrome regression. Storage-failure, deletion and concurrency audits remain open. Offline shell v12 migration from v11 passed in both browsers.

- **Implemented and tested locally:** AES academic vectors and traces; public fixture checks; public-only and confirmed input-inclusive Lab trace exports; comparison round/stage return; generated Academy trace diagnosis and field 02/03 practice; local AESX sample round trips, independent interoperability and negative fixtures; Protect/Receive file drop and opt-in safe text preview; separate-batch retry and cancellation; local Key Center import/copy/protected save; Vault rename/delete; offline shell and browser cache upgrade. See the dated test records for exact browser and case coverage.
- **Implemented, external validation pending:** responsive layouts, automated WCAG checks, keyboard paths, offline behavior and provisional AESX limits have desktop evidence but not the required human and representative physical-device evidence. Automation is not a conformance or production-security assessment.
- **Partially implemented:** the broad tracks in the table, including complete curriculum outcome coverage, detailed visual/interaction acceptance, all Vault/privacy workflows and P1 security/release review. A working subset is not a completed track.
- **Tracked separately:** the [P2 synthetic-data pilot](p2-pilot.md) implements accounts, Secure Links, Cloud Vault and Workshop sync. This P1 audit still tracks the prerequisite security and compatibility sign-off.
- **External dependency:** physical-device measurements and real novice/screen-reader participant findings. Procedures are prepared; no results have been invented. These dependencies do not block unrelated engineering.
