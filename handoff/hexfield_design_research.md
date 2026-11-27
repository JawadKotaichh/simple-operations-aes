# HEXFIELD — Interactive Cryptography UI Exploration

**Date:** 23 November 2026  
**Status:** Design concept for discussion, not approved product branding or an audited application.  
**Deliverable:** `hexfield_interactive_concept.html` — a self-contained interactive prototype.  
**Prior designs:** AES Studio, SIFR, and MORPH remain untouched.

## The design problem

The earlier drafts were recognizable as generic product dashboards: a sidebar or header, hero headline, feature cards, and a cryptography illustration. They did not make the AES algorithm itself the primary interaction. The replacement should be memorable but still allow a first-year learner to find the next action without decoding an experimental navigation scheme.

## What the research suggests

| Reference | Supported observation | Adaptation to HEXFIELD |
|---|---|---|
| PhET Interactive Simulations — [PhET Research](https://phet.colorado.edu/en/research) | Interactivity, dynamic feedback and exploration contribute to productive simulation design; implicit scaffolding is central. | Click a byte to reveal a relevant transformation, inspect the actual state, and follow a controlled round timeline. |
| Mathigon — [Virtual manipulatives and interactive courses](https://mathigon.org/teachers) | Learners can directly manipulate mathematical objects, not merely view a pre-recorded diagram. | The 4×4 state matrix is an interactive object; row shifts, S-box values, GF contributors and XOR bits can be inspected. |
| Brilliant — [Learning by doing](https://brilliant.org/about/) | Learners solve short interactive problems and receive timely feedback; courses progress from foundations to more complex material. | Academy has nine connected modules: Learn → Watch → Try → Review, with conceptual checks and a mastery challenge. |
| Bret Victor — [Explorable Explanations](https://worrydream.com/ExplorableExplanations/) | Let a reader change a model or parameter and see the implications in context; connect explanation to a working representation. | Students edit plaintext or keys, change rounds, or flip a bit; a single AES engine supplies the calculated consequences. |
| 3Blue1Brown — [About](https://www.3blue1brown.com/about/) | Meaningful animation should reinforce the explained idea, not move objects gratuitously. | Operation-specific deeper views explain S-box lookups, ShiftRows mapping, MixColumns contributors and XOR bit patterns. |
| Nielsen Norman Group — [Progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) | Reveal advanced complexity when users need it, rather than competing for attention on first contact. | Default Lab shows one transformation and its selected byte. Deeper derivations, schedules, reports, and advanced security controls appear contextually. |
| W3C — [WCAG 2.2: Animation from interactions](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions) | Motion triggered by interaction should respect reduction preferences unless it is essential. | Reduced-motion preference, pause/play, no essential information conveyed by motion alone, standard buttons and visible focus. |
| Retrieval practice research — [Stepwise worked examples (2025)](https://doi.org/10.1016/j.learninstruc.2025.102196) | Stepwise retrieval during worked-example learning can improve retention and delayed problem-solving in the studied setting. | Each lesson transitions from a worked example to a short independent question and explanatory feedback; no claim that this exact app has been shown to improve test scores. |

These are design inspirations, not evidence of a controlled evaluation of HEXFIELD. No student usability study has been completed yet.

## The proposed product identity

**Working name:** HEXFIELD. The name combines hexadecimal byte notation with finite-field AES arithmetic. It is a design placeholder, not a legal/trademark clearance. The appearance uses near-black backgrounds, warm white text, a limited acid-citron accent used to identify the active byte/stage, technical monospace for computed values, and restrained serif italics in editorial headings. No fixed navigation sidebar, purple SaaS gradients, generic metric dashboard, or scrolling promotional hero is required.

### Primary experiences

1. **Explore** — Interactive AES Visual Lab with round 0–10, operation stages, state matrices, individual byte inspector, S-box/GF/XOR deep dives, all 11 expanded round keys, and independent known-answer verification. Source: one shared in-browser lookup-table AES-128 engine.
2. **Learn** — Nine-module Academy with Learn/Watch/Try/Review, short checks, mastery progress, a nine-question challenge, and contextual links back into the Lab.
3. **Experiment** — Avalanche comparison with a selectable plaintext or key bit, synchronized round matrices, actual calculated Hamming distances, and redacted JSON reports.
4. **Protect** — Practical AES-128-GCM local text/file/batch package demo using browser Web Crypto, independent from the educational engine; generated/manual/password-based unlock choices; explicit separate key disclosure.
5. **Exchange** — Conceptual, non-networked direct/group Messenger, educational cryptographic inspector, and links to share controls. This is intentionally not represented as functioning secure communication.
6. **Showcase** — P0 instructor-focused walkthrough, arbitrary block inputs, ten rounds plus initial AddRoundKey, round keys and final output.

**Contextual utilities:** Crypto Vault (safe local summary, simulated link manager, simulated sync/recovery, Key Center and device identity), notifications, settings, global command/help search, and an editorial first-visit starting point reachable via the wordmark.

## Phase map

- **P0: Course foundation** — Lookup-table AES-128, strict 32-hex block/key, 11 round keys, correct 4×4 column-major matrices, separate round results, reference verification and Showcase.
- **P1: Full learning & local experience** — Academy, sophisticated Visual Lab, Playground, AES-GCM local file/text workflows, guest use and local vault.
- **P2: Connected experience** — Real identity/device lifecycle, secure end-to-end protocol review, direct/group messaging, hosted ciphertext links, protected sync and notification semantics.

## Real, simulated and provisional behaviors in the HTML

**Calculated:** AES-128 block encryption using a JavaScript S-box lookup table, key expansion and all intermediate stage states; key schedules; FIPS reference ciphertext; avalanche bit differences; conceptual quiz feedback. The AES-128 engine has been checked against 100 random AES-128 single-block comparisons to Node.js's cryptographic implementation.

**Browser Web Crypto demonstration:** AES-128-GCM encryption/decryption of local text and small selected files, with an authenticated JSON **demo format**, fresh nonce, generated/manual key or salted password derivation. It is intended to illustrate UX; it is not a reviewed production cryptographic package format, E2E messenger, or final `.aesx` standard. File demo total size limit: 5 MB. The secret is never embedded in the demo package.

**Simulated:** Online messaging, group key changes, hosted link creation and revocation, delivery/read receipts, cloud synchronization, identities, device approval and account recovery. Messages added in Exchange never leave the browser.

**User choices still open:** Name, accent palette, relative visual density, exact motion language, detailed curriculum exercises, feature terminology, and whether the initial home entry should present a choice or land inside the AES Lab.

## User testing to do before design freeze

Ask at least a novice, a student familiar with AES, and a course instructor to perform: find the S-box mapping for 0x00; explain a ShiftRows movement; test an arbitrary block/key; find K10; verify a test vector; flip one input bit; locate the file receiver; understand why a secure link does not contain a decryption key. Track completion, navigation errors, unnecessary clicks, comprehension and accessibility, then iterate the prototype rather than assuming it is automatically the “best” design.
