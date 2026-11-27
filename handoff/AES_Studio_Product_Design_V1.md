# AES Studio — Product Design Blueprint V1

**Version:** 1.0 — consolidated design baseline  
**Date:** 21 November 2026  
**Status:** V1 design baseline prepared for user review; **not an implementation authorization or a security certification**  
**Course:** EECE 455/632 — Project 6, *Simple-Operations AES*  
**Design decisions:** 43 of 43 major decisions confirmed  
**Product model:** complete vision, deliberately staged as P0 / P1 / P2  
**MagicPath project:** AES Studio — Obsidian & White Interactive Product (existing project 474839218238132224)

> **Product promise:** *Understand the cipher. Protect the message.*  
> A coherent learning, experimentation, and practical-cryptography experience. AES Studio exposes the inner workings of AES-128 while maintaining honest boundaries around real-world encrypted files and messaging.

## 1. Executive design decision

The complete product vision is **retained**, not reduced to the course assignment. All eight primary destinations remain in the design. Work is phased to keep the university rubric non-negotiable, to deliver a meaningful educational and local-encryption product next, and to reserve substantially more complex networked encryption capabilities for the final phase.

| Phase | Purpose | Principal scope | Exit gate |
|---|---|---|---|
| **P0 — Academic Foundation** | Prove correct Project 6 behavior | Lookup-table AES-128, round output, round keys, 4×4 hex state, test vectors, academic Showcase | Instructor-facing demonstration on arbitrary valid inputs; independently verified outputs |
| **P1 — Educational & Local Product** | Deliver a complete local study and file experience | Visual Lab, Academy, Playground, local authenticated file encryption, Receive Center, manual Key Center, local Vault, accessible responsive UI | Learning journeys and local encrypt/decrypt workflows tested without misleading security claims |
| **P2 — Connected & Collaborative Product** | Support accounts and encrypted sharing | Messenger, group chats, hosted secure links, account/device management, encrypted cloud vault, sync and notifications | Threat model, key custody, identity and device recovery reviewed; privacy/security testing before production claims |

**Cross-cutting principle:** usability, accessibility, protection of sensitive data, honest status labels, and correctness checks apply to any phase where a feature is made available. P2 is an enhancement tier, not permission to cut corners on secure encryption in P1.

## 2. Academic source and exact rubric coverage

The user-provided course document **“EECE 455-632 project list FALL 2026.pdf,” Project 6, pages 2–3**, specifies:

- Implement **AES-128 using lookup tables**.
- Display each encryption round's result **separately**.
- Display expanded keys for each round **separately**.
- Take **hexadecimal message and key** inputs.
- Display hexadecimal results as a **4×4 byte-state matrix**.

**Important boundary:** Project 7 in the same course list separately specifies within-round step-by-step exploration, avalanche analysis, and 44-word key expansion. We choose to offer finer-grained AES operation traces and avalanche experiments as value-added teaching capabilities; **they must not be misrepresented as additional written requirements of Project 6**. AES-128 has 44 expanded 32-bit words and 11 128-bit round keys as a mathematical property even though Project 6 itself does not state the number 44.

### P0 acceptance contract

1. The input plaintext is exactly 16 bytes / 32 hexadecimal characters; the AES-128 key is exactly 16 bytes / 32 hexadecimal characters. Invalid lengths and characters yield useful errors.
2. The educational engine is a custom **lookup-table** AES-128 block-cipher implementation, with visible S-box and appropriate lookup-based operations. *Open instructor clarification:* does “lookup tables” specifically require AES T-tables, or are S-box and GF-multiplication lookup tables acceptable?
3. State is consistently mapped as `state[row][column] = inputBytes[4 × column + row]` and shown as four rows and four columns.
4. The initial AddRoundKey is distinct from rounds 1–10. Rounds 1–9 perform SubBytes → ShiftRows → MixColumns → AddRoundKey; round 10 omits MixColumns.
5. Each round's resulting state is inspectable and labelled, and all 11 round keys are inspectable individually. The full 44-word expansion and its derivation are a V1 educational enhancement.
6. The terminal ciphertext displays a 32-digit hexadecimal string **and** its 4×4 byte-state representation.
7. Computation responds to arbitrary valid inputs; it is not a precomputed animation restricted to one reference vector.
8. The result is compared against independent known-answer vectors. Reference/expected output and newly computed output are never conflated.
9. The Project Showcase supports Guided Presentation and Free Testing without requiring an account or network access after resources are available.

**Reference vector:** plaintext `00112233445566778899AABBCCDDEEFF`, key `000102030405060708090A0B0C0D0E0F`, expected ciphertext `69C4E0D86A7B0430D8CDB78070B4C55A`. This is an expected value, **not evidence that a future implementation has already passed**.

## 3. Design system and interaction standards

**Visual identity:** Refined Scientific Minimalism, polished but not theatrical. **Exactly two appearance modes:** Obsidian (deep near-black) and White (off-white/white surfaces). Violet is the shared accent; it indicates active states and educational emphasis rather than decorating every element. Typography uses a readable sans-serif for prose and a monospaced face for hexadecimal values, bit operations and state matrices.

**Navigation:** Eight primary destinations with adaptive sidebar and mobile navigation. Contextual side panels and drawers host detail controls. Global Search & Help is present throughout, including contextual *Explain this* actions and keyboard navigation. No third theme and no mandatory onboarding tour.

**Motion:** Purposeful operation-specific animation—ShiftRows motion, SubBytes lookup, MixColumns dependencies and AddRoundKey XOR overlays; playback, pause, rewind and step. Support reduced motion and static state comparisons. Color never provides the only indicator of a change, grade, or error.

**Defaults:** Reveal advanced functions progressively, preserve user's work during recoverable errors, distinguish sample/demo states from computed/verified states, and never make a security claim solely because an interface looks reassuring.

## 4. Consolidated sitemap: eight destinations

| Primary destination | Entry points and subflows | Priority |
|---|---|---|
| **Dashboard** | New-user Learn / Encrypt / Experiment paths; resumed lessons; recent local/synced activity; security and sync status | P1 / P2 account elements |
| **Encrypt & Decrypt** | Text/file, batch encrypt, Secure Receive, key access, Universal Share, authenticated result, recovery | P1 local; P2 hosted/direct |
| **Messenger** | One-to-one and group chat, protected attachments, replies, reactions, edits, delete/expire explanations, inspector, recipient trust | P2 |
| **Crypto Vault** | Local packages, saved experiments, history, encrypted-cloud records, Secure Link Manager, sync conflicts and version history | P1 local; P2 cloud/links |
| **Learning Academy** | Curriculum, Learn → Watch → Try → Review, hints and exercises, mastery progress and challenge | P1 |
| **AES Visual Lab** | 4×4 states, round/stage timeline, Watch/Explore/Deep Dive, selected-byte details, integrated Key Schedule Explorer | P0 trace / P1 deep visuals |
| **AES Playground** | Single Run, Compare, Avalanche, Verification & Reproducibility, report export | P1; P0 verification subset |
| **Project Showcase** | Guided academic walkthrough, Free Testing, independently checked reference vectors, requirements matrix | P0 |

**Secondary utilities:** Profile & Privacy, Adaptive Key Center, Identity & Device Center, notifications, Global Search/Help, themes, and connectivity/sync state. These are panels or contextual destinations, not eight more primary pages.

### Navigation connections

- Academy exercise → same concept in Visual Lab → return to the precise lesson and question.
- Playground selected round → Visual Lab for operation explanation; Visual Lab → Playground prefilled with nonsecret demonstration inputs.
- Encrypt result → optional *Explore AES* explaining AES-GCM versus block AES; **do not claim to display the actual Web Crypto implementation trace**.
- Sender Share → Key Center → recipient identity review → share options → recipient Secure Receive.
- Project Showcase → academic AES computation, round keys and independent verification, without requiring P2 services.

## 5. Resolved design contracts — security, privacy and correctness

These decisions turn the previously open issues into **explicit V1 target behaviors**. They define product behavior, not a statement that a protocol has been built or audited.

### DC-01 — Two clearly separated AES experiences

**Academic:** custom lookup-table **AES-128 block cipher** for single 16-byte blocks; arbitrary hex inputs; exact trace, key schedule and matrices. **Practical:** audited/browser-provided **AES-128-GCM authenticated encryption** for text and file bytes. Real data does not use the educational implementation. On educational routes, label examples **reference vector**, **computed result**, or **design simulation**. On practical routes, explain that AES-GCM uses AES over derived counter inputs and additionally authenticates encrypted data.

### DC-02 — Key custody and end-to-end encryption promise

**Design target:** content encryption and decryption happen on authorized client devices. The service may store ciphertext and the minimum required routing/storage metadata but **must not ordinarily possess plaintext or usable unwrapped content keys**. A fresh content-encryption key is the default for each file/message; an appropriate unique nonce is required for every encryption under a key. For registered-recipient delivery, protect/wrap the content key to the authorized recipient identity/device keys; identity verification and key changes are visible.

**Claims limitation:** “End-to-end encrypted,” “server cannot decrypt,” and “sender verified” are **not badges to display as proven** until the eventual system's protocol, key availability, recovery paths and independent security review support them. Account login, AEAD integrity, public-key fingerprint checks and sender authentication are distinct claims. Device enrollment may need explicit approval; adding a second device does not automatically recover inaccessible legacy content.

### DC-03 — Identity, multi-device access and group changes

Recipient status has distinct values: **unverified**, **verified fingerprint**, and **identity changed**. The app offers out-of-band fingerprint comparison and visibly interrupts sensitive sends on unacknowledged key changes. The actual design must bind account identity, sender identity and active encryption identity; use “encrypted message received” rather than an unsupported “verified sender” claim.

For groups, new members receive only newly authorized messages by default. On removal or key-identity change, the future-message access set is updated (including rekeying or equivalent secure membership update). Previously downloaded or decrypted content cannot be revoked. Device/session revocation stops *future access through supported flows*, not data already exported. Read receipts are user-controlled and are client acknowledgements, not proof a human read anything.

### DC-04 — Recovery truthfulness

Account sign-in restoration and encrypted data recovery are independent. AES Studio may support an explicit protected recovery backup, trusted-device handover or user-held recovery secret, but **cannot bypass encryption** if required key material is permanently lost. Recovery, deletion and backup UX must show exactly what can and cannot be restored. Do not invent a universal recovery key, escrow, or server-side plaintext recovery capability.

### DC-05 — `.aesx` portable package contract

**V1 product contract:** a portable, versioned package containing authenticated ciphertext; a small version/suite header; nonce/IV and authentication tag; authentication-bound header data; a protected internal manifest for filename/MIME/entries; and a key-access descriptor. A combined package has a bounded, path-safe file manifest; individual packages represent single entries. Default: preserve metadata privacy by encrypting filenames and original content types, exposing only minimal unavoidable public fields (e.g., approximate package size, format version).

The package never embeds a plaintext AES key or a password. Supported unlock methods: **manual 128-bit key**, **password-derived key with an approved salted KDF and recorded parameters**, or **recipient-specific wrapped content key**. A package format version must explicitly identify the suite and KDF/key wrapping mode; unsupported versions fail safely. Details such as binary layout, parser limits and compatibility vectors remain a design-review checklist before a real implementation.

**No unsafe preview:** import validates only safe public envelope metadata; filenames and contents are rendered only after authenticated decryption. File preview is opt-in and uses safe file handling. For multi-file restores, enforce filename/path sanitization and resource limits.

### DC-06 — Local history, secret-saving and cloud sync

Store ordinary learning progress separately from sensitive cryptographic inputs. By default, **do not persist plaintext, manually entered secret keys, decrypted files, or raw private-message contents**. Opt-in local history stores safe metadata and ciphertext packages; demo-reference experiments may be saved only when the user intentionally chooses Save. A report **redacts secret keys by default**; full, key-inclusive reproducibility needs a separate explicit guarded export and warning. Protected cloud upload is additionally opted in by category, with clear **Local only / Encrypted & synced / Pending / Conflict** labels.

Going online resumes only queues for **previously opted-in records**, not newly enables syncing. A conflicting edit retains both versions or requires a user-selected resolution with recoverable versions. A guest's local work never migrates to an account silently.

### DC-07 — External link controls and honest activity logs

Hosted links are **P2**: expiry presets (24 hours, 7 days, 30 days), revocation, optional request/download limits, and explicit access-history controls. A hosted link supplies **ciphertext access**, not the decryption secret. Sharing a key/password requires a separate trusted channel unless the product uses authorized recipient-specific wrapping. Expiration/revocation can stop future hosted retrieval, **not erase downloaded copies**. Download logs show service-observed retrieval events only; they cannot prove identity, successful decryption, or reading. Collect minimal log metadata with short, visible retention and deletion controls; exact duration is a policy decision before P2 launch.

### DC-08 — Errors, privacy and notification semantics

Never show a green “verified” state until authenticated decryption truly succeeds. For AES-GCM failure, do not promise to differentiate a wrong key from tampering. Explain invalid hex in place. Preserve input where safe, avoid leaking decrypted bytes on authentication failure, and use safe retry behavior for interrupted sends. All toast and notification previews avoid sensitive plaintext and filenames by default. Message statuses distinguish **pending**, **service accepted**, **client delivery acknowledged**, and optional **client read receipt**.

### DC-09 — Academic correctness and reproducibility

The Verification Center compares **actual engine output** against an independently sourced expected vector or a second independent implementation; it must not compare a function to itself and call that proof. Where a published reference supplies intermediate values, show a first mismatch by operation/round. Otherwise provide final-output verification only and honestly label missing intermediate reference data. Exports identify algorithm, input format, state mapping, reference/test source, selected stages, verification status, and redaction choices.

### DC-10 — Capacity, offline and accessibility limits

**Design planning cap:** up to **25 MB per local selected file** initially, *provisional* and subject to memory/performance testing; batching must respect a separately tested total limit. Do not imply all file sizes, unlimited cloud space, guaranteed background sync or installable PWA support. Offline readiness applies only after necessary assets are cached or the app has been installed/loaded, with local crypto and learning working independently of an account. Core inputs, keyboard navigation, reduced motion, meaningful error text, screen reader labels and mobile matrix legibility are mandatory for exposed features.

## 6. Key user journeys and design states

| Journey | Core steps | What must be communicated |
|---|---|---|
| **Guest learns AES** | Welcome → Academy → Visual Lab → hands-on check | No account required; mastery measures correct work, not just watching |
| **Student tests a block** | Playground/Showcase → 32-hex plaintext/key → execute → rounds/keys/matrix → verify | Computed vs sample and expected vs actual are visibly distinct |
| **Professor free-tests** | Project Showcase → custom inputs → full AES-128 trace → round keys → test vector | Covers original Project 6 independently of messaging/cloud |
| **Sender encrypts files** | Encrypt → files/batch → key access → authenticated package → local download / selected share | Secret key excluded from package; no false “sent” state |
| **Guest receives external file** | Import `.aesx` → inspect safe header → supply key/password → authenticate → safe recovery | No registered account required; no plaintext before authentication |
| **Registered recipient** | Select contact → verify identity status → protected key delivery → decrypted message | Distinguish recipient identity, sender identity, message integrity |
| **Offline user syncs** | Work locally → choose save/storage → later connectivity → opted-in sync queue/conflict | Never silently upload previously local-only sensitive content |
| **User revokes hosted link** | Crypto Vault → Shared Links → revoke confirmation → status/history | Stops hosted retrieval, not downloaded copies |
| **Lost-device recovery** | Identity Center → revoke device → check backup/authorized devices | Account reset is not data recovery; old history may be inaccessible |

### Required interface states

- Loading; empty; unsaved; local only; saved local; opted-in encrypted cloud; offline; sync pending; conflict.
- Hex invalid character/length; missing file; incompatible package version; auth failure; file too large; interrupted transfer.
- Recipient unverified; fingerprint verified; changed identity; contact removed from group; device newly authorized/revoked.
- Reference/example versus actual computation; unexecuted verification; pass/fail against independent test vector.
- Full/reduced-motion animation, mouse/touch/keyboard matrix inspection and screen-reader-friendly descriptions.

## 7. Learning Academy curriculum and assessment

Every core lesson follows **Learn → Watch → Try → Review**, with hints, optional deep mathematics and links to the same concept in the Lab.

| Module | Main concept | Applied exercise |
|---|---|---|
| **1. AES Foundations** | Symmetric keys, 16-byte blocks, hex and column-major 4×4 states | Assemble a state from 16 bytes |
| **2. Mathematical Foundations** | Bitwise XOR, GF(2^8) and AES reduction polynomial | Calculate XOR and field multiplication |
| **3. SubBytes** | S-box substitution, indices and invertibility | Locate and verify substituted bytes |
| **4. ShiftRows** | Fixed row rotations and byte positions | Move bytes to target locations |
| **5. MixColumns** | GF multiplication and column dependencies | Compute a selected output byte |
| **6. AddRoundKey** | Bytewise XOR with expanded key | Derive a state update |
| **7. Key Expansion** | RotWord, SubWord, Rcon, 44 words / 11 keys | Derive a key-schedule word |
| **8. Full AES-128 Encryption** | Initial key addition, 10 rounds, no MixColumns in round 10 | Reconstruct and validate a trace |
| **9. AES Decryption** | Inverse operations and round-key order | Follow a reverse transformation |
| **Optional advanced** | AES-GCM, integrity, key sharing, file recovery | Explain cipher vs authenticated mode |

**Mastery challenge:** build a state, derive one expanded word, demonstrate all four transformations, identify the round-10 exception, detect a seeded mistake in an independently referenced trace, and run a known-answer vector. Completion, assessed mastery and practical execution are tracked separately. **Provisional target: 85%** with targeted remediation and retakes; exercise rubrics and accessibility alternatives should be validated before fixed scoring is advertised. Correct answers and numerical exercises require independent author validation.

## 8. Screen-level product specifications

### 8.1 Dashboard — P1

Adaptive first-visit choices: *Learn AES*, *Encrypt or decrypt*, *Experiment*. Optional contextual guidance; guest continuation; returning users see resume/progress/recent opted-in records. Primary call-to-action changes to match task. No overwhelming metric tiles; upcoming P2 items should carry a phase/status label, not function as deceptive production buttons.

### 8.2 Encrypt & Decrypt — P1 / P2

One adaptive workspace with tabs for **Encrypt**, **Decrypt/Receive**, **Batch**, and contextual **Share**. Manual 32-hex key, generated secure random 128-bit key, passphrase mode with proper KDF, or recipient-specific protected delivery. A single-file workflow stays simple; selecting multiple files reveals packaging and queue controls. Encryption output is authenticated `.aesx`; package integrity is validated before any recovered content appears. External download works for guests; P2 hosted links and internal delivery require appropriate account/network setup.

### 8.3 Messenger — P2

Direct/group chats, encrypted attachments, replies, reactions, labelled edits, deletion semantics, optional expiry and receipts, and an *Explain encryption* inspector. Default conversation UX is familiar, with an explicit recipient identity panel and changed-identity warning. Group member changes clearly affect future access; don't imply deletion of downloaded history. No voice/video/social feeds.

### 8.4 Crypto Vault — P1 / P2

Searchable encrypted packages and intentionally saved experiments, local/cloud badges, safe deletion, version history, Sync & Recovery and Secure Link Manager. Messages remain in Messenger, educational progress in Academy. The Vault is not a plaintext password manager and must not silently become a private-key backup.

### 8.5 Learning Academy — P1

Nine-module curriculum, optional advanced module, course outline, embedded visual calculations, graded practice, spaced or targeted remediation, mastery challenge and independent progress dimensions. Every *Try* task links back into the Visual Lab and returns with lesson context retained.

### 8.6 AES Visual Lab — P0 core / P1 enhanced

Round 0–10 timeline with operation-level steps; 4×4 byte matrices in correct column-major mapping; before/after view; selected-byte inspector; accurate ShiftRows movement, S-box lookup, MixColumns dependency arithmetic and AddRoundKey XOR; active round key and integrated 44-word Key Schedule Explorer. Watch, Explore and Deep Dive modes. The custom engine trace—not a mock data source—must drive actual result displays at implementation time.

### 8.7 AES Playground — P1 with P0 verification subset

Single Run, Compare and Avalanche. Allow flipping one chosen plaintext/key bit and synchronizing corresponding round/operation inspections. Graph actual bit Hamming distances only after computing both traces; no invented values. Key-aware saved experiment/report choices and comparison export. Reference expected values and experimental output must be visually distinguished.

### 8.8 Project Showcase — P0

One focused university demo: **Guided Presentation** and **Free Testing**. Required controls: custom hex plaintext/key, initial AddRoundKey, round results, per-round key expansion and final hexadecimal 4×4 matrix. Include assignment checklist and independent known-answer testing. The Showcase must work even if all P2 online services are absent.

## 9. Security and data-exposure matrix

| Data | Default local behavior | Cloud/account behavior | Notes |
|---|---|---|---|
| Educational lesson completion | Local per guest/session preferences | May sync after account opt-in | No content key needed |
| Reference test-vector inputs | Do not save unless requested | Optional saved teaching experiment | Public/example keys may be labelled as such |
| User-supplied AES plaintext | Process for requested action only | **Not synced or logged by default** | No plaintext previews in notifications |
| Secret AES content key | Volatile/in protected key access only | Wrapped/protected only as design-reviewed | Never in `.aesx` in plaintext or public link |
| Encrypted `.aesx` package | Optional local save | Optional encrypted-cloud upload | Ciphertext storage ≠ decryptability |
| Original filenames/MIME | Protected inside encrypted manifest | Remain ciphertext in hosted package | Avoid leaking in public metadata |
| Recipient key fingerprint | Public identity metadata as applicable | Needed for authenticated recipient routing | Fingerprint alone ≠ sender authentication |
| Link access events | Not relevant to local packages | Minimal retained event metadata | Log retrieval, not human reading |
| Exported report | Redacted secrets by default | Never auto-synced without consent | Explicit guarded full export if needed |

## 10. Risks, mitigations and boundaries

| Risk | Mitigation/design rule | Ownership before launch |
|---|---|---|
| Teaching cipher used for real secrets | Isolate academic AES from practical AES-GCM | P1 security review |
| Unverified ciphertext marked safe | Treat decryption authentication as a real validation gate | P1 verification |
| Sender/recipient identity spoofing | Distinct trust statuses, identity binding, change warnings | P2 protocol review |
| Secret leakage from history/exports | Redaction, opt-in protected saving, visible sync scope | P1/P2 privacy review |
| Group member removed but still reads future content | Membership-aware future key access; no past-erasure promise | P2 security review |
| Accidental unsafe file opening | Authenticated extraction, sanitized paths and opt-in preview | P1 safety review |
| Silent online upload | Per-category opt-in and visible queue status | P2 privacy test |
| Large packages exhaust browser memory | Provisional cap and explicit errors; reject unsafe manifests | P1 capacity test |
| Unclear lookup-table grading expectation | Ask professor whether specific T-tables are required | P0 academic clarification |
| Demo previews mistaken for built functionality | Explicit simulated / not implemented labels | All phases |

## 11. Phase roadmap with acceptance gates

### Phase P0 — Academic Foundation (mandatory)

**Design/build boundary:** core calculation and evaluation only; no login, hosted links or messaging dependency. **Experiences:** Project Showcase, minimal AES Lab, reference validation, Key Schedule Explorer. **Acceptance:** arbitrary input succeeds; 11 round keys shown separately; every round shown separately; 4×4 column-major hex outputs correct; malformed inputs rejected; independent known-answer tests pass. **Documentation:** evaluator guide, known vector and limitations. **Gate:** manually demonstrate source Project 6 sentence-by-sentence.

### Phase P1 — Educational & Local Product

**Design scope:** refined Obsidian/White experience; responsive and accessible flows; Academy, Visual Lab advanced inspection/animation, full Playground and avalanche work; local AES-GCM encryption/decryption, local Key Center, single and batch `.aesx` packages, guest receive and local Vault; offline-capable learning/crypto after resources are ready. **Acceptance:** known vectors, lesson exercises, key/nonce safeguards, tamper failure, exact-byte file recovery, accessibility, meaningful error flows and secret-saving defaults. **Gate:** local data stays local unless a user explicitly chooses another destination.

### Phase P2 — Connected & Collaborative Product

**Design scope:** optional accounts/passkeys, device enrollment/verification, direct/group E2EE messaging target, recipient-aware wrapped keys, trusted identity management, secure hosted link management, encrypted cloud Vault/sync/recovery and privacy-first notifications. **Security gates required before public security claims:** explicit adversary/threat model; documented cryptographic protocol and key custody; device/group lifecycle and membership changes; metadata/retention policy; rate/quota limits; abuse and recovery handling; independent review and functional security tests. **Gate:** no “end-to-end verified” or production-security claim without evidence.

**Phasing convention:** P0, P1 and P2 are **priority/release groups**, not calendar commitments. No delivery dates, security guarantees or deployment decisions are approved by this document.

## 12. Review checklist before design freeze

- [x] 43 choices consolidated into one eight-destination sitemap.
- [x] Correct academic Project 6 text checked against source PDF.
- [x] Distinct educational AES-128 versus practical AES-128-GCM behavior documented.
- [x] Default contracts drafted for key custody, verification, groups, recovery, `.aesx`, sensitive saving, links, and offline sync.
- [x] P0 / P1 / P2 releases and acceptance gates defined.
- [ ] Confirm with instructor whether “lookup tables” means standard lookup tables or specifically AES T-tables.
- [ ] Approve the *target* E2EE/server-trust promise and recovery UX before enabling P2 security labels.
- [ ] Approve precise `.aesx` serialization/KDF compatibility and resource limits before implementation.
- [ ] Establish cloud quotas, event retention, group-size limits and storage policy before P2 launch.
- [ ] Validate every lesson challenge and final 85% threshold, including accessibility accommodations.
- [ ] Walk every desktop/mobile screen and error/empty state in the revised MagicPath prototype.
- [ ] Authorize implementation explicitly in a separate decision. **Not authorized by this V1.**

## 13. Confirmed 43-decision register

| # | Confirmed decision | Design commitment |
|---:|---|---|
| 1 | Dual communication | Support external encrypted `.aesx` packages and in-app encrypted messaging. |
| 2 | Optional accounts | Guests can learn and use local cryptography; accounts unlock messages, opted-in sync, and persistent user features. |
| 3 | Flexible keys | Manual 128-bit AES keys and automatic recipient-aware protection of message/file keys. |
| 4 | Interactive Visual Lab | Encryption/decryption exploration with byte-level calculations, animation, and exercises. |
| 5 | Full Learning Academy | Guided curriculum, practice, progress, and mastery activities. |
| 6 | Advanced Playground | Custom hex inputs, traces, comparisons, avalanche effects, and exportable results. |
| 7 | Hybrid history | Local and optionally protected cloud history, with transparent boundaries. |
| 8 | Complete file workflows | Drag/drop, files and batch handling, previews, encrypted packages, sharing, and optional encrypted cloud storage. |
| 9 | Adaptive navigation & themes | Responsive contextual navigation; Obsidian and White only. |
| 10 | Personalized dashboard | Goal-oriented first visit; resume and recent activity for returning users. |
| 11 | Adaptive encryption workspace | Simple default; advanced key/hex/file options when needed. |
| 12 | Educational Messenger | Familiar conversations plus encryption/metadata inspector and Visual Lab connections. |
| 13 | Cinematic Visual Lab | Watch, Explore, Deep Dive modes; pedagogical visuals, not decoration. |
| 14 | Dual-level AES timeline | Navigate rounds and operations, step/rewind/play/pause/change speed. |
| 15 | Transformation-specific visuals | S-box inspection, ShiftRows movement, MixColumns dependencies, XOR overlays. |
| 16 | Integrated Key Schedule Explorer | All 44 expanded words/11 keys and derivations, linked to encryption rounds. |
| 17 | Adaptive lesson format | Learn → Watch → Try → Review, hints and optional deep mathematics. |
| 18 | Mastery tracking | Distinguish lesson completion, assessed skill mastery, targeted practice, and final challenge. |
| 19 | Personal Crypto Vault | Categorized saved files/experiments, activity, search, storage labels, deletion. |
| 20 | Profile & Privacy Center | Everyday preferences, keys/sessions, protected recovery and deletion options. |
| 21 | Adaptive Welcome | First-time Learn / Encrypt-Decrypt / Experiment choices; optional guidance and guest access. |
| 22 | Command & Help Center | Global search, shortcuts, contextual Explain actions, accessible documentation. |
| 23 | Refined Scientific Minimalism | Neutral, premium UI; restrained violet; purposeful AES animations; mono hex typography. |
| 24 | Unified adaptive layouts | Consistent system with specialized desktop/mobile workspace layouts. |
| 25 | Connected Crypto Experience | Practical workflows link to precise, clearly labeled conceptual explanations and experiments. |
| 26 | Secure Receive Center | Package inspection, key selection, authenticated decryption, safe recovery, learning. |
| 27 | Adaptive Key Center | Generate, enter, organize and share keys; automatic protected recipient handling. |
| 28 | Flexible Batch Workspace | Individually encrypted or combined packages, with queue and delivery choices. |
| 29 | Adaptive Secure Sharing | Recipient identity inspection, change warnings, verification guidance, optional controls. |
| 30 | Intelligent Recovery | Plain-language errors, preserved work, meaningful next steps, educational details. |
| 31 | Adaptive Experimentation Studio | Single Run, Compare, Avalanche modes with synchronized state inspection. |
| 32 | Verification & Reproducibility | Test vectors, first mismatches, round/key comparisons, and exportable evidence. |
| 33 | Project Showcase | Guided Presentation and Free Testing focused on assignment requirements. |
| 34 | Adaptive offline-first | Local learning, AES experiments, and local file crypto remain usable after resources are available. |
| 35 | Transparent Sync & Recovery | Opted-in synchronization, conflict resolution, clear storage status and protected recovery. |
| 36 | Privacy-first notifications | Grouped quiet alerts, precise delivery states, configurable receipts and previews. |
| 37 | Adaptive Identity & Device Center | Optional account, passkeys/fallback, session/device controls and honest key recovery. |
| 38 | Universal Secure Share Center | Portable packages, hosted protected links, and in-app delivery. |
| 39 | Adaptive Encrypted Messenger | Direct/group chat, files, replies, reactions, edits/deletion, expiry, inspector. |
| 40 | Secure Link Management Center | Expiration, revocation, optional request/download limits, access history and warnings. |
| 41 | Adaptive AES Mastery Academy | Nine core modules plus optional practical crypto, exercises, targeted practice, applied challenge. |
| 42 | Adaptive Navigation Architecture | Eight primary destinations, contextual secondary tools, universal search, mobile support. |
| 43 | Full vision with priorities | Preserve the entire design as P0 academic, P1 enriched experience, P2 advanced online services. |


## 14. Provenance, versioning and cautions

**Primary assignment evidence:** user-provided course project list PDF, Project 6 on pages 2–3. The nearby Project 7 requirements are not silently promoted to Project 6.

**Design provenance:** 43 confirmed Q&A decisions, the prior AES Studio design specification, prior interactive prototypes and the consolidated design-review issue register. Any earlier descriptions of features as operational were **prototype concepts**, not implementation evidence.

**V1 corrections versus earlier design drafts:** adopted the latest eight-screen sitemap (rather than separate Encrypt, Decrypt and Key Expansion sidebar links); replaced older teal/navy design tokens with the agreed Obsidian/White/violet system; restored messaging and hosted sharing to the full long-term scope while identifying them as P2; refined actual-vs-simulated verification claims; resolved previously open contracts into explicit privacy-preserving defaults; corrected priority distinctions between Project 6 and Project 7.

**Design status:** This is an actionable V1 baseline to continue reviewing. It fixes internal product-spec contradictions, but does not mean that unimplemented security protocols have been proven, that the MagicPath prototype encrypts data, or that implementation has been approved.
