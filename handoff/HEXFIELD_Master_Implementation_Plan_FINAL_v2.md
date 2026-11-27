# HEXFIELD — Full Product Requirements, Architecture & Phased Implementation Master Plan

**Version:** 2.0 — final Project 6 requirements-aligned Codex master plan  
**Prepared:** 23 November 2026  
**Status:** **Product vision confirmed; academic specification locked to the instructor’s quoted Project 6 brief; engineering assumptions documented; P2 security and deployment choices remain gated.** Codex may implement sequentially, with phase-by-phase independent verification.  
**Project:** HEXFIELD — Interactive Cryptography Workshop  
**University alignment:** EECE 455/632, Fall 2026 — Project 6, *Simple-Operations AES*  
**Product goal:** Build a distinctive, delightful, accessible cryptography education-and-practice product with a genuinely correct AES-128 core, excellent interactive teaching, safe local authenticated encryption, and a carefully gated encrypted connected ecosystem.  
**Source of truth (in order):** (1) instructor’s verbatim Project 6 text, (2) established cryptographic/security invariants, (3) this V2 master plan and its phase gates, (4) confirmed user feature decisions, (5) HEXFIELD interactive HTML as a **visual/prototype** reference. Where the original course PDF includes other projects, their requirements do **not** apply to Project 6.  
**Priority:** **P0 academic foundation → P1 polished educational/local application → P2 connected features**.

**Decision update — 23 Nov 2026:** The instructor’s full Project 6 paragraph has now been supplied verbatim. **No T-table-specific requirement is stated.** Implement AES-128 using explicit lookup tables (Rijndael S-box and demonstrable table-driven finite-field arithmetic) and document the choice. Do not block P0 on an invented T-table condition. **HEXFIELD** and the near-black/citron design are confirmed; White is the previously agreed optional second theme.

> **Hand this complete document to Codex and ask it to execute the phases in order.** Do not treat the existing demonstration as production-ready. Codex must maintain a working application, tests, implementation journal, and accurate coverage checklist through every phase. No phase is considered complete just because a page renders. A working feature must actually perform its advertised action and pass its acceptance criteria.

---

## Contents

1. [The brief, scope, and authority](#1-the-brief-scope-and-authority)
2. [Product vision, audience, and success measures](#2-product-vision-audience-and-success-measures)
3. [Confirmed product decisions and design precedence](#3-confirmed-product-decisions-and-design-precedence)
4. [Final HEXFIELD brand and UI/UX system](#4-final-hexfield-brand-and-uiux-system)
5. [Information architecture and navigation](#5-information-architecture-and-navigation)
6. [Recommended engineering architecture](#6-recommended-engineering-architecture)
7. [P0 — Correct AES-128 academic foundation](#7-p0--correct-aes-128-academic-foundation)
8. [P1 — Full visual learning, experimentation, and local cryptography](#8-p1--full-visual-learning-experimentation-and-local-cryptography)
9. [P2 — Identity, encrypted messaging, hosting, and cloud](#9-p2--identity-encrypted-messaging-hosting-and-cloud)
10. [Detailed workflows and screen contracts](#10-detailed-workflows-and-screen-contracts)
11. [Security, privacy, crypto and `.aesx` contracts](#11-security-privacy-crypto-and-aesx-contracts)
12. [Data schemas, APIs, and event conventions](#12-data-schemas-apis-and-event-conventions)
13. [Accessibility, responsiveness, animation, and performance](#13-accessibility-responsiveness-animation-and-performance)
14. [Testing and quality assurance strategy](#14-testing-and-quality-assurance-strategy)
15. [Codex operating protocol and deliverable files](#15-codex-operating-protocol-and-deliverable-files)
16. [Work breakdown, milestones and phase exit gates](#16-work-breakdown-milestones-and-phase-exit-gates)
17. [Acceptance matrix and definition of done](#17-acceptance-matrix-and-definition-of-done)
18. [Risks, tradeoffs, and pending approvals](#18-risks-tradeoffs-and-pending-approvals)
19. [Reference materials and provenance](#19-reference-materials-and-provenance)
20. [Copy-ready Codex kickoff prompt](#20-copy-ready-codex-kickoff-prompt)
21. [Final locked Project 6 contract and demonstration checklist](#21-final-locked-project-6-contract-and-demonstration-checklist)
22. [Concrete Codex task sequence and verified gates](#22-concrete-codex-task-sequence-and-verified-gates)
23. [V2 change log and approvals before launch](#23-v2-change-log-and-approvals-before-launch)

---

# 1. The brief, scope, and authority

## 1.1 What HEXFIELD is

HEXFIELD is **not** a generic dashboard, a static AES explainer, a set of disconnected crypto utilities, or a messaging app with AES-themed artwork. It is a unified, highly interactive environment in which a student can **learn** a cryptographic idea, **manipulate** its mathematical representation, **experiment** with inputs and outputs, **prove** correctness, and **apply** authenticated encryption to practical files. An advanced connected layer provides identity, recipient-aware sharing, encrypted messaging and optional protected cloud storage.

The entire product must feel like a meticulously designed tool for thinking. It should be legible to a first-time AES learner and technically convincing to an instructor. It must retain all major features already agreed, not silently cut scope during implementation.

## 1.2 University assignment: EXACT mandatory requirements

The user has now supplied the complete professor’s paragraph verbatim, matching the assignment source `EECE 455-632 project list FALL 2026.pdf`, for **Project-6. Simple-Operations AES**:

> Implement AES-128 using lookup tables. The software should be able to show the results for each round separately and the key expansion for each round separately. The software should take inputs of the Message and Key in Hexadecimal and it should display the results in Hexadecimal as a State of (4 by 4) byte Matrix.

**P0 must satisfy each clause literally**. ACAD-01 through ACAD-05 are direct interpretations of the quoted assignment; ACAD-06 and ACAD-07 are engineering/evaluation requirements introduced by this plan to demonstrate genuine correctness, not extra words from the professor:

| Requirement ID | Source requirement | Observable acceptance evidence |
|---|---|---|
| ACAD-01 | Implement AES-128 **using lookup tables** | Inspectable educational AES-128 implementation with a literal 256-byte Rijndael S-box and documented precomputed finite-field multiplication lookup table(s), not only runtime algebra; cite table locations in code and the evaluator guide. **T-tables are not specified by the professor.** |
| ACAD-02 | Hexadecimal message and key inputs | Two independently editable 32-hex-character fields, with format/length validation and no implicit text encoding or padding in the single-block Lab. |
| ACAD-03 | Each AES encryption round's result separately | Initial AddRoundKey (Round 0), 10 round results labelled 1–10, with independent selection and correct final-round exception. |
| ACAD-04 | Expanded key for each round separately | **K0–K10** each separately selectable and shown as 16 bytes in a 4×4 matrix; provide 44 expanded 32-bit words and their derivations as additional learning detail. |
| ACAD-05 | 4×4 hexadecimal byte state | Four rows, four columns, two-digit uppercase hex per byte, correct **column-major mapping**. |
| ACAD-06 | Actual computation | Arbitrary valid inputs cause computed state/key updates; not a fixed slideshow or a hardcoded test vector. |
| ACAD-07 | Credible correctness | Public reference vector(s) and independent oracle comparison; the test suite must pass and pass/fail is determined from runtime results. |

**Critical scope distinction:** Project 7 in the same document explicitly discusses per-operation GUI stepping, avalanche effects, and 44 key words. Those are **excellent HEXFIELD enhancements** (P1), but must not be falsely described as additional text in Project 6. Project 6 remains the non-negotiable rubric.

## 1.3 Required release model

| Phase | Working label | Non-negotiable deliverable | May launch independently? |
|---|---|---|---|
| **Preparation** | Foundation and source audit | Review baseline, repo setup, design contract, ADRs, architecture skeleton | No app release; short initial setup activity |
| **P0** | Academic AES Foundation | Fully correct academic AES-128 engine, matrix, key schedule, minimal Trace/Lab, verification, Instructor Showcase | **Yes**; no account/backend required |
| **P1** | Full Student & Local Product | Polished HEXFIELD UI, Academy, full Lab, Playground, local AES-GCM text/file/batch, Receive, Key Center, local Vault, offline handling | **Yes**, after practical-security gates |
| **P2** | Connected & Collaborative | Optional accounts, devices, real encrypted direct/group messenger, secure hosted links, encrypted cloud sync, notifications and recovery | **Only after security review and deployment gates** |

**Do not collapse phases:** P2 must not delay P0 submission readiness. Conversely, P2 features still belong to the full scope: no agent may silently remove them because they are difficult. They must be implemented or visibly tracked as outstanding with their security gate and owner.

## 1.4 Implementation authority and precedence

1. **Security invariants, independent verification and the original university brief** outrank visual preferences.
2. **Newest confirmed brand and design choice: HEXFIELD (Concept 04)** supersedes older AES Studio/SIFR/MORPH naming, old purple gradients and fixed-sidebars.
3. **All 43 confirmed product-feature decisions** remain in the feature inventory. Changing navigation presentation does not erase a feature.
4. The provided `hexfield_interactive_concept.html` is a **visual/interaction reference and disposable technical seed**, not a security-reviewed library, final package protocol, or backend architecture.
5. Assumptions marked **PROVISIONAL** can be adjusted after tests or user approval. Do not misrepresent them as user-approved details.
6. Existing MagicPath prototypes are visual references only; no further MagicPath API usage is required for this implementation.

## 1.5 Grounding inputs Codex must inspect first

- `hexfield_interactive_concept.html`: current winning HTML prototype, 118 KB; learn visual rhythm, interactions, AES Lab, Academy, Playground, local GCM demo, Showcase and simulated P2 flows.
- `AES_Studio_Product_Design_V1.md`: prior 43-decision register, initial sitemap, and privacy/security design contracts.
- `hexfield_design_research.md`: research-inspired design rationale, mock/real feature distinctions and usability testing needs.
- `EECE 455-632 project list FALL 2026.pdf`: authoritative Project 6 wording; distinguish Projects 5, 6, and 7.
- Any screenshots supplied alongside HEXFIELD: reference visual appearance and mobile layouts, **not proof that interactions are functioning**.

If exact files are unavailable in the Codex workspace, request that they be attached or copied; do not pretend to have inspected inaccessible sources. This master plan remains enough to scaffold P0 while the reference files are supplied.

# 2. Product vision, audience, and success measures

## 2.1 Product statement

**HEXFIELD — The Cryptography Workshop.**

> Cryptography you can examine, question and understand: every byte, round, transformation and key schedule made tangible, paired with secure ways to work with real encrypted content.

HEXFIELD must deliver two clearly differentiated experiences:

- **Educational AES-128 block cipher:** a custom transparent, deterministic, lookup-table implementation intended for single-block learning and academic verification. It exposes all algorithm internals.
- **Practical authenticated encryption:** a separate **AES-128-GCM** browser/platform-crypto implementation intended for actual private content and encrypted packages. It uses vetted primitives, fresh key/nonce practices, and explicit key-custody safeguards.

The real-world encryption path must **never** call the educational teaching implementation to encrypt confidential user files or messages. Do not claim the Lab displays an exact internal AES trace of browser-provided GCM unless that trace is actually captured and verified (it ordinarily isn't).

## 2.2 Primary personas

| Persona | Goal | Relevant product experience | Unacceptable friction |
|---|---|---|---|
| New student / guest | Understand AES without prior cryptography knowledge | Learn → Explore → Try | Forced registration; jargon-only explanations; unclear controls |
| AES university student | Trace every round and complete the course project | Lab, Key Schedule, Verification, Showcase | Wrong matrix orientation, missing keys, fixed mock output |
| Instructor / teaching assistant | Type arbitrary test vectors and inspect evidence immediately | Project Showcase — Free Testing | Logging in, hunting for screenshots, unclear success criteria |
| Advanced learner | See how one bit or key modification cascades | Playground Compare/Avalanche, deep derivations | Fake differences; unsynchronized matrices |
| File sender / recipient | Securely encrypt or recover a file | Encrypt, Receive, `.aesx`, Key Center | Secret embedded in package; confusing unauthenticated preview |
| Registered individual / study group | Exchange encrypted messages and files | Messenger, recipient verification, groups, Vault | Unsupported E2EE claims, silent identity changes, forced plaintext logging |
| Offline or privacy-conscious user | Keep learning and local work without cloud dependence | Local-first P0/P1, opt-in encrypted sync | Surprise uploads or recovery promises that break key custody |

## 2.3 Experience goals

1. A first-time visitor can find **Explore**, **Learn**, or **Protect** within five seconds, without first learning a bespoke navigation gesture.
2. The central AES matrix invites interaction and updates based on **real computed data**; selected bytes connect to a meaningful explanation.
3. An instructor can enter a hex block and key and display all 10 round results and all 11 round keys without switching between unrelated routes.
4. Advanced formulas are available, but the learner never has to understand `GF(2^8)` before successfully inspecting a byte substitution.
5. Authentication, recovery and sharing give correct, understandable statements about **what is known, protected, verified, stored, and not reversible**.
6. Performance remains snappy on mid-range laptops and mobile devices; controls work with pointer, touch and keyboard.
7. Nothing that looks functional is actually a dead button. Until a feature is implemented, it must be labelled **Concept / Coming in P2**, not shown as a fake successful operation.

## 2.4 Measurable product outcomes (targets, not existing metrics)

- 100% of ACAD-01…ACAD-07 acceptance checks pass with automated tests and manual instructor review.
- Educational AES matches multiple independent known-answer vectors and randomized reference implementation comparisons.
- An unfamiliar student can find K10, inspect an S-box substitution and change the plaintext with no help; test with at least one novice participant.
- A student can complete one Learn → Watch → Try → Review cycle and understand why a wrong answer is wrong.
- A file round-trip restores **byte-for-byte identical** content or fails authentication without releasing plaintext.
- UI is keyboard-operable, meets **WCAG 2.2 AA** target, and respects `prefers-reduced-motion`.
- No persistent storage of entered secret keys or plaintext by default. No plaintext or key leakage through logs, telemetry, notification previews or URLs.
- P2 never displays false 'verified recipient', 'read', 'decrypted' or 'server cannot decrypt' claims.

# 3. Confirmed product decisions and design precedence

All 43 earlier choices are part of the target scope. The complete register is reproduced below, grouped into product families rather than the chronological Q&A order.

## 3.1 Academic + learning + experimentation

| Decision IDs | Feature commitment | Phase |
|---|---|---|
| 4, 13–16 | Rich visual AES encryption/decryption Lab; cinematic but precise transformation-by-transformation interactions; Watch/Explore/Deep Dive; round/operation timeline; integrated 11-key/44-word schedule. | P0 core / P1 enrichment |
| 5, 17, 18, 41 | Nine-module interactive Academy, optional advanced module, Learn/Watch/Try/Review, hints, meaningful progress, targeted practice and 85% **provisional** mastery threshold. | P1 |
| 6, 31, 32 | Playground Single Run/Compare/Avalanche, synchronized real traces, independent verification, first-mismatch evidence and redacted export. | P0 verification / P1 advanced |
| 33 | Project Showcase: Guided Presentation + Free Testing, focused on Project 6. | P0 |

## 3.2 Practical encryption, files, and sharing

| Decision IDs | Feature commitment | Phase |
|---|---|---|
| 1, 8, 28 | Real file/text encrypt/decrypt, portable `.aesx` packages, drag/drop, individual/batch and combined packages. | P1 |
| 3, 27 | Generated/manual keys; protected password-derived unlock; Key Center and recipient-aware wrapped keys. | P1 local / P2 recipient |
| 11, 25, 26, 30 | Adaptive Encrypt & Decrypt, contextual conceptual explanations, secure Receive, recovery/error UX. | P1 |
| 29, 38, 40 | Universal Secure Share: portable downloads, hosted controlled links, in-app send, recipient verification, expiration/revocation/download limits and honest access history. | P1 portable / P2 hosted |

## 3.3 Messaging, accounts, cloud, and personal data

| Decision IDs | Feature commitment | Phase |
|---|---|---|
| 2, 37 | Guest access plus optional account, passkeys and fallback, approved devices, sessions, cryptographic identity and protected recovery. | P1 guest / P2 account |
| 12, 36, 39 | Encrypted direct/group Messenger, attachments, replies, reactions, edits, delete/expire options, ciphertext inspector, quiet privacy-first notifications, optional read receipts. | P2 |
| 7, 19, 20, 34, 35 | Local Crypto Vault, personal history, privacy center, offline-first use, optional ciphertext cloud sync, conflicts, recovery. | P1 local / P2 cloud |

## 3.4 Navigation, design, welcome, and discovery

| Decision IDs | Feature commitment | Phase |
|---|---|---|
| 9, 10, 21 | Responsive adaptive navigation, optional welcome path, goal-first start and contextual guidance. | P1 |
| 22 | Global command search/help; explain-why affordances; discoverability; keyboard controls. | P1 |
| 23, 24, 42 | Bespoke visual system, coherent mobile layouts and appropriate feature grouping. **HEXFIELD's new top navigation plus contextual drawers supersedes the older eight-item sidebar.** | P1 (P0 simplified) |
| 43 | Full long-term product vision preserved and prioritized P0/P1/P2. | All |

**Naming and appearance overrides:** The user subsequently selected **HEXFIELD** over AES Studio/SIFR/MORPH. The latest HEXFIELD reference uses **near-black graphite** and **restrained lime/citron highlights** rather than the older violet palettes. The black HEXFIELD visual system is the default. A clean light/White appearance can remain a **secondary optional appearance** as previously agreed; it must not delay a complete, accessible, polished dark experience. No third theme.

# 4. Final HEXFIELD brand and UI/UX system

## 4.1 Creative direction

**Design mantra: The algorithm is the interface, not a dashboard illustration.** HEXFIELD must look like a memorable scientific/creative instrument where precision and education meet. Avoid typical cookie-cutter SaaS visual signatures: fixed 250 px sidebar, hero-plus-three-cards landing page, purple gradient everywhere, unrelated statistics tiles, giant empty cards, stock photography, or gratuitous cyberpunk/neon particles.

Inspiration from the supplied research note: PhET and Mathigon manipulative learning; Brilliant's short challenge/review cycle; Bret Victor's explorable explanations; 3Blue1Brown's meaningful motion; progressive disclosure and reduced-motion practices. These are design inspirations, **not** claims of measured effectiveness for HEXFIELD.

The brand **HEXFIELD** is now the selected product name. The wordmark should be clean, strong, slightly technical, with a custom 4×4 sigil or a meaningful byte-state glyph. Avoid a stock 'shield' logo as the primary brand. Verify future domain/trademark availability separately; this specification is not a clearance search.

## 4.2 Reference visual tokens — from `hexfield_interactive_concept.html`

| Token | Starting reference value | Semantics |
|---|---|---|
| `--bg` | `#090A0B` | Near-black canvas |
| `--bg2` | `#0D0F10` | Subtle elevated background |
| `--surface` | `#131516` | Work surfaces |
| `--surface2` | `#191C1C` | Secondary elevation |
| `--surface3` | `#212525` | Selected/hover substrate |
| `--line` | `#303532` | Precision dividers |
| `--ink` | `#F6F5F0` | Warm-white text |
| `--muted` | `#A5A9A2` | Secondary readable text |
| `--quiet` | `#767F77` | De-emphasized but accessible metadata |
| `--acid` | `#DFFF7A` | **Limited** citron accent; active byte, selected stage, primary CTA |
| `--acid2` | `#C7EE62` | Accent alternate |
| `--acid-ink` | `#101508` | Text on citron |
| `--bad` / `--good` | `#FF9B91` / `#A6EAB5` | Error and validated-success semantics |
| `--mono` | SFMono / Consolas / monospace | Hexadecimal and bit displays |
| `--sans` | Inter/system sans | UI and paragraphs |
| `--serif` | Georgia / serif | Occasional editorial italic emphasis |

**Refine intelligently, do not cargo-cult tokens.** Verify contrast with WCAG tools and adjust secondary text where necessary. Fonts must be legally distributable, locally bundled if the build requires offline access, and loaded without blocking content. Do not redistribute proprietary font files.

## 4.3 Visual hierarchy by route

- **Explore / AES Lab:** largest, highest-fidelity visual surface. Clear 4×4 matrix; operation ribbon; left explanation; selected-byte inspector; round timeline. It must not require scrolling past a giant decorative hero to reach the matrix.
- **Learn / Academy:** legible editorial lesson flow with a left chapter index **within the Academy only** (not an application-wide sidebar). Interactive objects and exercises dominate instead of paragraphs of textbook copy.
- **Experiment / Playground:** precise comparison surfaces, synchronized matrices, bit-difference chart and tool-like affordances; higher information density is appropriate here.
- **Protect / Encrypt:** calmer, trustworthy, task-led workflow. Keep file/text inputs, key choices and result state obvious; fewer special effects.
- **Exchange / Messenger:** familiar conversations first, inspector opt-in. Never turn a chat UI into a confusing scientific diagram.
- **Showcase:** no distractions. A presenter can show required round outputs/keys quickly, with Free Testing for arbitrary vectors.
- **Home/Welcome:** minimal three-goal entry or resume state—not a marketing splash screen. A user can navigate directly into any tool.
- **Vault/Key Center/Settings:** utility drawers/contextual full pages for complex tasks; use explicit labels and confident navigation, not hidden icons alone.

## 4.4 Navigation rules

Use a **slim top bar** plus horizontal destination navigation on desktop. Current HTML reference labels: **Explore, Learn, Experiment, Protect, Exchange, Showcase**. Make the logo open the adaptive Home/Welcome. Search (`Ctrl`/`Cmd` + `K`), Vault, notifications, profile/privacy and help are global utilities. Show the currently selected destination clearly.

On mobile, use a **bottom navigation for the most-used four or five destinations**, with a labelled **More** menu for remaining destinations (including Showcase), and keep the horizontal AES operation rail scrollable. No fixed left sidebar. Users must be able to reach every feature with touch, keyboard or pointer. Screen changes and modals preserve relevant state without automatically committing secrets.

Internal destinations/routes may be organized as:

```text
/                      Adaptive Home / Welcome
/explore               AES Visual Lab
/explore/keys          Key Schedule Explorer (deep link)
/explore/verify        Verification & Reproducibility
/learn                 Academy curriculum
/learn/:moduleId        Learn → Watch → Try → Review
/learn/mastery          Final mastery challenge
/experiment             Playground Single Run / Compare / Avalanche
/protect                Encrypt / Decrypt / Batch / Receive
/protect/share          Universal Secure Share
/exchange               Messenger (P2)
/exchange/:conversationId
/showcase               Guided Presentation / Free Testing
/vault                  Crypto Vault (may be contextual drawer on desktop)
/vault/links            Hosted link management (P2)
/keys                   Adaptive Key Center
/settings               Profile, appearance, accessibility, privacy
/settings/devices       Device / identity management (P2)
/help                   Help / command search / FAQ
```

The route architecture is **not** a demand for 17 permanent navigation buttons. Most paths are contextual entry points.

## 4.5 Interaction grammar

- When **SubBytes** runs: highlight a byte's S-box input, row/column lookup, output and before/after; if animated, the byte morphs meaningfully, not randomly.
- When **ShiftRows** runs: show row identity and positional movement with a discernible origin/destination mapping. Provide instant and reduced-motion before/after alternatives.
- When **MixColumns** runs: draw the four correct contributor relationships for the selected output byte and reveal coefficient × byte products in `GF(2^8)`; the math must match the actual state.
- When **AddRoundKey** runs: overlay corresponding state and key bytes, show 8-bit XOR tiles and final byte; never reveal a private practical file key merely to animate the concept.
- When **Key Schedule** is inspected: show `RotWord`, `SubWord`, `Rcon` and XOR derivation for the selected new word; update the word and round-key gallery.
- When **Avalanche** is tested: show a real side-by-side computed run, one selected bit flip, actual Hamming-distance numbers and optional chart—no fabricated chart values.
- When **verification** is requested: show *not run*, *running*, *passed*, or *failed* based on a real independent test. Never show a success check simply because the demo loaded.
- When **saved**: distinguish unsaved, local, synced, encrypted cloud, offline queue and conflict; expose exactly what will persist.
- When **sharing**: distinguish locally generated package, link created, delivery acknowledged and actual authenticated decryption; do not conflate states.

## 4.6 Animation specification

Use CSS transforms/Web Animations/Canvas/SVG where appropriate, but restrict motion to conveying causality. Requirements: replay, pause, step, rewind, accessible static comparison, speed selector (e.g. `0.5×`, `1×`, `2×`), visibly selected round/stage, and `prefers-reduced-motion`. Preserve answer/input state during navigation. Keep animated byte labels readable and consistent. Avoid background particle systems that compete with matrices. Animations should not run indefinitely while the app is inactive.

## 4.7 UX copy style

Short, factual, calm and specific. Prefer **“Select a byte to inspect the substitution”** over **“Unlock the power of encryption!”**. Distinguish **reference data**, **computed**, **simulated**, **unavailable**, **verified against independent test**. No fake 'military-grade security' copy. For failed GCM authentication: “The package could not be authenticated. Check the key/password and file integrity.” Do not imply ability to distinguish wrong password from tampering.

---
# 5. Information architecture and navigation

## 5.1 Feature-to-navigation map

The old eight-screen design and the newer HEXFIELD design are **two presentations of the same features**, not incompatible scopes. The HEXFIELD top navigation is the selected primary presentation.

| Product capability | Primary HEXFIELD location | Contextual secondary access | Availability |
|---|---|---|---|
| Dashboard / adaptive first visit | Wordmark / Home | Welcome prompt | P1 |
| Visual AES Lab | Explore | Academy, Playground, Showcase links | P0 minimal; P1 full |
| Key Expansion | Explore → Keys | Selected round key in Lab and Showcase | P0 minimal; P1 derivation |
| Verification | Explore → Verify / Experiment → Verify | Showcase, exported reports | P0 |
| Learning Academy | Learn | Lab “Explain why”, contextual lessons | P1 |
| Playground | Experiment | Lab compare tool, Academy advanced exercises | P1 |
| Encrypt text/files | Protect → Encrypt | Home quick action, Messenger attachment | P1 |
| Decrypt/Receive | Protect → Receive | Import/open `.aesx`, shared link receiver | P1/P2 |
| Batch encryption | Protect → Batch | Multi-file drop zone | P1 |
| Key Center | Protect → Key Center or /keys | Vault, Profile & Privacy, Share flow | P1/P2 |
| Universal Secure Share | Protect → Share | Vault shared item, Messenger attachment | P1 portable / P2 connected |
| Messenger | Exchange | Notifications, contact/share actions | P2 |
| Crypto Vault | Global Vault button or /vault | Save/open dialogs, history | P1 local/P2 cloud |
| Shared Links / Link Manager | Vault → Shared Links | Share confirmation | P2 |
| Account, devices & recovery | Profile & Privacy | Sign-in, recipient trust, alerts | P2 |
| Notifications | Global activity icon | Messenger/Share/Sync status | P2 |
| Search/Help Center | Top bar / shortcut | “Explain”, tool tips, command palette | P1 |
| Project Showcase | Showcase | Lab reference results, Academy practice | P0 |

## 5.2 Five canonical journeys

### Journey A: First-time student

1. Arrives on Home or a directly shared lesson link; sees **Learn**, **Explore** and **Protect** choices, plus **Continue as guest**.
2. Selects **Explore**; a one-line optional tip invites them to select a byte. Lab uses a known reference until inputs change.
3. Selects an S-box byte; sees exact before/after and a simple explanation. “Explain deeper” reveals S-box row and column, not a full mathematics lecture by default.
4. Clicks **Try this concept**; enters the associated Academy exercise with prior context preserved.
5. Answers, receives correction/explanation, returns to the precise Lab operation or proceeds to Review.
6. An optional Save action stores safe progress locally; account signup is not demanded.

### Journey B: Course instructor

1. Opens **Showcase** directly (the route must not redirect through promotional Home, account, or P2 services).
2. Chooses **Free Testing** and supplies arbitrary valid 16-byte plaintext and 16-byte key as uppercase/lowercase hex.
3. Runs AES; sees computed final ciphertext, initial AddRoundKey, all ten rounds, per-round key material and the correct 4×4 matrix.
4. Switches to **Guided Presentation** to walk requirements sequentially.
5. Runs an independent published vector and sees expected versus computed comparison.
6. Optionally exports a report where keys are **redacted by default**, including when the instructor enters a private key.

### Journey C: Sender / external recipient

1. Guest chooses **Protect → Encrypt**, drops a file or enters text; if multiple files are selected, the flow adapts to Batch.
2. The system explains generated key versus manual key versus password-derived unlock. The default is a fresh secure key and an explicit safe handoff strategy.
3. Encrypts locally using authenticated AES-128-GCM; only then shows **Ready to download**.
4. Sender downloads `.aesx`, optionally saves ciphertext locally, and shares it through an external channel. The secret is transmitted separately and **never embedded unprotected inside the package**.
5. Recipient opens Protect → Receive, selects the package, checks safe public-envelope metadata and enters required secret.
6. Authenticated decryption succeeds, then and only then does the app reveal protected filenames, previewable content or exact-byte downloads. Failure leaves no decrypted content exposed.

### Journey D: Registered recipient

1. Sender opens Exchange or Protect → Share and selects registered contact.
2. Recipient identity status is clearly marked **unverified / verified / changed**; sender may compare fingerprint through an independent channel.
3. Client encrypts with a fresh content key, wraps access for intended recipient device(s) under the approved E2EE protocol, then submits ciphertext.
4. Service **acceptance** is different from recipient **delivery acknowledgment**, which is different from optional client **read receipt**. None guarantees human reading.
5. Receiving device authenticates and decrypts locally, using the device's protected private key material.
6. Key change, device addition, revoked devices and group membership changes trigger appropriate warnings or rekeying.

### Journey E: Offline work / subsequent synchronization

1. Student performs experiments or local crypto after the offline-capable app was previously loaded/cached.
2. Edits stay local; no secret plaintext/raw keys automatically persist. Only selected safe records can be saved.
3. Cloud-eligible records require previous explicit consent and protected encryption. Disconnected state shows **Local only** or **Pending sync**.
4. When connectivity returns, **only opted-in queued records** resume synchronization; returning online must not silently enroll previously local-only work.
5. Conflicts offer compare, keep local, keep cloud or keep both, retaining recoverable versions rather than silent overwrite.

# 6. Recommended engineering architecture

**PROPOSED DEFAULT STACK:** Pick a stack that allows a fast, testable P0/P1 client and introduces server infrastructure only when P2 requires it. These selections are recommendations, not earlier individually approved technologies. Codex should record them in Architecture Decision Records and adjust when existing repo constraints dictate.

## 6.1 Stack

| Layer | Recommended default | Why | Boundary |
|---|---|---|---|
| Frontend | **React + TypeScript + Vite** | Fine-grained interaction, accessible SPA, small deployable P0/P1, easy offline use | No server dependence for core AES |
| Routes | React Router or TanStack Router | Deep links, nested workspace states, guard optional P2 | Do not force login on P0/P1 routes |
| UI | Bespoke CSS variables/CSS Modules (Tailwind optional) | Preserves HEXFIELD's bespoke feel instead of stock component templates | No general-purpose dashboard theme |
| State | React local state + small store (e.g. Zustand) | Local visualization and application state | Do not persist secrets in store middleware |
| Server state | TanStack Query (P2) | Explicit loading, revalidation, optimistic state boundaries | Remote data ≠ authority about plaintext |
| Forms/validation | TypeScript schemas + Zod and accessible inline messages | Shared contract, robust input/file validation | Validate again server-side for P2 |
| Educational AES | **Independent internal TypeScript module** (`packages/aes-edu`) | Transparent lookup-table AES, deterministic unit test surface | Must not be used for production file security |
| Practical crypto | Browser Web Crypto (`crypto.subtle`, `crypto.getRandomValues`) | Platform-managed AES-GCM and native entropy | HTTPS secure-context deployment |
| Local records | IndexedDB + typed repository (Dexie optional) | Offline-safe binary ciphertext and progress | No plaintext/key persistence by default |
| Workers | Web Worker for potentially heavy educational traces/KDF work | Keep UI responsive | Workers are not a security boundary |
| Backend (P2) | Node.js TypeScript + Fastify (or similarly audited framework) | Schematized REST APIs and real-time subscriptions | Server handles ciphertext/metadata only |
| Database (P2) | PostgreSQL with migrations | Relational members/devices/messages/links/versioning | No plaintext secrets |
| Blob storage (P2) | Private object store with short-lived access authorization | Larger encrypted attachments and Vault objects | Server must never be granted decryption keys |
| Real-time delivery (P2) | Authenticated WebSocket or SSE + REST fallback | Message delivery updates and presence | No plaintext traffic |
| Identity (P2) | Established WebAuthn/passkeys/OIDC capable auth solution | Avoid designing a custom password-auth engine | Account auth ≠ cryptographic device verification |
| Testing | Vitest, React Testing Library, Playwright, axe-core | Units, actual browser journeys, visual snapshots, accessibility | Run tests in CI |
| Package management | `pnpm` monorepo (or existing repo's manager) | Shared versioned types and packages | Lock dependencies and inspect advisories |

Prefer **simple HTML/CSS components and native controls** where possible. The reference HTML is self-contained; reuse ideas and verify its AES educational code, but structure the production repo into maintained modules. No silent dependency on an inaccessible MagicPath project.

## 6.2 Suggested repository layout

```text
hexfield/
  README.md
  PLAN.md                          # Copy of this document / project source of truth
  package.json
  pnpm-workspace.yaml
  pnpm-lock.yaml
  .env.example                     # No real secrets
  .gitignore
  .github/workflows/
    ci.yml
    security.yml
  apps/
    web/
      index.html
      src/
        app/                        # Router, app initialization, boundaries
        routes/                     # Home, Explore, Learn, Experiment, Protect, etc.
        features/
          aes-lab/                  # Matrix, timeline, byte inspector, playback
          key-schedule/
          verification/
          academy/
          playground/
          practical-crypto/
          receive/
          batch/
          share/
          key-center/
          vault/
          messenger/               # P2, not mock success states
          identity/                # P2
          notifications/           # P2
          showcase/
          command-center/
        components/
          ui/                       # Bespoke buttons, tabs, dialogs, forms
          graphics/                 # Meaningful operation diagrams, SVG
        design/
          tokens.css
          typography.css
          motion.css
          breakpoints.css
        state/
        storage/
        workers/
        lib/
        test/
      public/
        icons/
    api/                            # P2, can start as empty scaffold
      src/
        plugins/
        routes/
        middleware/
        repositories/
        services/
        realtime/
        jobs/
        crypto-envelope/            # Parsing/routing only, NEVER decrypt content
        tests/
      migrations/
  packages/
    aes-edu/                        # P0 AES algorithms and typed traces
      src/
      tests/
    crypto-client/                  # P1 AES-GCM, .aesx, KDF, file envelopes
      src/
      tests/
    protocol/                       # P2 approved E2EE integration & identity
      src/
      tests/
    schemas/                        # Shared zod and wire schemas
    types/                          # Nonsecret DTOs/events
    accessibility/                  # Reusable keyboard utilities when appropriate
  docs/
    architecture/
      ADR-0001-stack.md
      ADR-0002-educational-vs-practical-aes.md
      ADR-0003-aesx-format.md
      ADR-0004-e2ee-protocol.md
      ADR-0005-data-recovery.md
    security/
      threat-model.md
      data-classification.md
      privacy-and-retention.md
      cryptographic-review.md
    ui/
      visual-design-system.md
      screen-inventory.md
      navigation-flow.md
      reduced-motion.md
    academy/
      curriculum.md
      quiz-answer-key.md
      mastery-rubric.md
    academic/
      project-6-requirements.md
      known-answer-vectors.md
      instructor-demo-guide.md
    releases/
      p0-readiness.md
      p1-readiness.md
      p2-readiness.md
  PROGRESS.md                       # Agent updates after each meaningful change
  TESTING.md                        # Commands and results, no fake claims
  OPEN_QUESTIONS.md                 # Decisions needing user approval
  CHANGELOG.md
```

## 6.3 Module boundaries

**`aes-edu`** is pure: input hex or bytes → output hex/byte arrays/round trace/round keys; no DOM, no network, no IndexedDB, no GCM, no passwords. Export deterministic functions with narrow types. Any visualization consumes its typed result.

**`crypto-client`** performs actual user-data protection via browser-native/WebCrypto primitives and validated package IO; it must not import `aes-edu` for encryption. Export only secure operations, typed envelopes and explicit error classes. Never implement AES-GCM from the educational AES code.

**UI features** depend on domain services/interfaces, not the reverse. Separate computation from animation. The same underlying educational trace feeds Explore, Playground, Academy and Showcase (no conflicting implementations of AES hidden in different pages).

**`api`** is not required to start or complete P0/P1. When introduced for P2 it authenticates callers, routes ciphertext, controls device and link metadata, enforces quotas and stores protected blobs. It never quietly receives plaintext to make a feature easier.

## 6.4 Architecture data flow

```text
User HEX input
     │
     ▼
Input parser / domain validation
     │
     ▼
Educational AES Engine ──────────────────────────────────────┐
     │                                                        │
     ├── Round states (0–10) → Visual Lab → Inspector / motion │
     ├── 44 words / 11 keys → Key Schedule Explorer           │
     ├── Deterministic verification → Project Showcase         │
     └── Dual trace → Avalanche / Comparison / reports         │
                                                              │
                    School / research tools ◄─────────────────┘

Local text/file bytes
     │
     ▼
Practical Crypto Client (WebCrypto AES-128-GCM, key access rules)
     │
     ├── Encrypted, authenticated .aesx → Download / optional Vault
     ├── Authenticated .aesx → Local safe restore
     └── P2 authorized wrapped key + ciphertext → Ciphertext-only backend
                                                        │
                              Postgres metadata / private object storage
                                                        │
                                            Authorized recipient device
                                                        │
                                               Local decryption
```

## 6.5 Performance and async operations

- Round computation for 16 bytes should be instantaneous; animation playback is a separate state machine with cancellation and reduced-motion alternatives.
- Never do unnecessary expensive work on each keystroke. Parse/compute after explicit Run or debounced valid input.
- For actual file crypto, process bounded files in P1; **25 MiB per file is a provisional initial UI cap**, not proof all browsers can handle it. Explicitly test memory, peak allocations and cancellation. Set and test a batch-total cap before enabling Batch for large files.
- Avoid loading uploaded files into base64 JSON unnecessarily; use `ArrayBuffer`/`Uint8Array`, and do not use the demo JSON container as a production package without review.
- P2 large-object upload/download should use resumable authorized ciphertext-only storage with chunking/versioned authenticated manifest if adopted. Do not retrofit a weak ad hoc streaming-GCM protocol.
- Cache pre-rendered help/static lesson assets after first load; avoid auto-loading every P2 dependency into P0.
- Prioritize performance budgets after measuring: small first-view JS, responsive matrix updates, no animation-induced layout shift, no expensive shadows across hundreds of cells.

## 6.6 Engineering guardrails

- TypeScript strict mode, no pervasive `any`, explicit byte/endian types, no secret-containing `console.log` or URLs.
- ESLint/Prettier, dependency audit and reproducible lockfile.
- No production deployment defaults that accidentally open CORS broadly or expose storage buckets publicly.
- Content Security Policy, secure headers, sanitized dynamic user content, CSRF defenses for cookie auth and XSS prevention are prerequisites for P2.
- Automated migrations for database schemas, with test fixtures consisting of **synthetic** messages/ciphertext and no real user secrets.
- Every major design decision becomes an ADR. Do not solve security/identity protocol questions by guessing in code.

# 7. P0 — Correct AES-128 academic foundation

## P0 front-door contract: the professor’s exact test case

When the instructor opens HEXFIELD’s **Project Showcase / Free Testing**, present **two visible independent hex fields**: `Message / Plaintext` and `Key`, each representing exactly **16 bytes (32 hexadecimal characters)**. For the single-block academic implementation, reject non-hex characters, odd length, missing/extra bytes and leading/trailing pasted garbage with actionable messages. Show input byte grouping for legibility without changing semantics. Never silently switch to UTF-8 message mode, apply padding, truncate, hash or auto-derive a key.

The output area must show **all 11 observable states** (Round 0 initial AddRoundKey plus **round results 1–10**), with round tabs/selector and a persistent four-by-four *column-major* hexadecimal state; it must also show **K0–K10** in individually selectable four-by-four matrices. Each selection must be accessible without changing the input or running a new sample. The **final matrix equals Round 10 output**, and its bytes concatenate to a 32-hex-character ciphertext.

**Required evaluator workflow:** enter custom inputs → compute → select Round 0 and Round 1 → switch to Round 10 → inspect K0, K1 and K10 → display a chosen key’s 44-word derivation → compare to a known-answer vector → enter a different valid pair and repeat. The program must compute all states from inputs, not replay only canned values. No sign-in, internet, messaging or file encryption may be needed to complete this workflow.

**Definition:** When P0 is finished, an instructor can perform the entire specified Project 6 demonstration, offline after app resources load, on arbitrary valid AES-128 inputs, with visibly correct per-round outputs and separately displayed expanded round keys. Accounts, local file encryption and messaging are not required.

## 7.1 Educational AES engine behavior

AES-128 has a **128-bit key (16 bytes)**, a **128-bit block (16 bytes)**, **10 encryption rounds**, **44 expanded 32-bit words** grouped into **11 round keys**. Implement a **table-driven AES-128** conforming to FIPS 197. The confirmed assignment **does not say T-tables**. The required P0 approach is therefore a transparent 256-entry Rijndael **S-box lookup table** with explicit precomputed lookup table(s) for the finite-field products used by MixColumns (such as ×02 and ×03), plus an auditable round-constant table. Verify these tables rather than generating inconsistent or visually illustrative values. The inverse S-box and ×09/×0B/×0D/×0E lookup tables are P1 decryption enhancements, not stated P0 obligations.

**Instructor interpretation lock:** The cited words are exactly “using lookup tables,” not “using AES T-tables,” “using four fused 32-bit tables,” or “no loops.” If an instructor later supplies an explicit rule, update the academic ADR and tests; otherwise do not block delivery or silently replace the algorithm with an unstated T-table design.

Essential operations:

- `SubBytes`: use correct 256-entry S-box table (not an approximation or a visual-only mapping).
- `ShiftRows`: cyclically shift row `r` left by `r` byte positions; state mapping must remain column-major.
- `MixColumns`: correct multiplication in `GF(2^8)` with modulus `x^8 + x^4 + x^3 + x + 1` (`0x11B`); where table-driven multiplication is used, document tables and validate every entry/oracle.
- `AddRoundKey`: XOR corresponding 16 state/key bytes.
- Key expansion: 44 × 32-bit words. For each word index `i ≥ 4`, apply `RotWord`, `SubWord`, `Rcon` when `i mod 4 = 0`, then XOR with `w[i−4]`; otherwise XOR previous word with `w[i−4]`.

## 7.2 Correct operation order

```text
Initial:
  Parse plaintext block & master key (exactly 16 bytes each)
  Expand master key into K0...K10
  State ← plaintext XOR K0               # Round 0

Rounds 1..9:
  State ← SubBytes(State)
  State ← ShiftRows(State)
  State ← MixColumns(State)
  State ← AddRoundKey(State, K_round)
  Save every intermediate state and final result of this round

Round 10:
  State ← SubBytes(State)
  State ← ShiftRows(State)
  # No MixColumns in final round
  State ← AddRoundKey(State, K10)
  Save ciphertext and output matrix
```

No PKCS padding, UTF-8 text conversion, CBC/GCM mode, IV, or nonce belongs inside the **P0 single-block AES core**. Keep those separate for practical encryption.

## 7.3 Hex input contract

- Accept exactly 32 hexadecimal characters per input (optionally allow a paste-normalization step that removes whitespace, but always validate final length and reject other characters).
- Permit `a-f`/`A-F`; display normalized uppercase hex grouped by two digits where helpful.
- Do not silently truncate or pad short/long inputs.
- Show specific errors such as **“Plaintext must contain exactly 32 hexadecimal characters (16 bytes); received 30.”** and identify invalid character position when possible.
- Never hide the user's input because verification failed; preserve safe unsaved state.
- Make example vector and Reset control available; switching example back is explicit.

## 7.4 Column-major matrix contract

The AES state is an array of 16 bytes with:

```text
state[row][column] = inputBytes[(4 × column) + row]

For input hex 00 11 22 33 44 55 66 77 88 99 AA BB CC DD EE FF:

      C0  C1  C2  C3
R0    00  44  88  CC
R1    11  55  99  DD
R2    22  66  AA  EE
R3    33  77  BB  FF
```

This same mapping must be used consistently for plaintext display, intermediate states, round keys, final output, selected-byte indices, ShiftRows explanations, export formats and every screenshot. **Do not accidentally render the array row-major because it looks more natural.** Use a single shared mapping function and unit-test it.

## 7.5 Internal typed AES interfaces — proposed

```ts
export type AESRoundIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
export type AESStage =
  | 'Input'
  | 'SubBytes'
  | 'ShiftRows'
  | 'MixColumns'
  | 'AddRoundKey';

export interface AESWordDerivation {
  index: number;              // 0..43
  result: Uint8Array;         // exactly 4 bytes
  baseWordIndex?: number;
  previousWordIndex?: number;
  rotWord?: Uint8Array;
  subWord?: Uint8Array;
  rconWord?: Uint8Array;
  intermediateXor?: Uint8Array;
}

export interface AESRoundTrace {
  round: AESRoundIndex;
  input: Uint8Array;                // exactly 16 bytes
  afterSubBytes?: Uint8Array;      // rounds 1..10
  afterShiftRows?: Uint8Array;     // rounds 1..10
  afterMixColumns?: Uint8Array;    // rounds 1..9 only
  afterAddRoundKey: Uint8Array;    // rounds 0..10
  roundKey: Uint8Array;            // exactly 16 bytes
}

export interface AESEncryptionTrace {
  algorithm: 'AES-128';
  plaintext: Uint8Array;
  ciphertext: Uint8Array;
  expandedWords: AESWordDerivation[];     // 44
  roundKeys: Uint8Array[];               // 11 × 16 bytes
  rounds: AESRoundTrace[];               // 11 records including round 0
  stateLayout: 'column-major';
  source: 'computed';
}

export function encryptAES128WithTrace(
  plaintext: Uint8Array,
  key: Uint8Array
): AESEncryptionTrace;
```

Byte arrays returned by a trace must be **copies or immutable snapshots**. Do not return 11 references to a single mutable working array. Derivation objects should contain real computed intermediates; do not fabricate intermediate key expansion steps for presentation.

## 7.6 Core utility contracts

- `parseHex32(input, fieldName): Uint8Array` — strict, typed, descriptive errors.
- `bytesToHex(bytes): string` — uppercase, two digits per byte.
- `hexToStateMatrix(hex): string[][]` — 4 rows × 4 columns, correct index mapping.
- `stateMatrixToBytes(rows): Uint8Array` — round-trip precisely.
- `expandKey128(key): { words, roundKeys, derivations }`.
- `encryptAES128WithTrace(block, key): AESEncryptionTrace`.
- `hammingDistanceBits(a, b): number` — exact number of differing bits for equal-length byte arrays.
- `verifyKnownVector(actual, expected): VerificationResult` — independent expected data provided by fixture, not manufactured from the same function.

## 7.7 Reference vectors and independent oracle

**Known-answer vector A:**

```text
PLAINTEXT:          00112233445566778899AABBCCDDEEFF
KEY:                000102030405060708090A0B0C0D0E0F
EXPECTED CIPHERTEXT:69C4E0D86A7B0430D8CDB78070B4C55A
```

**Known-answer vector B:**

```text
PLAINTEXT:          00000000000000000000000000000000
KEY:                00000000000000000000000000000000
EXPECTED CIPHERTEXT:66E94BD4EF8A2C3B884CFA59CA342B2E
```

Treat these as published **expected** values until a test actually computes output and compares it. Add independently sourced AES-128 test data (NIST/FIPS/reference oracle) and randomized **single-block** differential tests using an independent crypto library/test harness. Check both ciphertext and all trace consistency invariants. Record the exact test commands/results in `TESTING.md`.

Security note: Testing the educational AES code does **not** make it suitable for encrypting confidential practical files; AES implementation is vulnerable to timing/cache/channel and key-handling mistakes. Practical crypto stays WebCrypto/platform-backed.

## 7.8 P0 UI: minimum fully functional routes

### `/explore` — functional minimal Lab

- The **central 4×4 state matrix** updates from real computation.
- Input editor permits exact 32-hex block and key; user can Run and Reset Reference.
- Show **initial key addition** and the ten round result states separately, with round selector 0–10.
- Select any stage in a round to see actual typed state (`MixColumns` **not present** in round 10).
- Selected-byte inspector identifies row/column, before and after values.
- On a limited P0 time budget, advanced animations may be simple and honest; full cinematic deep dives are P1. Accuracy takes precedence.
- Key expansion panel: `K0..K10` displayed separately with a 4×4 byte matrix. Every value computed from current key.
- Previous/next round, stage navigation, restart and clear reset behavior.
- An accessible static tabular view of values.

### `/showcase` — ready for course evaluation

- **Guided Presentation**: Assignment overview → inputs → initial AddRoundKey → rounds 1–10 → expanded keys → result → independent validation.
- **Free Testing**: custom hex inputs with immediate actual computation, all requirements visible and easily accessible.
- Separate **Expected** versus **Computed** fields for test vectors and computed outputs.
- If the instructor enters an arbitrary input not in known published fixtures, show computed result, not fake ‘independently verified’ status.
- No login, server, file encryption or messaging dependency.
- Local/offline after assets cached, or static served app without server calls.
- A clear evaluator guide explaining which control satisfies each requirement.

## 7.9 P0 file/task breakdown

| Task ID | Task | Tests/evidence | Completion criterion |
|---|---|---|---|
| P0-01 | Set up typed repo, CI lint/typecheck/test | Clean install, smoke test | Reproducible setup |
| P0-02 | Parse/format exactly 16-byte hex blocks | Boundary and invalid test cases | No truncation/padding |
| P0-03 | Implement S-box + ShiftRows | Operation unit vectors | Correct byte transformations |
| P0-04 | Implement MixColumns + finite-field tables | GF multiplication tests | Mathematically correct |
| P0-05 | Implement AddRoundKey | XOR tests | Correct state/key pairing |
| P0-06 | Implement 44-word key expansion | FIPS/reference key schedule tests | All 11 keys correct |
| P0-07 | Assemble initial + rounds 1–10 | Full trace/round tests | Final round no MixColumns |
| P0-08 | Build 4×4 matrix, round/stage selector, input forms | DOM/Playwright tests | All states inspectable |
| P0-09 | Build key gallery, selected word/key view | Component/functional tests | All K0–K10 visible |
| P0-10 | Build verification suite & reference UI | Independent vectors and randomized tests | Actual pass/fail accurate |
| P0-11 | Build Project Showcase guided/free modes | End-to-end instructor scenario | All ACAD clauses demonstrated |
| P0-12 | Produce P0 handoff and screenshots from actual app | Playwright screenshots and evaluator guide | No fake results; reviewer can replicate |

## 7.10 P0 exit gate — DO NOT START P1 BEFORE THIS

- [ ] Academic requirements ACAD-01…ACAD-07 demonstrated from a fresh application start.
- [ ] Both supplied known-answer vectors pass.
- [ ] Randomized comparison vs independent AES-128 single-block reference passes across configured seed set.
- [ ] 44 words/11 keys are correct, separate, and present for an arbitrary key.
- [ ] Matrix mapping and operation order are correct.
- [ ] Round 10 has no MixColumns UI step and no MixColumns trace field.
- [ ] Input errors preserve user-entered values and display specific messages.
- [ ] No user account or cloud connection is required.
- [ ] Unit, integration, Playwright tests, lint, typecheck and build pass.
- [ ] `docs/releases/p0-readiness.md` contains truthful evidence, screenshots, commands and remaining caveats.

---
# 8. P1 — Full visual learning, experimentation, and local cryptography

**Definition:** P1 turns a correct P0 academic demonstrator into the complete **HEXFIELD student product**, including a polished black interface, a substantive Academy, expressive and mathematically grounded visualization, advanced experiments, local authenticated encryption, guest package exchange and safe local storage. P1 must remain functional without accounts or hosted servers.

## 8.1 P1-A — Finalize the full design system and navigation

**Implementation requirements**:

1. Migrate the current winning HEXFIELD HTML design into maintainable, responsive components without replacing it with generic dashboard templates. The actual homepage is concise and goal-led, not a SaaS metrics screen.
2. Implement the near-black palette and limited citron accents. Define all tokens centrally; no repeated scattered hard-coded colors.
3. Make the Explore matrix and selected-byte inspector the signature interaction of the entire product. Visual identities across Learn/Experiment/Protect/Exchange should look related, but route-specific.
4. Implement top horizontal navigation, global search/command (`Ctrl/Cmd+K`), contextual Vault, preferences, Help, and mobile bottom/More navigation. Preserve deep-link state.
5. Implement reusable UI primitives: buttons, tabs, segmented controls, status indicators, toasts, dialogs, accordions, progress indicators, key/byte displays, byte matrix, file-drop zone, empty/loading/error/disabled states, keyboard focus indicators, and clear confirmation dialogs.
6. Implement first-use adaptive choice (Learn / Protect / Experiment). Tooltips are optional/deferrable and dismissible; users must never be blocked by a tour.
7. Add page-specific animation controls, reduced motion, high-contrast focus and semantic labels.
8. Support the optional **White** theme as a true designed alternate appearance, not an inversion of CSS colors. Black/Obsidian is the default and visual benchmark. Maintain only the two agreed appearance modes.
9. Render mock/advanced P2 features honestly: no active-looking Send/Create Link buttons that falsely report success before P2 is enabled.
10. Test with actual 360 px mobile, 768 px tablet, 1280 px laptop and wide desktop viewport. The state matrix remains understandable with no horizontal body overflow.

**Design review checklist:** Compare desktop/mobile screenshots to the actual HEXFIELD HTML and make positive improvements in spacing, hierarchy, density, typography and contextual help. Do not blindly copy prototype defects (e.g., unnecessary fake delivery statuses or missing backend). The reference HTML uses flat dark surfaces and restrained lime; preserve that spirit.

## 8.2 P1-B — Visual Lab: Watch / Explore / Deep Dive

Three modes are a **presentation preference over the same calculated trace**:

- **Watch:** animated guided demonstration. Play, pause, step, reverse, reset, speed; operation animations with real computed values.
- **Explore:** select round, stage, byte, word and column freely; contextual inspector updates immediately; learning context follows selection.
- **Deep Dive:** before/after and full mathematical derivations; byte-dependency highlights; accessible text/table equivalent; optional notes and copy-safe nonsecret examples.

### Lab component inventory

| Component | Functionality |
|---|---|
| Input strip/editor | Edit 32-character hex plaintext and key; examples; run; validate; reset |
| Main state matrix | 4×4 column-major bytes, selected byte, colored but text-labelled changes, keyboard arrows / Enter |
| Operation rail | Input, SubBytes, ShiftRows, MixColumns, AddRoundKey; dynamically omits MixColumns in final round |
| Round timeline | Initial Round 0 and Rounds 1–10, explicit selected round, previous/next buttons, optional overview |
| Contextual inspector | Before/after of selected byte and exact explanation for chosen stage |
| S-box lookup | 16×16 table with selected high/low nibble, input/output, true lookup value |
| ShiftRows animation | Rows move to correct positions with original/destination labels |
| MixColumns inspector | Four source bytes, four coefficients, field products and resulting XOR for selected output byte |
| AddRoundKey inspector | State input byte, round-key byte, eight binary tiles, XOR output and round key reference |
| Word/Key Schedule | 44-word derivation and gallery K0..K10, linked to selected round |
| Full trace/report | Inspect exact computed states; export with strict secret-redaction settings |
| Guide/explanation | Short text with optional mathematical expansion and lesson link |
| Playback | Start, pause, step backward/forward, replay, speed, reduced-motion mode |

### Selected-byte interaction acceptance

- Selecting `state[2][1]` highlights the correct row/column and updates the inspector without changing unrelated cells.
- In SubBytes, inspector shows actual S-box index/value; e.g., `00 → 63` for a relevant input.
- In ShiftRows, highlight original and target positions for the selected row, and explain that bytes are permuted rather than recalculated.
- In MixColumns, show the GF products and XOR for all contributors, not simply “mixing strengthens diffusion.”
- In AddRoundKey, show the corresponding round-key byte (educational key only), its XOR and resulting byte.
- The user can click a lesson link and return to the same experiment/round/stage/selected byte.
- If user enters new valid inputs, every displayed value must be recomputed; no stale reference values remain.
- During playback, controls remain accessible and focus isn't stolen. Reduced motion has identical information via instant state changes.

## 8.3 P1-C — Integrated Key Schedule Explorer

- Show **44 expanded words** `w[0]…w[43]` grouped into **11 16-byte round keys** `K0…K10`.
- Each round key has a 4×4 matrix, hex string, group of four words, and link to AES round using it.
- Selecting any word shows its exact origin, previous word, word four positions back, optional `RotWord`, `SubWord` and `Rcon`, then final XOR.
- Derivation for `i < 4` indicates **original master-key word**, not a fabricated transformed word.
- Allow copy of public reference key-derived values, but warn before copying a nonreference secret key. Do not persist entered keys.
- Toggle group-by-round, word-by-word, and selected-word explanation.
- Show the relation between **44 words** and **11 round keys**, with one clear mathematical summary.
- Ensure reference key schedule matches FIPS example and all new keys update upon changing input key.

## 8.4 P1-D — Learning Academy curriculum

**Pedagogical loop:** `Learn → Watch → Try → Review`. Each module has short concepts, one or more examples tied to the actual Lab, one interactive task, optional hint(s), a worked solution and a Review summary with a link to targeted remediation. The first Try exercise must be accessible without first reading a wall of text.

### Full module outlines

**Module 1 — AES Foundations**

- Learning outcomes: distinguish plaintext/ciphertext/key, explain symmetric-key basics, know 128-bit blocks and 128-bit keys, map a 16-byte sequence to a 4×4 state.
- Learn: hex digits and bytes, AES-128 scope, data/state terminology, column-major convention.
- Watch: 16-byte plaintext converts into four columns.
- Try: drag/keyboard-place 16 sample bytes in their correct matrix cells; label the byte at row 2/column 3.
- Review: 128-bit = 16 bytes; row/column mapping worked example.

**Module 2 — Mathematical Foundations**

- Learning outcomes: convert binary/hex, compute XOR, understand field multiplication concepts.
- Learn: binary bit positions, XOR truth table, `xtime`, `GF(2^8)` and reduction polynomial `0x11B`.
- Watch: XOR overlay and field multiplication example.
- Try: compute `0x5F XOR 0xD6 = 0x89`, then calculate `02 × 57` in AES field as a separate challenge.
- Review: state a procedure rather than memorized outputs; show bits and intermediate reductions.

**Module 3 — SubBytes**

- Outcomes: explain purpose of nonlinear substitution, perform S-box lookup, invert with inverse S-box conceptually.
- Learn: S-box as 16×16 lookup; high nibble selects row, low nibble column.
- Watch: selected byte maps through S-box with highlighted lookup.
- Try: select valid S-box entries (e.g. input `00` produces `63`), then complete a partially empty state after substitution.
- Review: common trap—wrong nibble order.

**Module 4 — ShiftRows**

- Outcomes: apply rotations of rows 0–3, distinguish byte changes from position changes.
- Learn: cyclic left shifts; state remains 4×4.
- Watch: each row translates to final position with correct origin/destination mapping.
- Try: drag correct row offsets, or use accessible non-drag ordered controls; confirm exact matrix.
- Review: trap—shifting columns or applying same offset to every row.

**Module 5 — MixColumns**

- Outcomes: explain diffusion, identify four contributors to an output byte, compute selected field products and XOR result.
- Learn: transformation matrix coefficients; `02`, `03`, and `01` multiplication; `xtime`.
- Watch: connect one output byte to four input bytes with coefficient labels.
- Try: calculate one output byte using supplied inputs, or assemble the coefficient row and compute the result.
- Review: common trap—ordinary decimal multiplication instead of GF field rules.

**Module 6 — AddRoundKey**

- Outcomes: understand bytewise XOR with corresponding key state; apply it to one byte or full state.
- Learn: why XOR is reversible, matching matrix indices.
- Watch: transparent key overlay and matching byte XOR.
- Try: calculate output bytes, identify which round key is used, spot wrong XOR result.
- Review: common trap—using adjacent key byte or treating XOR as addition.

**Module 7 — Key Expansion**

- Outcomes: derive a new word, use `RotWord`, `SubWord`, `Rcon`, and explain 44-word/11-round-key structure.
- Learn: four original 32-bit words, recurrence, every-fourth-word special handling.
- Watch: expansion of one reference word and its K group.
- Try: derive a word from prerequisite words and identify which transform applies.
- Review: common trap—using Rcon on every word or wrong word index.

**Module 8 — Complete AES-128**

- Outcomes: describe initial AddRoundKey, ten rounds, final-round exception and state trace.
- Learn: total round sequencing and key use.
- Watch: all round states with sequence markers.
- Try: reorder operation cards and locate an injected wrong intermediate value.
- Review: MixColumns is **omitted** from final round; initial AddRoundKey is not one of the normal full rounds.

**Module 9 — AES Decryption**

- Outcomes: reverse transformations, use inverse S-box/ShiftRows/MixColumns and reverse key sequence; validate decrypt(encrypt(block,key)) equals block.
- Learn: inverse transformations, round-key order, single-block decryption versus AEAD authenticated file decryption.
- Watch: step-by-step backward trace (P1 educational engine extension).
- Try: select correct inverse operator/round key at key steps, run a round-trip check.
- Review: do not confuse authentication checking in practical AES-GCM with AES block inverse operations.

**Optional advanced — Practical AES-GCM & Key Sharing**

- Outcomes: distinguish raw AES block cipher from authenticated mode, explain nonce/tag/AAD, identify limits of share links, recipient key wrapping and recovery.
- Try: choose safe sharing scenario, identify when message delivery is not proof of reading.

### Academy data model and progress

Track separately:

- **Lesson completion**: the student actually reaches the Review stage.
- **Concept mastery**: assessed correct application of topic-specific skill(s), not just playback.
- **Practice history**: attempts, hints used, missed skills, confidence/self-report optional.
- **Final mastery challenge**: multi-part assessment with an independently validated correct answer.

Persist these locally (guest) if opted into progress storage. Do not mix with private ciphertext/secret storage. When accounts arrive in P2, progress may sync only after user consent.

### Mastery challenge specification

A multi-part “From Key to Ciphertext” experience:

1. Correctly build a state from provided hex.
2. Derive one expanded word or explain correct recurrence.
3. Perform SubBytes and ShiftRows on selected bytes.
4. Compute at least one MixColumns byte with GF arithmetic.
5. Compute AddRoundKey XOR correctly.
6. Identify which operation is missing from Round 10.
7. Detect an intentionally wrong intermediate stage from a reference trace.
8. Verify an actual AES-128 ciphertext against published expected output.
9. Explain why an encrypted file's authentication must pass before plaintext is displayed.

**Suggested threshold:** 85% overall mastery, retakes allowed, targeted practice recommended rather than punitive rank/gamification. The precise rubric is **PROVISIONAL** until lesson content and scoring are tested. Avoid a single simple multiple-choice score as the only measure of competence. Accessible alternate interactions must be equivalent to drag-based exercises.

### Academy content-validation rules

- Every answer is authored and verified independently by unit tests or a secondary reference, especially GF arithmetic and round-key calculations.
- Exercise generators cannot accidentally omit the correct multiple-choice option.
- No ambiguous question with two equally valid answers.
- A hint should teach how to reason without simply revealing the full solution prematurely (except the explicit Show Solution action).
- Explanations remain accurate for **generated** examples, not only static vectors.
- Mark whether user response was correct, number of hints, and skill—not just whether they clicked Complete.

## 8.5 P1-E — Playground / Experimentation Studio

### Three experience modes

**Single Run:** Edit 16-byte plaintext and key; run; inspect all 11 round results, key schedule, 4×4 states; open selected stage in Lab. Allow safe export of ciphertext and explanation report.

**Compare:** Two executions displayed side by side; baseline and changed input. Edit either plaintext or key, or select two saved **nonsecret** experiments; synchronized round and stage selection. Highlight byte/bit differences, compute Hamming distance. Comparison should not silently reveal/stash secret keys.

**Avalanche:** Choose to flip **one selected plaintext bit OR one selected key bit**; generate second execution. Show exact number of differing bits in each comparable round stage and final ciphertext, not a guess or normalized animation. A chart uses actual computed values. Explain what the avalanche effect is and what one experiment cannot prove about security.

### Compare/avalanche math

- Bit index is `0..127`, with explicitly documented MSB/LSB convention.
- Ensure exactly one bit changes, and unchanged field remains identical.
- `hammingDistanceBits(stateA, stateB)` must be within `[0,128]` for each 16-byte state.
- Round 0, rounds 1–10 and final ciphertext are comparable; per-stage comparison only when same stage exists in both runs.
- If invalid input, do not update previous successful chart to claim results for the invalid run; show an error and identify previous run as stale.
- Chart axes: round labels and bit difference, with text/table equivalent; no invented random series.
- Users can export a redacted JSON/CSV/printable report; raw manual keys are excluded by default, and key-inclusive export requires an explicit warning and confirmation.

### Experiment workflows

- `Run A` → change one bit → `Run B` → compare states → jump to Lab with chosen round/stage → return to Experiment with both traces preserved.
- `Save Experiment` → review storage privacy → local-only save by default for safe public demos; if any secret input is present, require protected/explicit choice or save a redacted recipe.
- `Compare with reference` → known-answer expected ciphertext and independent test status; separate from an informal avalanche comparison.

## 8.6 P1-F — Verification & Reproducibility Center

Create a dedicated but integrated verification experience accessible from Explore, Experiment and Showcase:

- Known-answer vector library (named fixture, plaintext, key, expected ciphertext, source).
- Result table: input, expected final ciphertext, computed output, pass/fail, time and implementation identifier.
- Round/stage first mismatch **only when independently sourced intermediate expected states exist**. Otherwise say “Intermediate reference unavailable; final ciphertext only verified.”
- Round-key comparison when public reference schedule is available.
- Additional cross-check with platform crypto (where testable) but ensure that using the educational AES code twice is not called independent verification.
- Export report includes engine version, fixture/source, state layout, input representation, round trace, calculated result, expected result and exact validation status. Default redacts keys and any sensitive data that user has not opted to include.
- Introduce regression snapshot names and fixture versions so reproducible results do not depend on random UI state.

## 8.7 P1-G — Local authenticated encryption (real user files)

The practical flow **must use WebCrypto AES-128-GCM**, not the educational lookup-table AES engine. P1 supports text, a single file, batch individual packages, and a combined encrypted package. Browser support requires a secure context (`HTTPS` or an equivalent allowed local secure context).

### Sender workflow — common

1. Choose **Encrypt → Text / File / Batch**.
2. Enter/pick content with clear size and count limits, preserve original bytes and MIME only within encrypted manifest where practical.
3. Choose a **key access strategy**: default generated fresh random 128-bit AES content key with manual-safe handoff; manual 32-hex AES key if explicitly selected; password-derived unlock with salt/KDF parameters; P2 registered-recipient wrapping later.
4. Confirm privacy boundaries (local-only, no upload, no plaintext retained).
5. Encrypt with a secure fresh nonce and **AAD binding** to the authenticated package header, using authenticated GCM.
6. Display clear success only after the cryptographic operation completes and a package has been built.
7. Offer download (`.aesx`), optional protected local save, and instructions for separately sharing the required secret or protected recipient access. Never put the key/password inside the downloaded package.
8. For key generated in-memory, present/copy it only when necessary, warn that losing the key may make the file unrecoverable, and clear it from UI state when closing/resetting. Clipboard is user-triggered only, with privacy warning; never copy automatically.

### Receiver workflow

1. Import `.aesx` from file picker or drag/drop.
2. Parse only limited **safe, public, nonsecret envelope metadata** before decryption; validate magic bytes/version/suite/header length/claimed content sizes.
3. Choose matching key/password/authorized recipient unlock method. Do not guess one mode if explicit package descriptor says otherwise.
4. Authenticate and decrypt. On failure, show a generic integrity/secret error and **no plaintext**.
5. Only after successful authentication parse the protected manifest and reveal filenames/MIME. Offer opt-in safe preview for trusted types and exact-byte downloads.
6. Sanitize all filenames and reject traversal paths / NUL / control chars. Do not automatically render untrusted active HTML or scripts from decrypted files.
7. Respect cancellation and memory limits; on interruption do not leave a misleading ready status.

### Batch behavior

| Mode | Behavior | Specific UX |
|---|---|---|
| One file | One `.aesx` package; straightforward generated/manual/password unlock | Single-step flow |
| Multiple separate | Independent `.aesx` packages per file with distinct content keys/nonces, a queue and per-file states | Progress, cancel failed item/retry where safe |
| Combined bundle | One authenticated package with protected internal manifest of multiple entries, all bounded/sanitized | File selection list, count/total sizes, restoration selectors |
| P2 share after encrypt | Protected local ciphertext submitted to hosted link or registered recipient with reviewed key access | Explicit upload consent and destination |

**Provisional caps:** Start with **25 MiB per selected file** and a tested **batch-total cap** (for instance 100 MiB only if measured memory supports it). The current HTML prototype's 5 MB demo limit is a prototype safety bound, not a final promise. Adopt streaming/chunking only through a protocol-reviewed design. All caps and progress bars must reflect actual constraints and progress.

## 8.8 P1-H — Adaptive Key Center

A single unified Key Center for manually entered educational AES keys, generated practical content keys and eventual P2 recipient identities. Avoid making users think a 32-hex teaching key is automatically a secure user identity key.

| Key category | Creation/access | Default storage | Visible status |
|---|---|---|---|
| Educational AES key | User input or example vector; arbitrary 128-bit hex | Ephemeral memory by default | `Demo key` / `User-supplied input` |
| Practical content key | Cryptographically secure random 128-bit key or explicitly selected manual key | Volatile, or wrapped/encrypted when user opts in | `Generated locally`, `Manual`, `Protected` |
| Password unlock | Salted versioned KDF → key-encryption key (see protocol ADR) | Password never stored | `Password protected`; security guidance |
| Recipient identity/device key | P2 approved E2EE protocol/key material | Protected device storage, private keys never server-readable | `Unverified`, `Verified`, `Changed`, `Revoked` |
| Recovery/backup key | P2 user-authorized protected backup strategy | As specified by reviewed recovery ADR | `Backup exists`, `Unavailable`, `Requires secret` |

Key Center actions: generate, import/enter, display on deliberate reveal, copy with warning, organize safe labels/fingerprints, rotate/revoke appropriate keys, display usage/access context, inspect recipients, and securely export recovery material only through approved workflows. Do not offer an unsafe “export all plaintext keys” shortcut. Local persistence of *unwrapped* keys is off by default.

## 8.9 P1-I — Crypto Vault and history

### Local categories

- **Experiments:** reference vectors, saved comparison recipes, redacted trace reports, timestamps and settings.
- **Encrypted packages:** user-selected stored ciphertext `.aesx`; do not save original plaintext.
- **History:** safe activity summaries without plaintext, raw keys, decrypted filenames or message content.
- **Learning progress:** kept in Academy namespace but discoverable through Vault utility when appropriate.
- **Key Center links:** settings/labels for protected keys, not a plaintext key dump.

### Required controls

Search by public safe label, type, date and storage status; filter `Local only` versus eventual `Encrypted & synced`; explicit save action, rename safe labels, export, remove, clear local data with confirmation and understand permanent loss. No network upload until P2 and opt-in.

If using IndexedDB, version schemas and test migrations. Do not persist browser `Blob` URLs or temporary object URLs as durable records. No user plaintext/password/raw key material in localStorage, sessionStorage, service worker cache or analytics events by default. If protected recovery is offered later, document what wrapping keys protect stored ciphertext and what happens if those wrapping keys are lost.

## 8.10 P1-J — Offline-first education and local workflows

- Bundle/static-cache needed app shell, validated lesson content, diagram assets and nonsecret public test fixtures when supported; clearly indicate when offline readiness is established.
- AES Lab, Academy, Playground and local encrypted-file workflows work without network after app resources are available.
- Guest use requires **no signup**. Optional local progress persists with user consent.
- Connectivity indicator shows `Online`, `Offline`, `Sync paused`, and `Not configured` correctly.
- No “sync when reconnected” queue for records that never opted into cloud sync.
- Test fresh offline launch after installation/cache, refresh while offline, resource-version update and cache eviction cases. Do not promise PWA installation on unsupported browsers.
- P2 messaging, hosted link creation, recipient lookup and cloud sync clearly require connectivity.

## 8.11 P1-K — Help, accessibility and privacy experience

- Command palette finds screens, concepts and actions with keyboard/touch support. It should not index actual private plaintext in a server service.
- Contextual **Explain this** opens short progressive explanations linked to exact Lab state/operation or workflow step.
- Help Center covers hex formats, how the matrix is ordered, AES-vs-GCM distinction, safe key sharing, lost-key caveats, invalid package issues and offline capability.
- Error experiences tell the user what failed and what they can do next; don't invent successful actions.
- Settings allow appearance (Obsidian default / optional White), reduced motion, playback speed, educational difficulty where appropriate, optional local history and data deletion.
- Any UI that renders decrypted rich content must sanitize or sandbox, or offer download instead of unsafe inline execution.

## 8.12 P1-Done gate

- [ ] P0 remains fully passing.
- [ ] Dark HEXFIELD UI faithfully preserves the selected creative direction without a fixed left sidebar.
- [ ] Full Lab interaction is backed by real computed values; animated and reduced-motion modes agree.
- [ ] Nine Academy modules include working Learn/Watch/Try/Review stages and validated answers.
- [ ] Mastery practice and challenge are measurable; feedback is specific.
- [ ] Playground Single/Compare/Avalanche computes real synchronized results.
- [ ] AES-GCM text/file/batch encryption and `.aesx` decryption survive independent round trips and tamper tests.
- [ ] Secret key never appears inside an unprotected package or ordinary exported report.
- [ ] Guest receiver can authenticate and restore without signup.
- [ ] Vault stores nothing sensitive by default; local-only privacy is demonstrably respected.
- [ ] Offline lab and local crypto work after resources are cached.
- [ ] Responsive visual QA at planned breakpoints; keyboard and automated accessibility tests pass.
- [ ] All visible actions either work or have an honest phase label. No fake success states.
- [ ] P1 release report includes security limitations, package format, tests and exact browser support.

---
# 9. P2 — Identity, encrypted messaging, hosting, and cloud

**Definition:** P2 delivers the connected product while preserving the offline, guest-accessible P0/P1 experiences. It is not just UI integration: it includes real accounts, key lifecycle, ciphertext delivery, device authorization, group membership changes, hosted links, protected cloud records, synchronization, notifications, lifecycle observability and threat-model-driven security validation.

**Nonnegotiable security policy:** Never ship a **custom home-grown E2EE messaging protocol** merely to complete a feature checklist. Use an established, maintained, security-reviewed protocol/library or explicitly stop behind a security gate and present P2 as experimental. RFC 9180 (HPKE) may inform per-recipient key encapsulation, and RFC 9420 (MLS) covers group key agreement, but integrating cryptographic primitives is not equivalent to a complete secure messaging system. Device enrollment, sender authentication, replay defense, history access, key updates, backup and server-equivocation assumptions must all be addressed.

## 9.1 P2-A — Backend and deployment foundation

### Services needed

- Public HTTPS web app (same P0/P1 user experiences remain usable without login).
- Auth/account service with passkeys where supported, explicit fallback and recovery.
- Authenticated API to manage ciphertext metadata, device keys, contact references, conversation/group membership, encrypted file storage, links, account settings and notifications.
- Private object storage for encrypted packages and encrypted attachments. Access through authorized, short-lived scoped uploads/downloads.
- PostgreSQL schema migrations, backups of encrypted records/metadata, and operational monitoring.
- Real-time transport for ciphertext message delivery notifications and membership/key-change events; reconnect/retry semantics.
- Clearly documented security/abuse controls (rate limits, quotas, access-control checks, safe email flows, audit logging without content).

### API boundaries

**Server may:** authenticate users; authorize access to encrypted objects; store ciphertext; store public identity keys, opaque wrapped key envelopes, membership snapshots, limited routing/device/transfer metadata, and minimal operational logs; issue expiring access tokens for ciphertext objects.

**Server must not ordinarily:** receive plaintext content or decrypted filenames; hold usable unwrapped per-file/message content keys or client identity private keys; perform silent server-side content search of plaintext; 'recover' ciphertext via secret escrow hidden from user; log keys or plaintext; claim to verify a human read content.

### Session/security requirements

- Secure cookie/session approach with `HttpOnly`, `Secure` and appropriate SameSite/CSRF protection; rotate sessions and permit user-initiated session termination.
- Passkey/WebAuthn authentication on supported clients, with phishing-resistant primary flow; clearly defined fallback where unavailable.
- Correct email verification/recovery and anti-enumeration design; optional MFA according to the account strategy.
- Role checks and object ownership on **every** resource request, not merely in the frontend. Direct URLs must not permit cross-account access.
- Log administrative/security events only with necessary metadata, avoiding content keys, ciphertext previews and verbose recipient details.
- Rate limits, anti-abuse and quotas on login, messages, attachments, link creation and downloads. Use bounded paginated endpoints.

## 9.2 P2-B — User identity versus cryptographic identity

**Distinct concepts in the UI and protocol:**

1. **Account identity:** authenticated account/session (e.g. a passkey sign-in).
2. **Cryptographic device identity:** a public/private key pair associated with a particular authorized device, protected client-side.
3. **Recipient trust state:** user's decision to verify the cryptographic fingerprint/safety identifier of the recipient, ideally via out-of-band comparison.
4. **Content authenticity/integrity:** authenticated encryption and, depending on chosen protocol, sender/message binding.
5. **Delivery/read states:** service and client acknowledgments, not proof of successful human reading.

These must never be expressed as one ambiguous green ‘Secure’ badge. Suggested states:

```text
Recipient identity:  UNVERIFIED | VERIFIED | CHANGED | REVOKED
Device status:       NEW | APPROVAL_PENDING | ACTIVE | REVOKED
Message state:       QUEUED | SERVICE_ACCEPTED | CLIENT_DELIVERED | READ_REPORTED | FAILED
Backup state:        NOT_CONFIGURED | PROTECTED_BACKUP_AVAILABLE | UNRECOVERABLE
```

**Key change UI:** Interrupt sending confidential content to recipients whose identity fingerprints have changed until user deliberately reviews the change. Provide both a simple explanation and deeper trust details. A fingerprint match on one device does not automatically authenticate every other device.

## 9.3 P2-C — Device management and private key custody

- Device enrollment is explicit and tied to an authenticated account session and cryptographic protocol (including authorized key publication).
- Show device list with human-readable device label, last active time, approval status, key fingerprint and a safe revoke action.
- When adding a device, explain that **signing in alone might not restore access to older encrypted conversations or Vault objects**. Restoring keys may need authenticated device handover or a protected backup.
- Revocation stops future protocol/server access when enforced; cannot remotely erase files already downloaded, screenshots, or previously decrypted plaintext.
- Protected recovery is opt-in, distinctly labeled from password/passkey account recovery. Require user-held recovery secret or trusted-device process; server-side escrow/secret knowledge must not be introduced silently.
- Device-local private keys should be nonextractable where supported, but analyze backup/cross-device flows; avoid promises that unsupported device APIs fulfill.
- No silent registration of unexpected new cryptographic identities when a user signs into a new browser.

## 9.4 P2-D — Direct encrypted Messenger

### Required capabilities

- Find/add contacts or address verified recipients by account identifier; privacy-conscious discovery and block/report controls.
- One-to-one conversations with message list, composer, local drafts (safe defaults), timestamps, send/retry states, plaintext search **on client only**, encrypted attachments, replies, reactions, edited markers, deletion and optional disappearing timers.
- A selected-message educational **Cryptographic Inspector** explains data fields, authenticated encryption, nonce/tag/AAD and recipient key access **without exposing keys** or claiming the Lab is the internal GCM trace.
- Optional delivered/read receipts, with recipients able to disable read receipts. Default privacy-conscious; no plaintext notification previews unless explicitly enabled and technically supportable.
- Secure message metadata binding: conversation ID, sender device, sequence/message ID, version, key epoch and content type should be authenticated or protocol-protected as required.
- Anti-replay/deduplication, consistent causal ordering policy, encrypted attachment manifest linkage and robust reconnect/resend behavior.
- Search among locally decrypted accessible messages if the client intentionally keeps them in encrypted/purpose-specific local storage; **no server-side plaintext index**.

### Messaging security gates

- Select a **maintained, reviewed E2EE messaging protocol implementation** with clear one-to-one and group treatment. Do not implement a 'signal-like' ratchet from scratch on a deadline.
- Document authentication, forward secrecy/post-compromise security claims *only if truly supported*, and key rotation/identity semantics.
- Demonstrate two distinct authorized clients can send/decrypt, while backend logs and database contain no plaintext.
- Prove account/device change behavior; unverified and changed recipient identity flows.
- Key backup/recovery and multi-device coverage are consistent with cryptographic protocol choice.
- Validate message replay, ordering, resend, tampering, malicious client, offline reconnect, device revoke, forced key change and group membership tests.

### Rich message controls semantics

| Feature | UX requirement | Security/technical caveat |
|---|---|---|
| Reply | Quote/refer to selected message in conversation | Avoid leaking original private content into unencrypted metadata |
| Reaction | Lightweight emoji attached to message | Encrypt reaction payload or appropriately protect it |
| Edit | “Edited” marker and consistent update semantics | Define cryptographic history: prior copies may exist |
| Delete for me | Clear local records; revoke local references | Does not delete other people's copies |
| Delete for everyone | Best-effort deletion request where protocol supports it | Cannot guarantee other clients actually erase content |
| Disappearing messages | User-configurable TTL | Cannot prevent screenshots, backups or external copies |
| Read receipt | Client reported opening when enabled | Not proof a person read or understood it |
| Attachment | Client encrypts file and securely grants authorized access | Authenticated download and byte-for-byte restore required |
| Inspector | Educational information with plain labels | Never display identity private keys, plaintext key-wrap secrets or fabricated traces |

## 9.5 P2-E — Group messaging

- Create group, name, configure optional protected avatar, invite/add/remove members, display accurate membership and device safety state.
- Apply the chosen vetted group E2EE/key agreement protocol (MLS is the relevant standard to evaluate) rather than a naive shared static AES key.
- New members do **not** automatically receive previously encrypted history by default. Any user-authorized history transfer is separate, explicit and compatible with protocol.
- On removal, future sender encryption access changes via secure group state update. Previously received copies cannot be recalled.
- Group membership/security events visible in conversation context, with explicit epoch/history boundary.
- Handle simultaneous membership changes, delayed/offline clients, conflicting epochs, message ordering and redelivery correctly under protocol rules.
- Group attachments inherit authorized recipient constraints and have consistent key lifecycle.
- Set **PROVISIONAL** first-launch group size (e.g. up to 20 or 50 members), then load-test and review actual protocol performance.

## 9.6 P2-F — Universal Share and hosted Secure Link Manager

### Three sharing methods in one flow

1. **Portable package:** download encrypted `.aesx`, send externally; recipient can decrypt as guest with separately obtained key/password.
2. **Hosted secure link:** upload ciphertext package to HEXFIELD, issue an expiring/revocable authorized ciphertext retrieval link, keep decryption secret separate. Recipients don't need registration for allowed public-link retrieval, subject to the explicit link policy.
3. **Registered-recipient delivery:** use approved recipient-specific protected content key envelope and authenticated account/device routing; can be initiated from Protect or Messenger.

### Hosted-link options

| Parameter | V1 UX default / selection | Truthful guarantee |
|---|---|---|
| Expiration | 24 h, 7 days (default), 30 days | Stops future hosted retrieval after expiry; not already downloaded data |
| Revocation | Sender may revoke | Revokes future access to hosted resource; cannot erase copies |
| Download limit | Optional unlimited, 1, 5, 10 | Server counts successful authorized ciphertext retrievals; copies still possible |
| Access history | Sender may review minimal events | Server-observed link use, not proof of decryption or reading |
| Password/key requirement | Always separate from hosted link unless protected recipient wrapping applies | Link alone cannot decrypt ciphertext |
| Filename preview | Hidden until authorized decryption | Avoid public plaintext metadata leakage |
| Link token | Strong random opaque identifier | Must not be a decryption key or embed secret key material |

Consider one-time access and rate limiting carefully: HTTP range downloads, retries and interrupted transfers make 'exactly one download' semantics complicated. Define the countable event (successful full retrieval vs token redemption) in an ADR and accurately explain its limitations in UI. Revoke tokens server-side; avoid storing raw bearer link secrets in logs or analytics. Referrer policy must prevent cross-site token leaks. Use only minimal access logs with approved retention.

## 9.7 P2-G — Encrypted cloud Vault and synchronization

- Account owners can opt in **by category** to synchronize protected ciphertext packages, selected educational experiment recipes, and lesson progress. No blanket ‘sync everything’ default.
- **Local only / Encrypted & synced / Pending / Conflict / Error** statuses visible on every relevant record.
- Content that includes sensitive plaintext or manual keys must be encrypted client-side before upload, with properly protected key access; never silently sync unwrapped secrets.
- Explicit protected backup is separate from ordinary sync. Explain whether synced ciphertext is decryptable on a newly added device and what recovery secret is required.
- Use server-generated or transactional revision/ETag-based optimistic concurrency; never apply last-writer-wins to sensitive data without a recoverable version.
- On conflict: display **keep both** (safe default), use local, use cloud, or compare compatible metadata; preserve previous revisions for a bounded, disclosed retention window.
- Guest-to-account migration: user selects eligible records, reviews what will be uploaded, and explicitly approves; not automatic.
- Deletion should clearly differentiate **remove this device's local record**, **delete hosted ciphertext**, **revoke hosted link**, and **request recipient deletion** (not guaranteed).

## 9.8 P2-H — Notifications & Activity Center

- Quiet by default; grouped notification categories: encrypted messages, received attachments, link access/revocation, sync conflicts, account/key safety events and optional learning milestones.
- Important security warnings shown contextually even if optional notifications are off.
- No private message-body, filename or secret key preview in push/system notifications by default.
- Per-user preferences for type, surface and content preview. On privacy-sensitive devices, even a sender name may be too revealing; provide generic mode.
- Notifications are **metadata**, not cryptographic proof. Show `Queued`, `Accepted`, `Delivered`, optional `Read reported` correctly.
- On offline reconnect, reconcile without sending duplicate notifications for the same event.
- Access/activity history uses minimum necessary metadata, predictable retention and deletion controls.

## 9.9 P2-I — Account & Privacy Center

Screens/panels:

- Account overview; verified email/passkey status; profile preferences.
- Active sessions; trusted/recognized devices; revoke all other sessions; verify new device.
- Recipient identity verification and changed-key history.
- Recovery options and protected key backup status; clear warning when data may be unrecoverable.
- Privacy toggles: local history, cloud sync by category, notifications/preview, optional read receipts, analytics/telemetry choices.
- Data export and deletion controls; transparent distinctions between ciphertext records and messages already received by others.
- Offline state and storage usage; app/browser support and safe local-data clearing.

Do not put private keys in ordinary account export. Deleting an account requires a clearly specified cleanup/deletion/revocation policy and realistic third-party/recipient-copy limitations. Make a privacy notice and user terms only when content accurately describes the deployed architecture.

## 9.10 P2-J — Backend nonfunctional requirements

- **Authorization:** every object, link, group membership, device and session request enforced server-side; defend against IDOR, overbroad object store grants and enumeration.
- **Resource exhaustion:** limits for upload size, ciphertext counts, conversation rate, groups, device registration, link creation and verification attempts.
- **Data minimization:** metadata retained only as needed for account routing, abuse prevention and user-visible history. Do not claim fully metadata-free E2EE.
- **Abuse/reporting:** blocking, safe reporting and anti-spam measures mindful that server cannot inspect encrypted plaintext without user explicitly disclosing reported content.
- **Availability:** pagination, exponential retries, idempotency keys for message sends, signed object access, health checks, backups and disaster recovery.
- **Resilience:** offline queue with message state clarity; no false successful sends; durable ciphertext delivery deduplication.
- **Incident readiness:** key-compromise procedure, safe device revoke, package-format security update handling, logging without secrets, security contact process.
- **CSP/XSS isolation:** one XSS bug can compromise the effective privacy of a browser E2EE application; strict content handling is a release gate.
- **Cryptographic library updates:** documented update review, interoperability vectors, key migration planning and independent audit before strong production claims.

## 9.11 P2 task breakdown

| Task ID | Deliverable | Required evidence |
|---|---|---|
| P2-01 | Threat model + E2EE/identity/recovery ADRs reviewed | Documented threats, choices, risks, approval |
| P2-02 | Backend + database + ciphertext blob service | Migrations, auth, signed access, negative authorization tests |
| P2-03 | Passkey/account/fallback authentication | Browser sign-in tests, session revoke, enumeration defenses |
| P2-04 | Device identities and verification | Two-device tests, changed fingerprint warnings, revoke |
| P2-05 | Reviewed 1:1 messaging protocol integration | Two-client ciphertext send/decrypt, tamper/replay tests |
| P2-06 | Messenger UI complete with safe lifecycle actions | Reply/edit/delete/attachments/read preference E2E |
| P2-07 | Approved group protocol integration | Add/remove/epoch/offline-member tests |
| P2-08 | Hosted encrypted file links | Expiry/revoke/limit/access history tests |
| P2-09 | Protected cloud Vault + optional sync | Opt-in/no-upload tests, conflict keep-both, recovery |
| P2-10 | Notifications, receipts, security alerts | No plaintext leak tests, status correctness |
| P2-11 | Account/session/key recovery/privacy center | Lost-key and new-device scenarios, deletion |
| P2-12 | Security hardening and deployment | ASVS review, CSP/XSS, abuse limits, backups, audit |
| P2-13 | Full multi-device browser E2E and public readiness | Deployment smoke, test artifacts, independent review |

## 9.12 P2 exit gate

- [ ] User-approved threat model and protocol/library choice; protocol owner identified.
- [ ] Independent or qualified security review has evaluated the actual E2EE system and deployment architecture prior to strong security claims.
- [ ] Client-side encryption truly prevents ordinary server access to unwrapped keys/plaintext under the documented trust assumptions.
- [ ] End-to-end two-account/two-device direct and group tests pass, including identity change and member removal.
- [ ] Encrypted attachments, hosted link expiry/revocation and unauthorized retrieval tests pass.
- [ ] New device and lost-key recovery cannot silently bypass encryption.
- [ ] Opt-in cloud sync, conflict resolution and guest migration obey privacy defaults.
- [ ] Read/delivered statuses are accurate and only claim observed events.
- [ ] Authentication, rate limiting, CSP, logs, RBAC and storage ACL tests pass.
- [ ] Incident plan, threat model and cryptographic limitations are documented.
- [ ] P0 and P1 remain passing after connected features are introduced.

---
# 10. Detailed workflows and screen contracts

This section is the **screen-by-screen contract** for Codex. Each page must have a defined purpose, data/actions, states, deep links and completion evidence. Do not build 17 unrelated components that duplicate the same feature; reuse one stateful domain service and share contextual UI pieces.

## 10.1 Shared shell

| Item | Required behavior | Interaction/edge cases |
|---|---|---|
| Top bar | HEXFIELD wordmark, major destinations, search, contextual utilities | Screen-reader labels; current route; no fixed side nav |
| Mobile navigation | Reach all tools through bottom nav and labelled More | Handle safe-area inset, keyboard overlay, 320–390 px devices |
| Command palette | Search routes, lessons, transformations, actions | Ctrl/Cmd+K, Esc, keyboard focus, empty results |
| Connectivity status | Accurate online/offline and optional sync indicator | Offline after first asset load; P2 service outage distinct from offline |
| Toast/activity | Precise success/error state | Accessible live regions; never expose secrets |
| Breadcrumb/context | Relevant for Lab round, Academy lesson, Vault item | Deep-link preservation and back button |
| Theme preference | Default Obsidian; optional White | Native controls remain legible; no flashes of unreadable theme |
| Reduced motion | System preference plus user override | Lab explanation usable with no animation |
| Help | Task-specific guidance and source links | No modal trap / obscure exit; Esc closes overlays |
| Guest/account | No P0/P1 login wall | P2 prompts only when needed; guest data migration explicit |

## 10.2 Home / Welcome

**Goal:** A clear first action rather than a generic KPI dashboard.

- New guest sees **Explore AES**, **Start learning**, **Protect a file**, and **Open Project Showcase** as clear entry points.
- Returning local student may see resume lesson, recent saved safe experiment, and one task-led suggestion. Do not reveal filename/key/body in a public recent-items area by default.
- Logged-in P2 user may see unread encrypted-message count, sync conflict and protected recent work, respecting notification privacy settings.
- Welcome/tutorial is optional, dismissible and replayable from Help. Offer quick one-sentence guidance at the relevant control rather than full-screen onboarding.
- Empty history stays useful and inviting; no fabricated completion progress or fake conversation data in production.
- Show accurate phase availability in environments where P2 is unconfigured.

## 10.3 Explore Lab

**Goal:** single source of truth for educational AES computation. Primary actions: **Run**, **Select Round**, **Select Stage**, **Select Byte**, **Play**, **Explain**, **Key Schedule**, **Verify**, **Open Playground**, **Save redacted reference experiment**.

**Must display:** 4×4 state, round operation ribbon, selected byte, before/after, contextual transformation-specific computation, current round key (educational), clear hex input editor and status. When source input changes, all derived outputs are recomputed or clearly marked stale. Round 0 shows only input/initial AddRoundKey semantics, not fake SubBytes.

**Complex states:** invalid hex, custom vector, verified known reference, computation error, manually changed key, final round, offline, reduced motion, state export, nonreference secret input.

## 10.4 Learn / Academy

**Goal:** convert passive AES viewing into assessable understanding. Primary actions: choose module, Learn, Watch same concept in Lab, Try problem, hint, submit, Review, retry missed skills, mastery challenge.

**Must display:** module list/sequence, prerequisite/milestone when relevant, skill progress distinct from completion, correct specific feedback, deep math optional. Module content must match `docs/academy/curriculum.md`; generated exercise and correct-answer code must be tested. Clicking into Lab preserves lesson return context.

**Complex states:** first lesson, partially completed, incorrectly answered, used hint, mastery not yet achieved, review available, no local storage permission, completion after sync conflict.

## 10.5 Experiment / Playground

**Goal:** provide exact AES computational experimentation rather than toy sliders. Primary actions: Run Single, Compare A/B, flip plaintext/key bit, sync round and stage, chart Hamming distances, open Lab, verify, export report.

**Must display:** both exact input blocks/keys for teaching contexts (guard real secrets), clear flip target and index, computed output A/B, 128-bit Hamming-distances by round, final difference, labeled reference-vs-computed status. No chart unless real comparison exists.

**Complex states:** unchanged A/B (zero bit difference), bit 0 versus bit 127, key flip versus plaintext flip, invalid hex, secret-containing report, saved experiment conflict.

## 10.6 Protect / Encryption Workspace

**Goal:** safely perform real local cryptographic operations without making beginner UI intimidating. Primary actions: Encrypt Text, Encrypt File, Encrypt Batch, Decrypt/Receive, view key strategy, download package, saved ciphertext, Share.

**Must display:** task choice, file name/size in private local UI only, key access method and key-loss consequences, explicit encryption step, success/failure status and safe next action. Advanced key properties and package diagnostics are hidden until requested.

**Complex states:** WebCrypto unavailable, no secure context, cancel, invalid manual key, weak password guidance, unsupported file size, OOM/worker error, file count exceeded, no secret, authentication failure, incompatible `.aesx` version, reselect file, interrupted transfer.

## 10.7 Receive Center

**Goal:** let an unauthenticated guest safely open a supported external package. Primary actions: import, safe header preview, choose unlock method, authenticate/decrypt, optionally preview safe content, download original bytes, explain issue.

**Must display:** package public version/suite only until authentication; correct post-auth filename and MIME; user-facing key/password method; no plaintext before verified GCM auth. For batch bundle, show protected list of files after authentication.

**Complex states:** corrupt header, unknown suite, mismatched KDF, invalid nonce, wrong password/tamper ambiguity, truncated ciphertext, malicious filename/path, large decompression/unbounded memory; blank preview if not authenticated.

## 10.8 Key Center

**Goal:** clarify **content key**, **manual AES key**, **password unlock** and **recipient identity** with contextual language. Primary actions: generate, input, copy deliberately, hide/reveal, store safely if opt-in, select recipient, inspect fingerprint, revoke/rotate where appropriate.

**Must display:** separate educational and practical key contexts; key creation/access status; never accidentally auto-fill a teacher's demo key as a real file secret. P2 identity key changes require explicit warnings.

## 10.9 Crypto Vault

**Goal:** organize opt-in safe history and ciphertext rather than silently collect private material. Primary actions: search, filter type/date/storage, open encrypted package, inspect/redact experiment, export, delete, link manager, sync/resolution (P2).

**Must display:** storage badges (`Not saved`, `Local`, `Encrypted cloud`, `Pending`, `Conflict`), record size/type, safe labels, meaningful empty state and deletion semantics. Plaintext key/private-body storage is never assumed merely because item is in Vault.

## 10.10 Exchange / Messenger

**Goal:** familiar private communication with cryptographic visibility only on demand. Primary actions: choose contact/group, send encrypted message, attach file, reply/react/edit/delete, search local accessible content, review identity, inspect encryption, read receipt preference.

**Must display:** contact/group identity trust state, messages and status, optional attachment previews after decryption, contextual inspector, no decorative green 'fully secure' indicator without proof. Encryption/authentication and recipient trust are separate.

**Complex states:** not signed in, no approved device, recipient identity changed, pending offline message, service accepted but not delivered, rejected/failed send, member removed, new group epoch, unrecognized device, expired content, deleted remote copy not guaranteed.

## 10.11 Project Showcase

**Goal:** score full marks for the actual Project 6 functionality by making it instantly inspectable. Primary actions: Guided Presentation, Free Testing, load reference vector, edit plaintext/key, execute, switch round/key, verify.

**Must display:** requirement checklist, correct hex input fields, each round result, each expanded round key, final ciphertext and 4×4 matrix. Any printed/screenshot evidence must come from actual computation. Avoid P2 calls.

**Complex states:** invalid hex, arbitrary custom input, known-answer vector pass, known-answer vector fail, offline evaluator, round 10 exception, initial round distinct.

## 10.12 Secure Share / Link Manager

**Goal:** select delivery method and manage hosted ciphertext access. Local packages P1; links/contacts P2. Actions: Download `.aesx`, Copy Link, Expire, Revoke, Download Limit, View Access Events, Send to Verified Contact.

**Must display:** separation of ciphertext link and decryption secret; expiry/revoke only applies to future access. Any access event is observed server behavior, not proof of reading. Handle copied/downloaded encrypted material honestly.

## 10.13 Profile & Privacy / Devices / Recovery

**Goal:** secure account control without turning cryptographic keys into a hidden account password recovery dependency. Actions: manage passkeys, fallback account auth, device list, approve/revoke, privacy settings, protected recovery, account deletion, export safe data.

**Must display:** guest versus registered status; encrypted-data recovery distinction; clear session/device details; separate opt-ins for cloud categories and optional message previews.

# 11. Security, privacy, crypto and `.aesx` contracts

This section defines **security invariants**, many of which require an ADR and independent review before production. Codex must not improvise key custody or backdoor recovery based on convenience.

## 11.1 Threat model (minimum)

**Assets:** user plaintext, decrypted original filenames, practical AES content keys, recipient/device private keys, recovery secrets, recipient safety identifiers, account sessions, cloud ciphertext blobs, encrypted attachments, metadata about users/links, progress, educational experiments.

**Adversaries:** malicious hosted service/operator, network attacker, attacker with a stolen sharing link, unauthorized account session, compromised/superseded device, malicious uploaded package, link/token enumeration, insider with database/blob access, malicious frontend injection (XSS), revoked group member, leaked browser storage/backup. Treat a fully compromised endpoint as potentially able to read what that endpoint legitimately decrypts; do not promise protection against that impossible situation.

**Properties sought:** confidentiality, ciphertext integrity, recipient correctness, observable key changes, safe access revocation semantics, bounded memory/parse safety, consistent recovery and deletion. Metadata privacy may be limited by routing and billing/abuse controls; document that clearly.

**Explicit non-goals:** guaranteed deletion of remote copies; preventing screenshots; perfect anonymity/metadata hiding; end-to-end plaintext search by server; proving human reading; recovering data if all authorized decryption material is lost without a protected backup; inventing custom 'post-quantum' claims.

## 11.2 Two crypto domains

| | Educational AES engine | Practical AES-GCM client |
|---|---|---|
| Purpose | Teach and verify AES-128 internals | Protect actual files/messages |
| Implementation | Own, transparent lookup-table code | Browser/platform native or vetted audited library |
| Block count | Exactly one 16-byte block in core API | Multiple blocks through authenticated mode, hidden internally |
| Inputs | 32-hex plaintext and key | Original text/file bytes + key access |
| Output | Round trace, key schedule, ciphertext | Authenticated ciphertext, nonce/tag, versioned package |
| Key exposure | Educational sample/user-selected for demonstration | Hidden/protected by default; recipient-specific wrapping where needed |
| Use for actual secrets | **Prohibited** | Allowed only after packaging/security checks |
| Server | None | None for P1; ciphertext-only services P2 |

## 11.3 AES-GCM invariants

- Use a **fresh secure random 128-bit data encryption key** for each new content item by default. If manual mode is selected, key-size/format validation is strict.
- Use **unique nonce for every GCM encryption under the same key**; prefer standard **96-bit IV** handling according to NIST guidance. Never allow nonce reuse with the same key. Fresh per-content keys substantially reduce accidental reuse risk but do not eliminate the need for correct nonce generation/lifecycle.
- Use authenticated additional data (AAD) to bind applicable public header fields and version/suite metadata. AAD must be reconstructed identically for decryption; document canonical serialization.
- Use full-strength authentication tags appropriate to suite selection (propose 128-bit GCM tag), checked before releasing plaintext.
- Treat malformed/tampered ciphertext and wrong secrets with one generic authenticated-decryption failure. Do not give a tamper oracle in UX.
- Never 'decrypt' by XORing educational AES output with file bytes or using unreviewed ECB/CBC modes for practical content.
- Use cryptographically secure randomness from platform APIs; never `Math.random()` for keys, IVs, salts or link tokens.
- WebCrypto API is only available in secure browser contexts; production must be HTTPS.
- Guard against oversized arrays, integer overflow, insufficient memory and truncated envelopes.

## 11.4 Password protection / KDF policy

A password is **not** itself a 128-bit random AES key. The package must record a salted, versioned, independently reviewable password-to-key process. Recommended design: derive a **key-encryption key (KEK)** from password, use it to protect a fresh random content-encryption key (DEK), then encrypt payload with DEK. This keeps key strategy consistent across generated/manual/password/recipient modes.

- Prefer reviewed **Argon2id** in compatible environments if a maintained, audited, browser-supported implementation can be reasonably deployed, benchmarked and tested across target devices. Set versioned memory/time/parallelism parameters through a security ADR and test mobile costs.
- Browser-native PBKDF2-SHA-256 may be an interoperability fallback only after explicit review; the current demo uses PBKDF2-250000 solely as a prototype, **not an approved production parameter**.
- Never use bare SHA-256(password), static salts or directly embed password hints/secrets in the package.
- Use fresh random salt, record KDF ID, parameter values and key-wrap scheme, enforce resource cap on untrusted KDF parameters at import.
- UX explains that lost passwords cannot be reset to decrypt existing files without an explicit protected backup.
- Password quality guidance must be useful; do not claim user-chosen passwords are equivalent to 128-bit generated keys.

## 11.5 Portable `.aesx` package — versioned contract

**The `.aesx` format is an application-specific portable container, not an existing universal AES standard.** The browser HTML currently downloads a JSON **`.aesx-demo.json`** example; production `.aesx` must be designed and validated separately. Freeze serialization in `ADR-0003-aesx-format.md` and publish fixtures before shipping.

### Required conceptual layout

```text
+------------------------ PUBLIC, BOUNDED ENVELOPE -----------------------+
| Magic marker: AESX                                                   |
| Format version and cryptographic-suite ID                             |
| Header byte length (strictly limited)                                 |
| Canonical authenticated header: mode, nonce, KDF/wrap descriptor, etc. |
+---------------------------- ENCRYPTED -------------------------------+
| Authenticated encrypted payload:                                     |
|   protected manifest (filenames, original MIME, file sizes, list)     |
|   text/file/batch contents, safe entry paths and internal offsets     |
| GCM auth tag or versioned chunked-AEAD equivalent                     |
+------------------------------------------------------------------------+
```

**PROVISIONAL low-complexity P1 wire proposal:** binary magic `AESX`, one-byte major version `0x01`, length-prefixed bounded header (canonical UTF-8 JSON or canonical CBOR, selected in ADR), and encrypted payload bytes. For <=25 MiB selected file, a whole-payload AES-GCM operation may be acceptable after benchmark. For larger packages, a **separate, versioned chunking design** with unique nonce per chunk, authenticated sequence, bound total length and final manifest is required; never split GCM ciphertext arbitrarily while pretending each chunk has independent integrity.

**Header must contain only unavoidable public metadata:** version, algorithm suite, key-access mode, IV/nonce or its encoding, salt/KDF params when relevant, recipient-wrapped-key descriptors for P2, ciphertext length, and optional key identifier. Protected filenames, original MIME, internal file count if unnecessary publicly, contents and user notes belong **inside the encrypted payload**.

**Key-access methods:**

1. **Generated key:** user-held fresh DEK or securely wrapped DEK, with explicit recovery/share responsibility. No raw key in file/link.
2. **Manual key:** 128-bit raw manual input explicitly selected; use this correctly as DEK or as wrapping key under a documented tested suite. Avoid silently changing semantics when importing old packages.
3. **Password:** versioned KDF derives KEK; fresh DEK wrapped or equivalent reviewed design; password never stored.
4. **Recipient-specific (P2):** encrypted DEK envelope for each authorized recipient device via approved protocol or HPKE suite, with authenticated recipient/sender identity and suite descriptors as required.

**Mandatory package validation:**

- Check magic/version/known suite; reject unsupported major versions with human-readable explanation.
- Strict header length and fields validation *before* resource allocation or KDF. No arbitrary code or schema in header.
- Use authenticated header bytes as AAD, with deterministic canonical serialization.
- Reject truncated blobs, illegal IV lengths, invalid tag lengths, noncanonical duplicate fields, malicious path/filename entries, pathological counts and claimed lengths.
- Reject unauthenticated metadata pretending to be original filename. Do not even show protected manifest before GCM verification.
- For multi-file packages, guard against directory traversal `..`, absolute paths, embedded NUL/control characters, special path separators and disallowed extensions/preview types.
- Reconstruct exact output bytes. For untrusted HTML/SVG or active content, offer download or sandboxed safe preview, not arbitrary DOM injection.
- Support known package fixtures and backward-compatible reader for already released major/minor versions where feasible; never silently downgrade a cryptographic suite.

### `AESX-1` suggested type structure (not yet serialization standard)

```ts
interface AesxPublicHeaderV1 {
  format: 'AESX';
  version: 1;
  suite: 'AES-128-GCM';
  contentType: 'encrypted-manifest'; // not original MIME
  keyAccess: {
    mode: 'generated' | 'manual' | 'password' | 'recipient';
    kdf?: {
      id: 'Argon2id' | 'PBKDF2-SHA256';
      saltBase64: string;
      parameters: Record<string, number>;
    };
    wrappedKeyEnvelopes?: Array<{
      recipientKeyId: string;
      algorithmSuite: string;
      ciphertextBase64: string;
    }>;
  };
  ivBase64: string;
  ciphertextLength: number;
  // Exact allowed fields and canonical encoding must be frozen in ADR.
}

interface AesxProtectedManifestV1 {
  kind: 'text' | 'file' | 'batch';
  entries: Array<{
    safeDisplayName: string;
    mimeType: string;
    byteLength: number;
    offset: number;
  }>;
  // Actual plaintext data bytes follow inside authenticated payload.
}
```

**Do not copy this example type as a completed interoperable standard.** It intentionally omits detailed framing, tag placement, canonical encoding and protected key wrap layout pending ADR. Codex must freeze those details with tests **before** writing production `.aesx` files. Include a sample `.aesx` fixture and CLI/browser interoperability tests.

## 11.6 Key custody and multi-device trust

- Server receives public keys and ciphertext/wrapped keys only, not private keys or unwrapped DEKs.
- Use a maintained protocol to authenticate recipient/device key binding. Public directory is not automatically trustworthy merely because HTTPS delivered it; define fingerprints/change checks.
- Private keys should be protected by platform key stores/nonextractable APIs where feasible. Backup/recovery requires explicit user choice and separate design.
- Revoking a device affects future authorization and encryption keys; does not erase prior received content.
- Rotating identities must not silently let a malicious substituted key intercept future messages.
- A compromised frontend or authorized device may observe plaintext during legitimate decrypt; document this threat and mitigate XSS, supply chain, CSP and deployment integrity.

## 11.7 Privacy/storage retention matrix

| Data class | Safe default | P1 local storage | P2 server/storage | Export/deletion rule |
|---|---|---|---|---|
| Public lesson content / test vectors | Available | Cacheable | Public assets OK | Open access |
| Lesson completion | Opt-in local | Yes | Only opted-in account sync | User can clear |
| Demo reference AES input | Ephemeral until Save | Optional safe experiment | Optional if user opts in | Mark reference/source |
| User-provided educational key | Ephemeral | **Not by default** | **Never unwrapped** | Redact report unless guarded export |
| User plaintext/file bytes | Ephemeral | **Not by default** | Never as plaintext | Download user-directed only |
| Practical content DEK | Protected/ephemeral | Wrapped only with consent | Wrapped envelopes only | Never in report/log/link |
| `.aesx` ciphertext | Explicit download/save | Yes with consent | Optional ciphertext cloud | Delete/revoke hosted copy |
| Original filename/MIME | Private post-auth | Protected in package | Protected in package | Do not leak in public preview |
| Recipient public identity key | Public key metadata | As needed | Directory as needed | Fingerprint/change review |
| Device private key | Local protected | Device-specific | Not available | Backup only through protected flow |
| Share access events | N/A | N/A | Minimal metadata, reviewed TTL | Cannot prove actual human reading |
| Notification content | Generic | Optional prefs | Minimal routing | No secret body preview default |
| Encrypted message content | Local client decrypt | Only chosen protected cache | Ciphertext only | Remote copies not guaranteed removed |

## 11.8 Recovery, revocation, and deletion truth table

| User action | What it can do | What it cannot guarantee |
|---|---|---|
| Reset account password / passkey | Restore account login if recovery policy allows | Recover encrypted data whose keys are lost |
| Restore protected backup | Recover backed-up key material if correct recovery secret exists | Recover content that never had a recoverable key path |
| Revoke device | Stop newly authorized sessions/future key access | Erase ciphertext/plaintext downloaded before revoke |
| Revoke hosted link | Stop future hosted ciphertext requests | Remove copies already fetched or secret shared elsewhere |
| Delete local Vault entry | Remove local stored ciphertext/metadata according to browser API | Force physical secure erasure on every device/storage medium |
| Delete message for everyone | Send supported deletion requests | Prevent screenshots, exports, offline copies or uncooperative clients |
| Set disappearing timer | Hide/remove content in cooperating clients per policy | Absolute nonretention in backups/recipients |
| Expire link | Deny hosted retrieval after expiry | Revoke previously obtained key/ciphertext copies |

## 11.9 Secure build and deployment controls

- Enforce CSP with nonces/hashes and no uncontrolled inline script execution for production; do not copy the prototype's single inline script into an open-origin account+E2EE deployment without hardening.
- No dynamic HTML injection from untrusted filenames, messages, markdown or decrypted content. Escape text and sanitize any allowed rich content.
- Use safe attachment downloads, `Content-Disposition` constraints, MIME protection and no arbitrary source execution.
- Dependency and supply-chain management, CI scanning and pinned versions; secure secret storage in backend environment.
- No credentials, private keys or raw passwords in source, `.env.example`, dev screenshots, console output, analytics or error reports.
- Strong session management and CSRF protection for cookie auth; strict origin checks, frame/permissions policies and rate limits.
- Key/timing side channels considered: custom educational AES must not process real sensitive files; native crypto used for practical flows.
- Use documented update/migration strategy for package formats and E2EE clients; a migration must not make old ciphertext silently undecryptable without notice.

---
# 12. Data schemas, APIs, and event conventions

The following are **recommended conceptual structures**; exact schema names/columns and API signatures are an implementation ADR. Their purpose is to prevent major architectural gaps while allowing Codex to choose details consistent with its stack.

## 12.1 Shared domain DTOs

```ts
type StorageStatus =
  | 'not_saved'
  | 'local_only'
  | 'encrypted_cloud'
  | 'sync_pending'
  | 'sync_conflict'
  | 'sync_failed';

type VerificationStatus =
  | 'not_run'
  | 'running'
  | 'passed'
  | 'failed'
  | 'unavailable_reference';

type RecipientTrust = 'unverified' | 'verified' | 'changed' | 'revoked';

type DeliveryStatus =
  | 'local_queued'
  | 'service_accepted'
  | 'client_delivered'
  | 'read_reported'
  | 'failed';

interface SafeExperimentRecord {
  id: string;
  ownerScope: 'guest_local' | 'account';
  title: string;
  createdAt: string;
  updatedAt: string;
  source: 'reference' | 'custom';
  mode: 'single' | 'compare' | 'avalanche';
  redactedParameters: object;
  resultFingerprint?: string;
  storageStatus: StorageStatus;
  hasSecretInputs: boolean;
  // Never add raw AES keys or plaintext here by convenience.
}

interface LessonSkillProgress {
  lessonId: string;
  skillId: string;
  completed: boolean;
  attempts: number;
  successfulAttempts: number;
  lastPracticedAt?: string;
  masteryLevel: 'not_started' | 'practicing' | 'proficient';
}
```

Strong runtime schemas must validate every type used for imported data and backend responses, especially files and uploaded ciphertext envelopes. TypeScript static types alone do not validate untrusted runtime bytes.

## 12.2 P1 local IndexedDB collections (proposed)

| Collection | Key/index | Data | Security behavior |
|---|---|---|---|
| `learning_progress` | `{moduleId, skillId}` | completion/attempts/mastery timestamps | No plaintext/key |
| `lesson_preferences` | preference ID | difficulty/reduced-motion settings | User controlled |
| `reference_experiments` | experiment ID/date | safe public test vectors, redacted result metadata | Explicit Save action |
| `encrypted_packages` | item ID/date | binary `.aesx` ciphertext plus safe alias | Explicit encrypted package save |
| `local_activity` | event ID/date | minimal operation type/status | No plaintext/filename by default |
| `sync_intents` | record ID/category | P2 opt-in choices and queued encrypted references | Never automatically enroll local secrets |
| `schema_metadata` | schema/version ID | migration state | Handle failure with recovery/export options |

No unwrapped content keys in IndexedDB by default. If user explicitly opts into protected key storage, it needs a separate reviewed key protection design, not a boolean field in `encrypted_packages`.

## 12.3 P2 database objects (proposed)

| Table / collection | Important attributes | Notes |
|---|---|---|
| `users` | `id, email_hash/identifier, created_at, status` | No message plaintext |
| `auth_credentials` | credential IDs, public WebAuthn material, counters/policy fields | Use established auth framework |
| `sessions` | opaque session ID hash, device, expiry, revoked | Never store raw cookie token in logs |
| `devices` | ID, owner, public identity key fingerprint, state, last_seen | Device approval/revocation |
| `user_key_directory` | authenticated public key records/version/change evidence | Key substitution threat requires mitigation |
| `contacts` | owner ID, contact ID, trust preference | Private social graph minimization |
| `conversations` | ID, kind, metadata version | Content ciphertext only |
| `conversation_members` | conversation, device/member, role, membership epoch | Enforce membership for each request |
| `encrypted_messages` | id, conversation, sender device, ciphertext, protocol metadata, statuses | No plaintext body |
| `message_events` | id, message, event type, encrypted content when appropriate | Edits/deletes/reactions depend on protocol |
| `encrypted_attachments` | id, ciphertext object key, length, owner/ACL, wrapped key ref | Private storage only |
| `ciphertext_objects` | id, owner, storage object, length, version, deletion state | Optional cloud Vault |
| `shared_links` | id, owner, object, token hash, expiry, limit, revoked | Ciphertext retrieval access only |
| `shared_link_events` | id, link, event type, timestamp, minimal metadata | Retention policy; no raw token |
| `cloud_sync_records` | owner, local logical key, encrypted blob ref, revision, etag | Conflict detection |
| `cloud_sync_versions` | record, previous revision, retention expiry | Recoverable conflicts |
| `protected_backups` | owner, client-encrypted backup blob, crypto suite, version | Server cannot unwrap |
| `notification_preferences` | owner, category toggles/privacy flags | Minimal personal content |
| `security_events` | owner, device/session/key event, timestamp, minimal context | No secret key logging |

Use database constraints: foreign keys, unique idempotency keys, membership/revision constraints, check constraints for allowed states, and transactional permission changes. Encrypt database storage at rest as defense in depth, but remember server-side disk encryption **does not equal E2EE**.

## 12.4 Suggested API groups — P2

These are **endpoint families**, not final endpoint contracts. Use `/api/v1` versioning and request/response validation; paginate and authorize every list. Public sharing links should not reuse account-scoped identifiers without a dedicated capability/auth policy.

```text
/auth/passkeys/register/options         POST
/auth/passkeys/register/verify          POST
/auth/passkeys/login/options            POST
/auth/passkeys/login/verify             POST
/auth/session                           GET
/auth/logout                            POST
/auth/recovery/...                      reviewed flow

/me                                     GET / PATCH
/me/sessions                            GET
/me/sessions/:id/revoke                 POST
/me/devices                             GET
/me/devices/enroll                      POST
/me/devices/:id/revoke                  POST
/me/identity-key-directory             GET / POST (authenticated key records)

/contacts                               GET / POST
/contacts/:id/trust                     PATCH (client trust metadata)
/conversations                          GET / POST
/conversations/:id                      GET
/conversations/:id/members              GET / POST / DELETE with rekey constraints
/conversations/:id/messages             GET / POST ciphertext only
/conversations/:id/events               GET / POST encrypted events
/messages/:id/receipts                  POST opt-in delivery/read events

/objects                                POST object-init
/objects/:id                            GET metadata / DELETE authorized
/objects/:id/upload-url                 POST scoped ciphertext upload URL
/objects/:id/download-url               POST scoped ciphertext read URL

/shares                                 GET / POST
/shares/:id                             GET / PATCH / DELETE owner only
/shares/:id/revoke                      POST
/shares/:id/events                      GET authorized summary
/public-shares/:opaque-token            GET authorized ciphertext retrieval only

/vault/records                          GET / POST / PATCH / DELETE encrypted items
/vault/records/:id/versions             GET authorized versions
/vault/sync                              POST preauthorized opted-in ciphertext changes
/vault/conflicts/:id/resolve            POST explicit resolution

/me/notifications                       GET
/me/notification-preferences            GET / PATCH
/me/security-events                     GET
/me/protected-backups                   GET / POST / DELETE reviewed encrypted blobs
```

**Critical:** The backend **must not** accept a `plaintext`, `fileBytesOriginal`, `unwrappedAesKey`, `password`, or `privateKey` field for normal encrypted-file/message APIs. Use typed validation and negative tests that reject accidental secret field injection. Do not log full request bodies for endpoints carrying ciphertext, KDF params or identity metadata.

## 12.5 Event/notification conventions

| Event name | Origin | User-facing meaning | Never claim |
|---|---|---|---|
| `message.local_queued` | Sender client | Waiting for connection/send | Delivered |
| `message.service_accepted` | Server transaction | Encrypted item stored/accepted | Recipient saw it |
| `message.client_delivered` | Recipient client acknowledgment | Client received/processed ciphertext | Human read it |
| `message.read_reported` | Recipient opt-in | Recipient client reported opened | Guaranteed human reading |
| `share.link_revoked` | Server transaction | Future hosted retrieval blocked | Downloads erased |
| `share.ciphertext_retrieved` | Server observation | Hosted encrypted data retrieved | Decrypted/read |
| `vault.sync_conflict` | Revision comparison | Two versions need review | Last-write-wins permitted |
| `identity.key_changed` | Verified key directory event | Recipient identity needs review | New key is automatically safe |
| `device.revoked` | Account/device policy | Future authorized access restricted | Earlier exports remotely deleted |

## 12.6 Synchronization state machine

```text
LOCAL_ONLY (default)
   ├─ user explicitly opts record into protected sync → ENCRYPTION_PENDING
   └─ user deletes local record → LOCAL_REMOVED

ENCRYPTION_PENDING → READY_FOR_SYNC → QUEUED_OFFLINE / UPLOADING
UPLOADING → ENCRYPTED_SYNCED (revision acknowledged)
UPLOADING → SYNC_FAILED (retry safely / explain)
REMOTE_REVISION_CHANGED → SYNC_CONFLICT
SYNC_CONFLICT → KEEP_BOTH | USE_LOCAL | USE_CLOUD (with recoverable version)

No transition LOCAL_ONLY → UPLOADING merely because internet returns.
```

## 12.7 Browser events and no-leak rules

Do not put plaintexts, keys, session cookies, authentication responses, sensitive filenames or recipient key identity material into browser location hashes/query parameters, web analytics, default error monitoring events or shared clipboard without explicit user action. Sensitive UI state should be cleared on explicit close/log-out where possible, but do not falsely guarantee secure erasure of JavaScript memory.

# 13. Accessibility, responsiveness, animation, and performance

## 13.1 Accessibility baseline — target WCAG 2.2 AA

- Every actionable component is keyboard reachable; no interaction is drag-only, hover-only or gesture-only.
- Visible, sufficiently contrasting focus indicators. Maintain logical tab order and return focus after dialogs close.
- Native buttons, form labels, headings, fieldsets/tables; meaningful `aria-label` only when visual label insufficient.
- Use `aria-live` politely for result updates; avoid announcing the full 4×4 matrix each animation frame.
- State selection announced as row, column, value and round/stage. 4×4 grid can use roving tab index + arrow keys or 16 labelled buttons, with documented keyboard behavior.
- Charts have numerical table alternatives and accessible descriptions.
- Errors explicitly describe what is wrong; red/green colors never carry all the meaning.
- At 200% zoom, controls/content remain usable, with responsive wrapping rather than clipping.
- Contrast of normal text, accent controls and disabled states is measured, not guessed from screenshots.
- Users may disable animation and choose static step comparisons. `prefers-reduced-motion` honored.
- Custom quizzes offer equivalent keyboard selection and explanations; drag-to-shift exercises have accessible alternatives.
- No timed quiz penalty by default; if timing is ever introduced, it is optional and accessible.
- Modal overlays trap focus appropriately and close predictably. Do not hide a critical security warning behind a dismissible tooltip.

## 13.2 Responsive breakpoints and behavior

| Viewport | Layout targets | Specific QA |
|---|---|---|
| ≤359 px | One-column inputs, matrix occupies width, bottom navigation labels/icons concise | No body overflow; keyboard not obscuring actions |
| 360–479 px | Matrix and inspector stacked, operation rail scrollable with visible indication | Byte cells remain finger-sized and legible |
| 480–767 px | Comfortable single column/optional compact panels | Lab stage rail and dialogs usable |
| 768–1023 px | Two-column where appropriate, progressive details | No clipped inspector, Academy index collapses neatly |
| 1024–1439 px | Large matrix + inspector + optional context column | Main feature above the fold at typical laptop height |
| ≥1440 px | High-density instrument view with restrained whitespace | No giant stretched cells or unreadable long lines |

Mobile navigation must leave enough space for touch targets and device safe areas. Consider `env(safe-area-inset-bottom)` and virtual keyboard. The AES round timeline must remain visible/operable without requiring horizontal whole-page scrolling.

## 13.3 Animation and microinteraction grammar

- Animate only meaningful changes: substitution transitions, row movements, MixColumns dependencies, XOR overlays, stage/round switch.
- Never invent intermediate AES values to fill an animation. If needed, derive visual interpolations from actual before/after computed data; data labels must remain true.
- Pause/replay/speed must actually control behavior. Stopping playback returns to a stable state, does not delete the experiment.
- Use transform/opacity where possible to avoid layout thrashing, at a frame rate appropriate to the device; do not degrade input responsiveness.
- Provide static before/after as a complete equivalent for reduced-motion mode.
- Avoid autoplaying sound and excessive 'cybersecurity' glow/particles; HEXFIELD is a scientific tool, not an arcade interface.

## 13.4 Performance and privacy budgets

- On P0/P1 routes, avoid shipping all P2 code/assets in the first bundle. Lazy-load by route.
- No analytical telemetry of secret field contents or unredacted keys, even during development.
- Cache only static references and public lesson content by default; do not cache user plaintext in service worker.
- Large files: show real progress where available and explicit memory/cancel limitations; process in bounded chunks only if package crypto protocol supports them.
- Load tests for repeated AES simulations, frequent stage changes, 100+ experiment comparisons and rendering on mid-range mobile devices.
- Offscreen animations pause when tab becomes hidden. Workers terminate/cancel when relevant operations end.
- Run Lighthouse/performance/axe checks as evidence, but **do not chase a numeric score at the expense of correctness or accessibility**.

# 14. Testing and quality assurance strategy

**Testing is a first-class feature**. It is unacceptable to create only static demos, record a green 'pass' in UI, or claim full grade/readiness without independent tests.

## 14.1 Test pyramid

| Category | Examples | Running stage |
|---|---|---|
| Pure unit tests | Hex parser, state matrix mapping, S-box, GF arithmetic, Key Expansion, full AES, Hamming distance | P0 and every update |
| Property-based tests | Round trip matrix, random AES input vs independent oracle, bit flip exactly one bit | P0/P1 |
| Component tests | Round selector, ShiftRows motion/static, key gallery, in-place errors, quiz check | P0/P1 |
| Browser E2E | Project Showcase arbitrary vector, Lab drilldown, Academy links, AES-GCM receive | P0/P1 |
| Security negative tests | Invalid package/header, tampering, wrong key, IV/tag wrong, path traversal | P1/P2 |
| Backend API tests | AuthN/AuthZ/IDOR, device/revoke/link limit, message idempotency, sync conflicts | P2 |
| Multi-client E2E | Sender/receiver on separate browser contexts/devices, group membership, offline reconnect | P2 |
| Accessibility | axe, keyboard-only, screen reader inspection, reduced motion | Every exposed UI |
| Visual regression | Dark/mobile/White/screens/empty/errors/interactions | P0/P1/P2 |
| Operational | Deploy smoke, health checks, CSP, rate limits, backup/restore, incident drill | P2 |

## 14.2 Mandatory AES mathematical tests

- S-box table contains **256 unique mappings** and known selected mappings; inverse S-box round-trip when decryption added.
- `MixColumns` multiplication and reduction tests, including multiplication by `01`, `02`, `03`, zero and `0xFF` cases.
- `ShiftRows` all four rows and inverse ShiftRows permutations.
- `AddRoundKey(x, k)` involution: XOR same key twice restores `x`.
- Key expansion: correct `K0…K10`, test every expanded word and Rcon progression using independent fixture.
- Full AES known-answer vectors A/B above; random differential tests against separately implemented reference AES.
- Every encryption trace snapshot is independent and consistent with the final ciphertext.
- Correct matrix mapping and round-10 MixColumns absence.
- Hamming distance 0 for identical arrays, 1 for a single flip, 128 maximum for 16-byte all-different bit pairs.
- Educational decryption inverse/round-trip testing when it is implemented in P1.

## 14.3 AES-GCM and `.aesx` negative testing

| Case | Expected |
|---|---|
| Correct file + correct key/password | Authenticated exact-byte restore |
| Single flipped ciphertext bit | Authentication failure; **no plaintext** |
| Wrong key or wrong password | Generic failure; no plaintext |
| Reordered/modified authenticated public header | Failure due to AAD/header binding |
| Unsupported format version | Early safe error with migration guidance |
| Invalid IV/tag length | Safe rejection, no allocation explosion |
| Wrong/malicious KDF parameters | Reject/limit before expensive work |
| Truncated payload | Reject; no partial unauthenticated output |
| Empty text/file | Correct supported round trip or clear prohibition |
| Binary non-UTF8 files | Exact-byte restore (not accidentally text-decoded) |
| Unicode/RTL/emoji filename | Correct protected and sanitized display/download |
| `../` traversal filename | Sanitized/rejected path; never write outside chosen destination |
| Large package, many entries | Enforce cap and cancellation; no frozen browser |
| Batch individual vs combined | Correct count, contents, independent secrets where required |
| Export with secret input | Redacted by default; guarded explicit full export |
| Browser offline after caching | Local encrypt/decrypt still functional |

## 14.4 Academy testing

- Correct answer included in every multiple-choice set and independent `correctAnswer` fixture.
- Specific feedback and worked solution for correct/wrong choices.
- Hints/retakes and score progression behave deterministically.
- Lab → Academy → Lab context preserved.
- Mastery marked only for actual successful assessment, not simply content watch.
- Reduced-motion/keyboard alternative yields equivalent correct scoring.
- Validate every published word/number/example against algorithmic calculations or trusted independent source; never make up numerical examples.

## 14.5 P2 security/user journey tests

- Unauthenticated caller cannot retrieve account ciphertext blobs, device list, key directory changes or conversations beyond explicit link policy.
- User A cannot read User B's ciphertext through guessed IDs (even though ciphertext should remain unreadable, unauthorized retrieval still matters).
- Recipient fingerprint change is surfaced; sending cannot silently proceed as 'verified'.
- Device revoke prevents future authorized delivery, while existing retrieved copies are not falsely described as erased.
- Group add/remove changes future message access according to selected protocol.
- Read receipts suppressed when disabled and never falsely claim human reading.
- Hosted link expiry/revoke/limit stops future authorized hosted access; exact semantics tested and documented.
- Server log/database inspection reveals no plaintext/private keys under ordinary operating conditions.
- Opted-out categories never synchronize even on reconnection.
- Sync conflicts retain recoverable versions.
- Recovery without requisite secret correctly fails without bypassing encryption.
- Malicious renderer payloads/HTML in a decrypted file cannot execute arbitrary app scripts.
- Abusive repeated requests respect rate limits and avoid resource exhaustion.

## 14.6 Required test artifacts and evidence

- Automated CI logs and test result summaries with exact command, date, code revision and result.
- At least one actual browser screenshot per major route and a separate mobile screenshot for critical routes; label them as **actual app UI**, not simulated crypto proof.
- Known-answer fixtures and randomized seed configuration, with source.
- P0 instructor evaluation checklist demonstrating requirements sentence-by-sentence.
- P1 `.aesx` reference fixtures, interoperability/round-trip tests and known tampered negative fixture.
- P2 authorization/multi-device test matrix, security review and threat-model review status.
- `TESTING.md` must distinguish **not run**, **passed**, **failed**, **skipped with reason**.
- No claims of “100% secure”, “guaranteed full grade”, “audited”, “verified sender”, or “fully E2EE” without supporting evidence and caveats.

---
# 15. Codex operating protocol and deliverable files

## 15.1 Role and mission for Codex

Codex is the **implementation agent**, responsible for producing a complete, maintainable, tested repository and operating instructions. Its job is not to regenerate the HTML prototype, paste attractive screenshots, or write hypothetical code blocks in a report. It must **actually build and test** the application incrementally. User-approved product decisions must be preserved across phases, and high-risk security choices must be surfaced explicitly.

## 15.2 First-read checklist

Before editing source, Codex must:

1. Read this full document end-to-end and list any source files it could not access.
2. Read the HEXFIELD reference HTML and research/design rationale, inspect its current calculated versus simulated behavior, and keep working reference screenshots for comparison.
3. Read the original assignment PDF or authoritatively supplied Project 6 text.
4. Inspect the actual repository structure, framework, package manager, existing tests, available dependencies, and any work already done.
5. Identify existing modules that can be safely reused without introducing dependency conflicts or weakening privacy.
6. Write `docs/academic/project-6-requirements.md`, `docs/ui/visual-design-system.md`, initial ADRs and `PROGRESS.md` reflecting true initial state.
7. Create an incremental task/phase board and mark no existing task completed until evidence is shown.
8. Choose/confirm architecture defaults and explicitly list unapproved choices in `OPEN_QUESTIONS.md`.

## 15.3 Golden operating rules

- **Work sequentially:** setup → P0 → P1 → P2. Small safe parallel tasks are okay, but no phase may be declared complete before its tests.
- **Deliver working code:** if action is labelled Encrypt, it must encrypt. If a test result says Pass, a real test must have executed. If P2 security protocol is unresolved, show honest *Not yet available* rather than pretend Send works.
- **Maintain source-of-truth documents:** update `PROGRESS.md`, `TESTING.md`, `OPEN_QUESTIONS.md`, `CHANGELOG.md`, and required ADRs after meaningful milestones.
- **Do not erase or silently replace prior work.** Keep screenshots/reference design and data formats versioned; use migrations for persisted schema changes.
- **Respect project-specific coding tool policies.** No instruction here asks Codex to bypass Computer Use, terminal automation restrictions, approval gates or other tool rules. If a step requires user action, clearly identify and supply reproducible instructions instead of claiming it happened.
- **No invented evidence:** do not fabricate screenshots, test vectors, benchmark numbers, user-study results, security certifications or deployment status.
- **No fake UI:** mock P2 modes are visibly labelled and must not claim to have sent messages or hosted links.
- **No private-data leaks:** do not log raw keys/plaintexts while debugging; use synthetic examples and public test vectors.
- **Review dependencies:** justify cryptographic/security libraries, pinned versions, maintenance and browser compatibility.
- **Refactor deliberately:** code should be modular, typed, accessible, testable and documented; avoid one 120KB generated component as the finished architecture.
- **Security before convenience:** never weaken E2EE/recovery/privacy invariants to make the interface look complete.
- **UI originality:** use the current HEXFIELD as the visual anchor, but improve typography, composition, interactions and information hierarchy. Do not swap it for an off-the-shelf sidebar/dashboard theme.
- **Communicate checkpoints:** after each milestone, summarize what changed, tested commands/results, risks, screenshots and next milestone. No vague “almost done” claims.

## 15.4 Work unit cycle

For every significant feature/ticket:

1. **Inspect** related requirements and the existing implementation.
2. **Define acceptance:** exact user-observable states plus success/negative tests.
3. **Implement** pure domain logic/service first when cryptography/data involved.
4. **Test** unit and integration behavior; reproduce reference fixture.
5. **Build UI** with real service data, not hardcoded results.
6. **Test in browser** at desktop + mobile, including keyboard and error paths.
7. **Review security/data boundaries** and check for leakage.
8. **Update progress and ADR/docs** with truthful evidence.
9. **Commit or checkpoint** logically; include task ID and tests in commit/PR description.
10. Move on only when regression tests remain green.

## 15.5 `PROGRESS.md` required template

```md
# HEXFIELD Implementation Progress

## Current phase
P0 / Academic Foundation

## Current milestone
P0-06 / 44-word AES-128 key expansion

## Completed tasks (with evidence)
- [x] P0-02 Strict hex parsing — tests `...`, commit `...`

## In progress
- [ ] P0-06 Key schedule — implementation ..., remaining ...

## Blockers / decisions
- [x] Professor’s supplied wording confirmed: “AES-128 using lookup tables”; no T-table-specific rule stated. Implement documented S-box + finite-field lookup approach.

## Tests executed (actual commands and outputs)
- `pnpm test --filter aes-edu`: 42 passed on YYYY-MM-DD
- `pnpm build`: passed

## UI evidence
- Screenshot filenames / paths and viewport dimensions

## Next precise actions
1. ...
2. ...

## Remaining phase gates
- P0: ...
- P1: ...
- P2: ...
```

A progress entry should never say `42 passed` unless the command actually ran and produced that result. Keep short dated history entries rather than replacing all previous progress.

## 15.6 Questions protocol

Ask the user **one grouped, decision-relevant question at a time** when a decision materially changes security, provider cost/deployment, course rubric or irreversible data format. Offer a recommended default and consequences. For ordinary UI details or small internal implementation choices, choose responsibly, document the rationale and continue. Do not stall P0 over hosting or P2 group size.

Examples of true approval gates:

- If **new instructor guidance** later explicitly mandates AES T-tables, request the exact new wording and revise only the academic implementation ADR; current brief does not mandate them.
- Is P2 intended for real public Internet users and real confidential messages, or a university/private demonstration?
- Does the user accept a specific maintained E2EE protocol, key-recovery trust model and hosting provider/cost?
- Which exact `.aesx` versioned format and KDF should be frozen for interoperability once P1 crypto review is complete?

## 15.7 Files expected at each gate

**P0 deliverable:** running AES academic app; source; instructions; comprehensive automated test suite; Project 6 requirement coverage table; known-answer fixture; browser screenshots and evaluator guide; `PROGRESS.md`, `TESTING.md`.

**P1 deliverable:** complete HEXFIELD student interface; Academy content; full Lab and Playground; real local `.aesx` creator/receiver/batch; package protocol specification; tested local Vault/offline behavior; accessibility and mobile reports.

**P2 deliverable:** complete connected service and client; auth/device/recipient protocol; audited/reviewed E2EE implementation as applicable; direct/group Messenger; hosted links; ciphertext cloud sync; operational/deployment docs; security/threat-model review, negative tests, migration/backup plan.

**Final handoff:** installation/run/deploy/test commands, `.env.example`, updated README, UX screenshots, accurate phase completion grid and known limitations. Every locally runnable workflow should have a reproducible guide on **Windows as well as typical Unix environments** where practical. Commands should be flush-left within fenced command blocks for easy copying.

## 15.8 Acceptance gates and escalation

- **P0 hard gate:** no full app completion claim before original Project 6 passes independently.
- **P1 hard gate:** no “real local encryption ready” claim before authenticated `.aesx` round-trip and failure tests pass.
- **P2 hard gate:** no “secure end-to-end Messenger” claim until the actual protocol and implementation receive appropriate security review; UI can be built early but must be labelled clearly.
- On unresolved security/design issues, maintain a detailed blocker and continue unrelated safe work. Prefer honest partial feature completion to a fake feature or an ad-hoc cryptographic shortcut.

# 16. Work breakdown, milestones and phase exit gates

Use these milestones as the implementation backbone. They are **not calendar deadlines**, and their sequence is constrained by correctness/security dependencies.

## 16.1 Overall dependency map

```text
F0 — Baseline audit / architecture / design tokens
    │
    ├── P0.1 Input, state and lookup-table operations
    │      │
    │      └── P0.2 Key expansion → full AES trace
    │                │
    │                ├── P0.3 Visual Lab + key gallery
    │                └── P0.4 Independent verification + Showcase
    │                        │
    │                    [P0 GATE]
    │                        │
    ├── P1.1 HEXFIELD design system and navigation
    │      │
    │      ├── P1.2 Deep Lab animations and key derivations
    │      ├── P1.3 Academy & mastery
    │      └── P1.4 Playground & report export
    │
    ├── P1.5 Practical AES-GCM + AESX protocol ADR
    │      │
    │      └── P1.6 Encrypt/Receive/Batch/Key Center
    │                  │
    │                  └── P1.7 Local Vault + offline + accessibility
    │                          │
    │                      [P1 GATE]
    │                          │
    └── P2.1 Threat model / protocol / identity ADRs
           │
           ├── P2.2 Accounts and trusted devices
           ├── P2.3 Ciphertext API/storage
           │      │
           │      ├── P2.4 Direct messenger + attachments
           │      ├── P2.5 Group membership and key epochs
           │      └── P2.6 Hosted secure links
           ├── P2.7 Encrypted Vault sync/recovery
           └── P2.8 Notifications, operational hardening, security review
                    │
                [P2 GATE]
```

## 16.2 Detailed milestone list

| Milestone | Title | Key outputs | Exit evidence |
|---|---|---|---|
| **F0** | Baseline & repo setup | Current HTML audited; stack/ADR; package manager; CI; tests running | Clean install/build, progress journal |
| **P0.1** | Byte representation & AES operations | Parser, 4×4 mapping, S-box, XOR, ShiftRows, field arithmetic | Operation unit tests |
| **P0.2** | Complete AES-128 and key expansion | 44 words, 11 keys, 0–10 round traces | NIST test vectors, random oracle comparison |
| **P0.3** | P0 Lab & Key Schedule | Hex editor, round/stage selection, 4×4 matrices, key gallery | Playwright screenshots + keyboard test |
| **P0.4** | Verification & Showcase | Real validator, Guided/Free modes, evaluator guide | ACAD-01…ACAD-07 checklist |
| **P1.1** | HEXFIELD visual system | Black/citron theme, responsive shell, command center, White alt optional | Visual regression and accessibility |
| **P1.2** | Cinematic-but-precise Lab | Watch/Explore/Deep Dive, operation explanations, playback | Real values and reduced-motion tests |
| **P1.3** | Learning Academy | Nine modules, hints, exercises, mastery and progress | Independently verified answer set, user journey |
| **P1.4** | Playground | Single/Compare/Avalanche, chart/table, redacted report | Hamming-distance oracle tests |
| **P1.5** | Practical crypto domain | WebCrypto AES-GCM service, reviewed AESX-1, KDF/key access | Round-trip, tamper, malformed-format tests |
| **P1.6** | Local sharing workflows | Encrypt, Receive, batch, Key Center, download | File equality tests, privacy checks |
| **P1.7** | Local Vault & offline | Opt-in IndexedDB, local history, service worker, conflict-free local UX | Offline, storage, privacy and accessibility tests |
| **P2.1** | Connected security contracts | Threat model, E2EE protocol selection, recovery/data retention ADRs | Signed review; no guess-based cryptography |
| **P2.2** | Account & devices | Passkeys, sessions, device trust and key directory | Multi-device negative and recovery tests |
| **P2.3** | Ciphertext platform | API, PostgreSQL, private blob storage, ACL/quotas | AuthZ, IDOR, rate-limit and storage tests |
| **P2.4** | Encrypted direct messaging | Vetted E2EE integration, attachments and receipts | Two-client encrypted send/decrypt |
| **P2.5** | Group chat security | Membership epochs/key updates and UI | Add/remove/offline-key tests |
| **P2.6** | Hosted shares | Link generation, expiry, revoke, caps, events | Authorization and expiry/revoke tests |
| **P2.7** | Cloud Vault and recovery | Opt-in protected sync, conflict resolution, backup | Never-sync-without-consent and conflict tests |
| **P2.8** | Notifications & hardening | Account privacy, alerts, telemetry, CSP/operations | Review, browser E2E and deployment report |

## 16.3 How to prioritize P1 if scheduling gets tight

If time is constrained **after P0 passes**, finish in this order: (1) reliable Lab deep dives, (2) Academy core modules and honest mastery scoring, (3) Playground, (4) local single-file `.aesx`, (5) Receive + Key Center, (6) batch and Vault/offline polish. This **does not remove** any feature from the full scope; it protects the most educational value first. Do not ship half-secure local encryption as a shortcut.

## 16.4 Hard quality gates

- Each phase must build with zero hidden TypeScript errors, lint failures or failing unit/integration/E2E tests.
- The user can navigate without encountering deceptive incomplete actions.
- Demo values are never represented as actual cryptographic operations unless the engine executed them.
- Security review notes and accepted risks must be specific, versioned and signed off by the responsible person before P2 claims.
- Every phase ends with one clear README section: **working now**, **remaining later**, **limitations**, **how to verify**.

# 17. Acceptance matrix and definition of done

## 17.1 Feature acceptance summary

| Feature | Minimum acceptance behavior | Phase |
|---|---|---|
| Hex editor | Strict 32-hex validation and run/reset | P0 |
| AES-128 engine | Standard correct lookup-table algorithm | P0 |
| Round results | Initial AddRoundKey and 10 separate round outputs | P0 |
| Key expansion | 11 keys, 44 words, separately navigable | P0 |
| 4×4 matrix | Correct column-major values, accessible | P0 |
| Verification | Actual tests vs independent expected output | P0 |
| Project Showcase | Guided/free, arbitrary vectors, no login | P0 |
| Signature HEXFIELD UX | Bespoke near-black/citron, no fixed sidebar | P1 |
| Visual Lab deep inspection | S-box, row movement, GF products, XOR bits | P1 |
| Playback | Pause, step, reverse, speed, reduced motion | P1 |
| Academy | Nine real modules, Try/Review and progress | P1 |
| Mastery challenge | Multi-part validated score & remediation | P1 |
| Playground | Real dual traces & avalanche values | P1 |
| Local AES-GCM | Authenticated text/file/batch ciphertext | P1 |
| `.aesx` | Versioned safe portable package and reader | P1 |
| Secure Receive | No plaintext until authenticated | P1 |
| Key Center | Generated/manual/password workflows and honest key security | P1 |
| Local Vault | Consent-based ciphertext/history storage | P1 |
| Offline | Local AES/lessons/file crypto when ready | P1 |
| Global search/Help | Keyboard/pointer discoverability | P1 |
| Optional accounts | Passkey/fallback auth, secure sessions | P2 |
| Devices/recipient trust | Verified/changing identities with warnings | P2 |
| E2EE 1:1 | Actual vetted E2EE protocol and two-client proof | P2 |
| E2EE groups | Correct membership and key lifecycle | P2 |
| Rich chat | Replies, reacts, edits, deletes, expiry, receipts | P2 |
| Hosted links | Expiry, revoke, optional download limits | P2 |
| Encrypted sync | Opt-in cloud, conflict preservation, recovery | P2 |
| Notifications | Quiet private alerts and accurate statuses | P2 |
| Privacy center | Data/backup/device/session control and transparency | P2 |

## 17.2 Definition of Done for one feature

A feature is “Done” only if all apply:

- **Behavior:** the primary action is real and covers intended normal and error states.
- **Correctness:** pure domain/service logic has tests that pass with independently validated expected output where applicable.
- **UX:** interactions are discoverable, visually coherent with HEXFIELD, responsive, correctly labeled and accessible.
- **Privacy:** no accidental retention or exposure of secret/private content; any persistence and network access is explicit.
- **Security:** appropriate threat/negative tests pass; any limitations are disclosed.
- **Integration:** cross-screen links and shared state work; user can return without losing intended nonsecret context.
- **Performance:** no evident freezes, pathological memory consumption or long unresponsive operations within documented limits.
- **Documentation:** route, usage, assumptions, tests and limitations are documented.
- **Regression:** existing prior phases still pass.
- **Evidence:** a current screenshot/brower recording and exact test outputs exist where useful.

## 17.3 Submission/evaluator checklist (P0 must be easy to grade)

Codex should produce `docs/academic/instructor-demo-guide.md` containing this exact sequence:

1. Launch app and open **Showcase**.
2. Paste the known plaintext/key vector and click Run.
3. Show displayed 4×4 state matrix and verify its column-major mapping.
4. Show initial key addition and each of the ten encryption rounds as separately selectable results.
5. Show K0–K10 separately and the optional 44-word explanation.
6. Show final ciphertext matches the reference expected output.
7. Replace inputs with an instructor-provided valid vector and show computation updates.
8. Deliberately enter invalid hex and show the clear validation message.
9. Explain how the custom AES uses lookup tables and point to the relevant source/test location.
10. Explain why the practical file-encryption workflow is separate and not part of Project 6's core rubric.

Do not promise a guaranteed grade; give a reproducible submission path.

# 18. Risks, tradeoffs, and pending approvals

## 18.1 Main risks and mitigations

| Risk | Impact | Mitigation | Blocking gate |
|---|---|---|---|
| Incomplete AES state trace or wrong column-major mapping | Fail academic requirement | Pure typed AES core + unit/FIPS tests + instructor checklist | P0 |
| Instructor later specifies a particular table strategy beyond current brief | Potential rubric change | Start with documented S-box + GF lookup tables; retain modular table adapter; change only upon new written instructor direction | Contingent; **not** a P0 blocker now |
| Attractive but generic/new unrelated UI | Undermines approved design | HEXFIELD token and screenshot parity; route-specific instruments; user visual review | P1 |
| Fake screenshots / hardcoded outputs | Misleading or academic integrity risk | Runtime computation/actual capture only | All |
| Educational AES used for real secrets | Confidentiality failure | Strict module separation, WebCrypto in practical mode | P1 |
| GCM nonce misuse | Catastrophic confidentiality/integrity risk | Fresh DEKs, unique IV per key, reviewed package fixtures and tamper tests | P1 |
| Password KDF too weak/too slow | Guessing risk or unusable mobile UX | Audited Argon2id/PBKDF2 ADR + benchmark/compatibility tests | P1 |
| `.aesx` parser accepts malicious fields | Data exposure/path traversal | Versioned bounded schema, AAD, authenticated manifest, negative tests | P1 |
| Sensitive history/sync by default | Privacy surprise | Explicit save, client-side encryption and opt-in per category | P1/P2 |
| Own E2EE protocol invented | Severe security flaws | Maintained reviewed integration, threat model, qualified review | P2 |
| Account reset falsely restores messages | Broken privacy promise | Separate key backup/recovery model and honest error states | P2 |
| Group member removal implies history erasure | False guarantee | Epoch-based future access, explicit nonrevocation of copies | P2 |
| Hosted link accidentally contains key | Secret disclosure | Ciphertext-only link, separate handoff, secure random token | P2 |
| Excessive project scope delays course submission | Miss P0 academic value | P0 hard gate and independent release | P0/P1 |
| Accessibility/motion ignored | Student exclusion | WCAG AA target, static alternate, keyboard/touch tests | All |
| Remote metadata overcollection | Privacy issue | Minimal event/retention policy and data classification | P2 |

## 18.2 Pending decisions — required vs optional

**Now resolved:** The professor’s exact Project 6 brief does not say T-tables, so the S-box + finite-field lookup-table implementation is the selected P0 interpretation (not an explicit professor endorsement). The selected brand is **HEXFIELD**, the primary appearance is **near-black with restrained citron**, and **White** remains the second optional theme. Those are not pending approval questions.

The remaining questions are **intentionally explicit**. They were not established by the 43 feature choices. None of these block beginning and completing P0.

| ID | Decision needing approval | Proposed default | When it blocks |
|---|---|---|---|
| **Q3** | What is P2's intended audience? Real public users versus private academic deployment/demo? | Real product **design target**, but no public security claim until reviewed | Before P2 infrastructure/security architecture |
| **Q4** | Hosting provider, domain, budget, usage quota and data region? | Provider-neutral design; ask before provisioning billable resources | P2 deployment |
| **Q5** | Which vetted E2EE protocol/library and exact safety model for groups/devices? | Evaluate maintained HPKE/MLS-compatible implementations and protocol choices; conduct security review; no custom ratchet | **Hard P2 blocker** |
| **Q6** | What client-side protected key backup/recovery model is acceptable? | User-held recovery secret or authorized device handover; no hidden server escrow | P2 key recovery |
| **Q7** | Final `.aesx` serialization/KDF/streaming format and compatibility version? | Freeze AESX-1 via ADR, test fixtures; prefer secure reviewed password KDF | Before P1 production package release |
| **Q8** | Exact file/batch limits and cloud capacity? | 25 MiB/file provisional, measured batch cap, cloud quota set by deployment | P1 large file / P2 hosting |
| **Q9** | Link access-log retention, encrypted message retention, device limits, group size? | Minimal retention, short TTL, small starter group cap; publish before launch | P2 policy |
| **Q10** | Final mastery threshold and accessibility accommodations? | 85% target, validated answer bank, targeted practice and unlimited retries | P1 lesson release |
| **Q11** | Brand domain/logo/trademark rights for HEXFIELD? | HEXFIELD selected working public product name; domain/trademark check before public launch | P2 public branding |
| **Q12** | Is source code meant to be public/open-source or private course submission? | Private repo during development, no embedded secrets; ask before release | Public distribution |

**Priority for questions:** **Do not re-ask the already answered Project 6 or HEXFIELD visual questions.** P0 can proceed without any further user answer. Q7 is a P1 cryptographic format review checkpoint; Q3–Q6, Q9 and hosting/budget choices are P2-only launch decisions. User already approved the full product vision; do not reopen minor aesthetics as a questionnaire.

## 18.3 Decisions Codex may make independently

- Component names, internal module boundaries consistent with the plan, exact route library, linting tools, CSS implementation details, input focus handling, pure-helper APIs, icon library, minor spacing and typographic sizes (provided HEXFIELD design remains recognizable), test fixtures, CI structure and nonsecret state management.
- Appropriate initial P0 deployment (local dev/static build) without external billing.
- Small accessibility improvements or visual refinements that do not change the agreed UX.
- Optimizing code/data layout, lazy-loading, typed schemas and testing architecture.

**Codex must not decide alone:** adopting a new trusted decryption party, storing unwrapped keys, custom E2EE protocol, claiming certified security, publishing user data/keys, opening billable infrastructure without authorization, changing course requirement interpretation without noting ambiguity, or replacing the approved HEXFIELD visual language.

# 19. Reference materials and provenance

## 19.1 User-provided / conversation source material

1. **`EECE 455-632 project list FALL 2026.pdf`** — original university assignment; specifically **Project-6 Simple-Operations AES**. Project 7 distinct and adjacent, not automatically part of Project 6.
2. **`HEXFIELD — Interactive Cryptography Experience`** — `hexfield_interactive_concept.html`, selected interactive design prototype. Contains real educational AES-128 calculations and a limited local WebCrypto GCM demonstration, but **not** production `.aesx` interoperability or real P2 backend services.
3. **`hexfield_design_research.md`** — concept research, PhET/Mathigon/Brilliant/Bret Victor-inspired learning patterns, usability testing ideas, and precise real-versus-simulated HTML boundaries.
4. **`AES_Studio_Product_Design_V1.md`** — all 43 confirmed choices and consolidated earlier security, phase, curriculum and sitemap contracts; later HEXFIELD branding/navigation supersedes earlier AES Studio theme/sidebars, not feature scope.
5. Current conversation product decisions: guest-first; dual local/online sharing; adaptive Key Center, learning/mastery, full Playground, privacy-first notifications/sync/device/recovery, Messenger, Showcase and complete P0/P1/P2 vision.

## 19.2 Public technical standards and authoritative references

- **NIST FIPS 197 (updated 2023), Advanced Encryption Standard:** https://csrc.nist.gov/pubs/fips/197/final — canonical AES specification, rounds, state and key expansion.
- **NIST SP 800-38D, GCM/GMAC:** https://csrc.nist.gov/pubs/sp/800/38/d/final — authenticated encryption and nonce/tag rules. As of November 2026 NIST has opened a revision process (June 2026 pre-draft call); treat a proposal as a proposal until a final revision is published: https://csrc.nist.gov/news/2026/gcm-and-gmac-block-cipher-modes-of-operation .
- **MDN Web Crypto SubtleCrypto:** https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto — secure-context and API behavior, with implementation/browser compatibility checks.
- **RFC 9180, Hybrid Public Key Encryption (HPKE):** https://www.rfc-editor.org/rfc/rfc9180 — per-recipient key protection reference; not a full messaging protocol by itself.
- **RFC 9420, Messaging Layer Security (MLS):** https://www.rfc-editor.org/rfc/rfc9420 — group E2EE/key establishment standard; use a reviewed maintained implementation and protocol integration.
- **RFC 9750, MLS Architecture:** https://www.rfc-editor.org/rfc/rfc9750 — group messaging architecture context.
- **OWASP Application Security Verification Standard (ASVS):** https://asvs.owasp.org/ — modern web application verification framework; adapt the actual relevant requirements.
- **W3C WCAG 2.2:** https://www.w3.org/TR/WCAG22/ — accessibility requirements for keyboard, focus, contrast, motion and interactive controls.
- **PhET research:** https://phet.colorado.edu/en/research — interactive simulation design inspiration.
- **Mathigon for teachers:** https://mathigon.org/teachers — interactive manipulatives and lessons.
- **Brilliant:** https://brilliant.org/about/ — learning by doing product inspiration.
- **Bret Victor's Explorable Explanations:** https://worrydream.com/ExplorableExplanations/ — connected explanations and models.
- **NN/g progressive disclosure:** https://www.nngroup.com/articles/progressive-disclosure/ — progressive detail for novice and advanced learners.

**Citation integrity:** These sources support technical standards and design inspiration, not an endorsement or certification of HEXFIELD. User agreement and prior product discussions establish product choices; standards establish implementation safety constraints.

# 20. Copy-ready Codex kickoff prompt

Use the following prompt **together with this Markdown file, the HEXFIELD HTML, the course PDF, and the earlier V1 design doc**. The prompt below is intentionally concise because all requirements and acceptance criteria are in this master plan.

> You are implementing **HEXFIELD**, a fully-featured, original, black/citron interactive cryptography workshop. Read `HEXFIELD_Master_Implementation_Plan_FINAL_v2.md` completely before making changes. Inspect the actual `hexfield_interactive_concept.html` and the original `EECE 455-632 project list FALL 2026.pdf` (Project 6) and preserve the selected HEXFIELD design language. **Do not replace it with a standard sidebar/dashboard template.**
>
> Build **P0, then P1, then P2** according to the master plan. P0 must first pass the exact academic AES-128 lookup-table rubric: strict hex block/key, actual 10-round computation, initial AddRoundKey, individual round outputs, individually expanded round keys, correct column-major 4×4 hex matrix, independent verification and a working Project Showcase. All results must be computed, not hardcoded screenshots.
>
> Next build the complete student/local experience (full Visual Lab Watch/Explore/Deep Dive, Key Schedule, nine-module Academy, Playground Compare/Avalanche, verified exercises, real WebCrypto AES-GCM file/text/batch package encryption, guest Receive Center, Key Center, local Vault, help/search, offline and accessible mobile/desktop UX). Do not use the educational AES implementation for real file security.
>
> Finally build the connected P2 product (accounts/passkeys, device and recipient identity trust, reviewed E2EE 1:1/group messaging, attachments, controlled hosted encrypted shares, opt-in ciphertext cloud sync, privacy-first notifications, protected recovery). **Do not invent a custom messaging security protocol or label connected features secure without a documented threat model, reviewed protocol and passing security tests.** Stop behind a clear security-approval gate if those high-risk choices remain unresolved, but continue safe independent work.
>
> Keep a persistent `PROGRESS.md`, `TESTING.md`, `OPEN_QUESTIONS.md`, architecture ADRs, changelog, tests and accurate screenshots. After every meaningful milestone run real tests and update status. Ask me only decision-changing questions that cannot reasonably be resolved from the plan; offer a recommendation, and do not repeat questions the plan already answers. Never pretend a mock action worked, never fabricate screenshots or verification, never store or log raw private data by default. Work toward the **entire project**, not a superficial static demo; maintain phase gates and a reproducible handoff.
>
> Start by auditing the repository and source artifacts, creating the architecture skeleton and working progress log, then implement **P0.1**. Report exactly what you inspected, what is working, what you tested, and what remains.

---

## Closing checklist for the implementer

- [ ] Read source assignments and current HTML rather than assuming the prototype is a release.
- [ ] Preserve **HEXFIELD** naming and original black/citron interaction design.
- [ ] Respect all 43 prior feature commitments through mapped routes/capabilities.
- [ ] Keep P0, P1 and P2 as distinct verified release gates.
- [ ] Implement and verify actual lookup-table AES-128 before visual embellishment.
- [ ] Build exercises and animations from real computed mathematical states.
- [ ] Treat practical `.aesx` + local GCM as a separate verified crypto domain.
- [ ] Never fabricate a secure Messenger by only attaching ciphertext to a chat interface.
- [ ] Implement explicit local/cloud/key custody, recipient trust and recovery states.
- [ ] Provide genuine desktop/mobile/browser test evidence.
- [ ] Maintain progress and open-decision documents as work proceeds.
- [ ] Deliver an original, understandable, polished, maintainable application—not a one-page mockup.


# 21. Final locked Project 6 contract and demonstration checklist

This section is the **final authoritative academic interpretation** based on the professor's exact words supplied on 23 November 2026, not a creative extension or an invented rubric.

> Project-6. Simple-Operations AES  
> Implement AES-128 using lookup tables.  
> The software should be able to show the results for each round separately and the key expansion for each round separately.  
> The software should take inputs of the Message and Key in Hexadecimal and it should display the results in Hexadecimal as a State of (4 by 4) byte Matrix.

## 21.1 Requirement-to-visible-evidence matrix

| Lecturer's statement | Implementation requirement | What an instructor can inspect without source-code knowledge | How Codex verifies it |
|---|---|---|---|
| AES-128 | Real 16-byte block + 16-byte key algorithm, 10 rounds | Enter any valid hex pair, run it, view round-by-round ciphertext | Known-answer and randomized independent reference tests |
| Using lookup tables | Literal AES S-box, precomputed table-driven GF products for MixColumns, inspectable round constants | Optional educational S-box browser and a short “Lookup tables used” explanation in Showcase | Unit tests for all 256 table entries, explicit source review and documentation |
| Each round separately | Round 0 initial AddRoundKey, labeled rounds 1–10; immutable results after compute until new run | Click 0, 1, 2, …, 10; see their separate 4×4 matrices and serialized hex | Trace length = 11; direct byte-by-byte checks vs known reference |
| Key expansion for each round separately | Derive exactly 44 32-bit words; present round keys K0–K10 | Choose any K; see 4×4 matrix + hex; optional word derivation | 44 words, 11 keys, correct FIPS schedule tests |
| Hex message and key | Exactly 32 hex digits per field for one AES block | Independent inputs, clear errors on too short/long/non-hex | Boundary and invalid-input tests |
| Hex 4×4 matrix results | Column-major 16-byte AES state, each cell two uppercase hex digits | Clearly labeled rows/columns; final Round 10 matrix | Serialization/mapping test: `matrix[r][c] = bytes[4*c+r]` |

**Note:** “Using lookup tables” does **not** explicitly say “AES T-tables.” Use the documented S-box + finite-field lookup-table interpretation and preserve code modularity for future professor clarification. T-table support is **not a delivery prerequisite** unless the instructor later supplies additional written instructions.

## 21.2 Standard expected output and matrix, correctly oriented

Use the following public AES-128 known-answer test in onboarding, verification, browser tests and the instructor demo:

```text
Message  00112233445566778899AABBCCDDEEFF
Key      000102030405060708090A0B0C0D0E0F
Output   69C4E0D86A7B0430D8CDB78070B4C55A
```

When the output is displayed **as a 4×4 column-major byte state**, the final matrix must be:

```text
      C0  C1  C2  C3
R0    69  6A  D8  70
R1    C4  7B  CD  B4
R2    E0  04  B7  C5
R3    D8  30  80  5A
```

The original master key `K0` must display as:

```text
      C0  C1  C2  C3
R0    00  04  08  0C
R1    01  05  09  0D
R2    02  06  0A  0E
R3    03  07  0B  0F
```

**Warning for Codex:** Never display the first 16 serialized bytes row by row as `69 C4 E0 D8` in the top row; that is *column*-serialization, not the correct visual row layout. The serialization invariant is `state[row, column] = bytes[4 × column + row]`.

A useful second oracle is the AES-128 **all-zero** case:

```text
Message  00000000000000000000000000000000
Key      00000000000000000000000000000000
Output   66E94BD4EF8A2C3B884CFA59CA342B2E
```

Both values are independently established AES-128 reference outputs, not “passes” unless the actual program computes and compares them.

## 21.3 Tables, round ordering, and key-schedule proof

- S-box: 256 correct bytes, indexed by the incoming byte; for example `SBOX[0x00] = 0x63` and `SBOX[0x53] = 0xED`.
- Field products: table-driven `×02` and `×03` in AES's `GF(2^8)` polynomial basis; tables are generated/verified once and defined deterministically. Test every entry against an independent field-multiplication oracle, including values requiring reduction modulo `0x11B`.
- Round constants: correct `Rcon` sequence used every fourth word for AES-128.
- Initial step: `state0 = plaintext XOR K0`.
- Rounds 1–9: `SubBytes → ShiftRows → MixColumns → AddRoundKey`.
- Round 10: `SubBytes → ShiftRows → AddRoundKey`, **without** `MixColumns`.
- Key expansion: `w[0]…w[43]`; `K[r]` comprises `w[4r]…w[4r+3]` for `r = 0…10`.
- Keep UI stage terminology distinct from *round result*. An intermediate `SubBytes` state is **not** the final result of that round.
- Stage-level before/after animations are valuable for the product and should be fully correct, but they are not extra text in the Project 6 assignment.

## 21.4 Precise grader walkthrough

1. Start the application on a clean device or clean browser profile; **do not require an account**.
2. Open **Project Showcase → Free Testing**, with `Message` and `Key` clearly labeled and both editable.
3. Paste the reference plaintext/key; run the actual computation and reveal the 32-character ciphertext.
4. View **Round 0 (Initial AddRoundKey)** and click through **Rounds 1–10**. Every round must be independently selectable and show **its own 4×4 hexadecimal matrix**.
5. Open the **Key Schedule** and click **K0–K10** individually, with the 11 corresponding 4×4 matrices. Show the 44 words/derivations when requested.
6. View the result from Round 10 and compare it against the reference ciphertext. Open the operation order for Round 10 and confirm MixColumns is absent.
7. Replace the key and plaintext with another valid vector; verify no prior output is reused or left stale.
8. Test invalid hex; see inline field errors that identify the issue without corrupting the last valid computed trace.
9. Demonstrate where the literal lookup tables and their test files live in the repository.
10. Provide test command outputs and genuine screenshots—not recreated or altered evidence.

## 21.5 P0 “ready for submission” checklist

- [ ] AES-128 algorithm is computed for any valid input pair, not a fixed reference slide.
- [ ] The S-box and GF multiplication lookup tables are inspectable; table tests pass.
- [ ] The initial AddRoundKey and all ten end-of-round outputs are independently accessible.
- [ ] All 11 round keys and the 44-word schedule are computed and accessible.
- [ ] Every state and round key is rendered as a 4×4 array of two-digit hex bytes with correct mapping.
- [ ] Input error messages are accurate, focusable, and do not silently pad/convert/truncate.
- [ ] The standard and zero vectors pass, and additional independent oracle comparisons pass.
- [ ] Round 10 demonstrably omits MixColumns.
- [ ] Showcase Guided and Free modes operate without login or network after initial resources are available.
- [ ] A course evaluator can complete the walkthrough without touching the Messenger, Vault or cloud features.
- [ ] Source code, README, test logs, screenshots and requirement checklist reflect what actually works.

# 22. Concrete Codex task sequence and verified gates

This supplements the main work-breakdown in Section 16 with a **file-/interaction-level execution order**. It does not replace the detailed P0/P1/P2 chapters.

## 22.1 F0 — Foundation and baseline audit

| Task | Concrete work | Definition of done |
|---|---|---|
| F0.01 | Unpack handoff, read entire plan and course excerpt, inspect baseline HEXFIELD HTML | `docs/decisions/baseline-audit.md` identifies **real**, **demo**, and **missing** features |
| F0.02 | Initialize strict TypeScript repo, unit/E2E test runners, formatter/linter, CI | Fresh install, build, one sample unit test and one smoke E2E test pass |
| F0.03 | Establish brand tokens, route skeleton, typed domain boundaries | No fixed global left sidebar; HEXFIELD is visually recognizable on desktop/mobile |
| F0.04 | Add progress and architecture records | `PROGRESS.md`, `TESTING.md`, `OPEN_QUESTIONS.md`, ADR index and README exist |

## 22.2 P0 — Ordered implementation tickets

| Task | Concrete work | Required tests/demonstration |
|---|---|---|
| P0.01 | Strict 32-hex parser, `Uint8Array` byte helpers, serializer | 16-byte / 32-hex contract; invalid input matrix |
| P0.02 | Column-major 4×4 renderer and conversion | All 16 displayed cells match `4c+r` indexing for two vectors |
| P0.03 | S-box and ×02/×03 precomputed lookup tables | Each entry checked against independent mathematical function; no hardcoded AES ciphertext path |
| P0.04 | SubBytes, ShiftRows, MixColumns, AddRoundKey pure functions | FIPS/example operation tests and round-trip invariants as appropriate |
| P0.05 | Full 44-word key expansion | K0/K1/K10 fixtures, exactly 44 words and 11 keys |
| P0.06 | One full-block AES-128 encryption function | Standard/zero vectors + randomized independent oracle comparison |
| P0.07 | Structured execution trace including Round 0 and rounds 1–10 | Every stage comes from actual computation; correct final-round omission |
| P0.08 | Reactive `Message` + `Key` hex input form | Enter valid/invalid inputs and recompute without stale or forged states |
| P0.09 | State matrix, per-round selector, key gallery | 11 round states, 11 round keys, keyboard and mobile tests |
| P0.10 | Independent verification and first-mismatch label | Fails on purposely corrupted test fixture, never auto-passes |
| P0.11 | Showcase Guided/Free, accurate evaluator script | Instructor can execute Section 21.4 within one focused workflow |
| P0.12 | Documentation, build, offline-ready static release, screenshots | ACAD-01…07 acceptance gate signed in `docs/academic/project-6-requirements.md` |

Do not build fake interactive Lab animations before P0.06 establishes real data. Do not postpone key expansion just because the ciphertext test passes; **the professor requires key expansion per round**.

## 22.3 P1 — Ordered feature tracks

| Track | Work items | Evidence |
|---|---|---|
| P1-A Visual System | Fully bespoke dark HEXFIELD, optional White, mobile/keyboard/reduced motion, discoverability, route-aware top navigation | Screenshot comparisons, accessibility smoke tests, novice usability task |
| P1-B Interactive Lab | Watch/Explore/Deep Dive, correct byte-selection, meaningful row/column animations, inverse decryption where included | Correct states for arbitrary inputs; no symbolic but false transformations |
| P1-C Key Explorer | Word derivations, `RotWord/SubWord/Rcon/XOR`, selected round coupling | Derivation steps verified against key schedule |
| P1-D Academy | Nine full modules, guided steps, hints, exercises, scoring, mastery ≥85% provisional, local progress | Every answer independently validated and error feedback educational |
| P1-E Playground | Single Run, Compare, Avalanche, Hamming-distance charts, export with redaction | Two real independent AES executions and reproducible reports |
| P1-F Practical Crypto | Native AES-128-GCM, reviewed AESX-1 container, generated/manual/password access | File/text/batch round-trip, tamper, wrong-secret, malformed-header and boundary tests |
| P1-G Local Product | Receive, local Vault, opt-in history, Key Center, offline-first tools and help | No unwanted sync/storage; predictable offline behavior |
| P1-H Refinement | Browser compatibility, contrast/motion, performance, errors, data classification | End-user walkthrough and release evidence |

## 22.4 P2 — Ordered security-sensitive tracks

| Track | Work items | Required approval/test gate |
|---|---|---|
| P2-A Architecture & threat model | Decide actual deployment audience, protocol/library, data region, budget, key custody/recovery and retention ADR | User approval **before claiming secure connected deployment** |
| P2-B Accounts/devices | Optional signup, passkeys/fallback, session list, revocation, sender/recipient identity fingerprint | Authentication tests + cryptographic identity substitution tests |
| P2-C Ciphertext services | Authorized message/attachment storage, quotas, download tokens, authorization, deletion | Cross-user access denial/IDOR, rate limits, audit trails without secret leakage |
| P2-D Direct chat | Maintained vetted E2EE integration, direct delivery, attachments, optional receipts, search/edits/deletion | Multi-client end-to-end, offline, tamper and compromised-session tests |
| P2-E Groups | Membership and epoch changes, per-device key access and history rules | Remove/add/compromise/offline participant tests |
| P2-F Hosted sharing | Expiring/revocable/download-limited encrypted links, metadata privacy, access history | Expiration and revocation enforce **future hosted** access only |
| P2-G Cloud and recovery | Opt-in encrypted sync, conflict preservation, device migration, recovery without hidden escrow | Local-only data never syncs silently, encrypted recovery tested |
| P2-H Notifications and release | Privacy-first alerts and real status semantics, abuse control, security/operations review | No fabricated read/decrypted claims; independent security review appropriate to exposure |

If one P2 security decision blocks a risky operation, **continue safe independent work**, but document the blocker and keep the feature non-operational/clearly labelled. Do not substitute mock encryption or silently delete the requirement.

## 22.5 Mandatory test commands and evidence categories

Exact package-manager syntax may vary, but all of the following categories must have real runnable commands and green results before the corresponding gate:

```text
P0 unit:   strict hex, table contents, field arithmetic, round functions, key expansion
P0 crypto: standard/zero known-answer vectors, independent randomized reference oracle
P0 UI:     custom input and key, 11 outputs, 11 keys, 4×4 row/column checks
P0 E2E:    real screenshots of Free Testing, each round selector and K0…K10 gallery
P1 crypto: AEAD encrypt/decrypt, authentication failures, AESX-1 parser fuzz/negatives
P1 UX:     Academy 9 modules, Lab animated/static, Avalanche computed, accessible flows
P1 offline: reload and continue without network, local data preferences, opt-in export
P2 auth:   sessions, roles, recipient key changes, device approval and revoked access
P2 data:   cross-account isolation, hosted link expiration/caps, sync conflicts and privacy
P2 E2EE:   actual client-to-client ciphertext transfer, group membership and key epochs
```

Every screenshot is a capture from the *running app*, not a generated or edited substitute. For every failed command, record the failure and fix it; do not write a false pass label.

# 23. V2 change log and approvals before launch

## 23.1 What V2 changes from the previous V1 plan

| Area | V1 ambiguity / risk | V2 resolved direction |
|---|---|---|
| Academic scope | T-tables asked as a possible P0 gate | **No T-table requirement stated.** Use S-box + GF multiplication lookup tables; contingent only on later instructor wording. |
| Assignment versus additions | Other AES assignments described per-stage/avalanche features | Explicitly reserve the exact professor requirements for **P0**, with added animations and avalanche in **P1**. |
| Round visibility | Could be interpreted as intermediate animations only | Explicit **Round 0 + end-of-round 1–10**, independently selected; stage views are separate. |
| Key schedule visibility | Could be reduced to a flat 44-word dump | Explicit **K0–K10** separate 4×4 displays + 44-word derivation view. |
| Matrix orientation | Easy to confuse serialized bytes with 4×4 rows | Added exact verified example matrices and `bytes[4c+r]` invariant. |
| Grader demonstration | Generic portfolio flows might obscure course rubric | Locked 10-step instructor walkthrough and no-login requirement. |
| Resolved design choices | Black/White and HEXFIELD name appeared as open | Locked HEXFIELD / dark citron as selected; White is the previously accepted second theme. |
| Implementation handoff | Generic task list could encourage mock UI before math | Added concrete P0.01–P0.12 and P1/P2 work tickets with test evidence. |
| Security | P2 connected product is much riskier than academic P0 | Explicit P2 threat-model/protocol/approval gate; no false E2EE or recovery claims. |
| Documentation version | Old prompts referred to v1 filename | Updated kickoff and source precedence to **this V2 master**. |

## 23.2 The status of product decisions

**Already agreed, do not ask again:** HEXFIELD name, black/citron design direction, no fixed left sidebar, connected Workbench/Lab/Academy/Playground/Showcase/Vault/Exchange architecture, complete P0/P1/P2 vision, all 43 feature choices, guest-first learning, round/key exploration, adaptive learning/mastery, locally encrypted packages, recipient flows, group messaging as a product target, transparent sync/recovery, privacy-first notifications and link management.

**Engineering defaults Codex may choose with an ADR:** React/TypeScript/Vite, test runner, CSS organization, route library, pure AES data types, nonsecurity UI refinements, performance and accessibility implementation. Exact third-party package versions must be checked at implementation time.

**Decisions still genuinely pending, but not P0 blockers:**

1. **P1 package compatibility/security:** final AESX-1 binary/canonical serialization, protected payload layout, password KDF and key-wrapping scheme; freeze with fixtures and negative tests before releasing production packages. Codex can propose a reviewed default and record the ADR.
2. **P1 practical limits:** actual file/batch size defaults based on memory benchmarks; 25 MiB/file remains a provisional starting guardrail, not a promise of unlimited streaming.
3. **P2 product exposure:** public Internet product versus restricted academic/private deployment. The threat and abuse model differ significantly.
4. **P2 cryptographic identity and vetted messaging protocol:** user-approved protocol/library, device trust/verification, group membership, recovery and independent review. **This is a hard security gate.**
5. **P2 operations:** hosting provider, billable budget, domain/trademark checks, data residency, quotas, retention of content and metadata, public/open-source policy. Obtain explicit approval before purchasing/provisioning or public launch.

**Default recommendation:** Build and thoroughly verify P0 first. Build the full P1 student product second. Document P2 architecture and UI requirements now; complete connected functionality only with proper security and deployment decisions. No need to make the user answer P2 hosting/protocol questions merely to start the university deliverable.

## 23.3 What not to change

- Do **not** replace HEXFIELD with AES Studio, SIFR or MORPH, nor recreate generic violet-card/dashboard screens.
- Do **not** add a fixed global sidebar. Preserve accessible visible navigation and task-specific contextual workspaces.
- Do **not** weaken the course requirement to a single final ciphertext or omit per-round expanded keys.
- Do **not** switch the core academic AES-128 implementation to AES-192/256, ECB file mode, or an unrelated cryptography library that hides all internal operations.
- Do **not** use the custom table-driven educational AES for real-world confidential files/messages.
- Do **not** invent a custom E2EE messaging protocol, store unprotected secrets in ciphertext blobs, or promise impossible deletion/recovery.
- Do **not** mark a phase complete because only its pages render; require actual functionality and passing independent tests.

## 23.4 Required final deliverables to the user

At each P0/P1/P2 gate Codex must provide:

1. Source code, pinned dependencies and fully reproducible setup/run instructions (Windows where feasible).
2. `PROGRESS.md`, `TESTING.md`, `OPEN_QUESTIONS.md`, `CHANGELOG.md` and meaningful ADRs.
3. Working app and genuine desktop/mobile screenshots of its actual state.
4. Tests executed and exact results, including independent reference checks.
5. A feature-by-feature acceptance summary distinguishing **working**, **limited**, **blocked** and **not built**.
6. User-observable demo instructions plus privacy/security limitations.
7. No release claims that exceed the evidence. An education project is not automatically a production-grade secure messenger.

**This V2 master is the implementation source of truth. Do not repeat already resolved assignment questions.**

---

**End of HEXFIELD Full Project Implementation Master Plan V2.0 — academic wording confirmed; connected security/deployment decisions remain gated.**

