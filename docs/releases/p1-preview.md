# P1 local preview

> Historical release record. For the current build, see the [evaluator guide](../academic/evaluator-guide.md) and [release acceptance](../RELEASE_ACCEPTANCE.md).

The local build includes the P1 learning, experimentation and AESX preview workflows. Full release acceptance requires the remaining device, participant and security review evidence below.

## Windows sign-off

The v37 local preview passed Windows desktop acceptance on 2026-11-25. The seven-task evaluator walkthrough identified the Lab entry label. The homepage now says **Open AES Lab**. Chrome 158.0.8127.37 and Edge 158.0.4370.33 passed the full P0/P1 regression, mouse and keyboard entry to the Lab, keyboard focus at the destination, 200% browser zoom, and v36-to-v37 cache migration. Edge also opened the Lab by keyboard from the cached homepage while offline. All 41 automated tests, lint, type checks, and build integrity passed. [Windows usability walkthrough](../testing/windows-usability-walkthrough.md).

This signs off the Windows desktop technical checks and evaluator walkthrough. First-time participant feedback was outside the evaluator run. Physical mobile testing is deferred, and the AESX wire format and limits are provisional. [AESX validation](aesx-validation.md).

## Earlier desktop evidence

The 2026-11-25 Windows desktop run passed all 41 automated tests, lint, type checking and static build verification. The full v36 P0 and P1 browser suite passed on Chrome 158.0.8127.37 and Edge 158.0.4370.33. The browser suite exercised both appearance modes, keyboard navigation, WCAG 2.2-tagged axe checks, 320–1920 px viewports, offline use and shell v35-to-v36 migration. The Lab layout was visually checked against the supplied concept on desktop and at an emulated mobile viewport. [Desktop capture](screenshots/p0-desktop.png) and [mobile capture](screenshots/p0-mobile.png).

The sign-off pass added true 200% browser zoom in both themes, Windows accessibility-tree inspection and native process memory measurements. The observed browser accessibility tree exposed the Lab coordinates, value, round and operation. Spoken output is outside the requested acceptance run. The local code review is recorded. The remaining input is the physical mobile and lower-memory run, followed by novice tasks with keyboard feedback. [Security review](p1-security-review.md), [memory evidence](aesx-validation.md), and [acceptance worksheet](../testing/p1-signoff-worksheet.md).

| Area | Available locally | Remaining release work |
| --- | --- | --- |
| Lab | Matrix and selected-byte inspection, Explore, Watch playback, Deep Dive, contextual Academy practice with return, and 44 key words and derivations | Physical-device and novice keyboard walkthrough |
| Academy | Nine ordered Learn, Watch, Try and Review modules, computed examples, inverse AES, hints, retries, opt-in progress and a ten-part mastery challenge with an 85% threshold | Novice usability and keyboard walkthrough |
| Playground | Single Run, Compare and Avalanche, synchronized round and operation comparison, both executions linked to the Lab, saved public recipes, ciphertext-only and redacted reports, and explicitly confirmed input-inclusive exports | Novice experiment and export walkthrough |
| Verification | Two known-answer vectors, NIST's 40 published operation states and 11 round keys, 44 Appendix A.1 schedule words, first-mismatch reporting and downloadable public results | Desktop evidence in the test log |
| Protect and Receive | Draft AESX for text, single files, separate batches and combined packages. Generated, manual or password unlock, bounded header preview, authenticated MIME hints, exact-byte downloads, opt-in plain-text preview, cancellation and per-file retry | Physical mobile and representative lower-memory testing before finalizing the package format and limits |
| Key Center and Vault | Volatile generated and imported keys, opt-in wrapped key storage, ciphertext import and saves, package search and export, cross-tab removal guards, activity filters and opt-in minimal history | Manual data-management and accessibility walkthrough |
| Offline and access | Cached local flows, shell update and eviction checks, Obsidian and White, responsive desktop emulation, keyboard paths, WCAG 2.2-tagged axe scans and Help | Physical mobile cache and touch checks and novice keyboard feedback |

Vault and protected-key bulk removal applies to entries known to the confirming tab and preserves later concurrent saves. The browser suite checks selected-package removal before and during authentication, blocked database upgrades, interrupted transactions, and opt-out of progress and history from another tab.

The local server serves static resources over loopback and the practical tools use a secure browser context. The package workflow depends on the integrity of the browser, device and application origin. Local deletion removes browser records. Previously exported packages, downloaded content, copied keys and other copies can still exist. The app can discard the results of a pending cryptographic operation when cancelled.

The draft uses compact JWE, AES-128-GCM and independently generated package content keys wrapped by AES Key Wrap. Password unlock uses PBES2-HS256+A128KW. Counts up to 64 entries and 25 MiB aggregate content remain provisional. See the [format decision](../decisions/aesx-v1-proposal.md) and [validation results](aesx-validation.md).

Edge and Chrome ran complete synthetic round trips with 25 MiB inputs. The newest Edge run restored all four benchmark cases exactly and sampled a peak JavaScript allocation delta of about 158 MiB. Earlier desktop runs sampled higher values. These measurements exclude native browser-process memory. Packages made using this preview are for sample data. [AESX validation report](aesx-validation.md).

The browser suite now verifies the 256-cell Rijndael S-box, navigation by byte using arrow keys, keyboard-accessible command search, connectivity status, distinct generated batch keys, and binary package restoration. Local preview work is available through the header's Protect and Help links.

The reference center can open either public fixture in the Lab. It distinguishes a fixture check from unavailable browser verification and allows a failed run to be retried without downloading stale results.

Protect and Receive accept files through picker or drag-and-drop. Text is displayed only on an explicit preview request after successful authentication. Academy includes binary-to-hex practice, generated trace-byte diagnosis and field multiplication by 02 or 03. See the [P1 requirement audit](p1-requirement-audit.md) for remaining work and the prepared [physical-device](../testing/physical-device-checklist.md) and [novice usability](../testing/novice-usability-protocol.md) protocols for external validation.

Separate-package batches show per-file progress and can retry a failed file without reprocessing completed files. Until the complete batch succeeds, completed ciphertext and generated unlock keys remain in page memory and are not offered for download; clear, cancellation or an input change discards the pending batch. Browser memory is not securely erasable by this interface.
