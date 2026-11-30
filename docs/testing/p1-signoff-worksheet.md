# P1 acceptance worksheet

The historical Windows desktop runs are recorded in the [local release report](../releases/p1-preview.md). Use this worksheet for physical mobile and novice checks, including keyboard navigation. Record the commit and use the same build for each participant. Record any fix and retest with the updated build.

## What to arrange

- One actual phone or tablet with its usual browser. An older or lower-memory device can cover mobile and low-memory testing together. Send its model, OS and browser version, and RAM if known. If a separate low-memory device is available, report it separately.
- One person new to AES who can try the core workflows without coaching. Record their prior experience and use an anonymous tester label.
- Use the novice session to observe keyboard focus, error recovery and whether key controls can be found. Spoken output is outside this acceptance run. A participant who already uses assistive technology can use their usual setup and note what they observe.

The development server is Windows loopback. For a phone, arrange a private, browser-trusted secure route to the build before testing. Report the phone platform first so the local setup can be chosen. In Protect, confirm that encryption is available and wait for the offline-ready status while connected.

## Physical mobile run

Run `node scripts/p1-device-fixtures.mjs` from the repository root to generate synthetic fixtures in `dist/p1-device-fixtures/`. The generated README contains the disposable public key and `SHA256SUMS.txt` contains the expected payload hashes. [Fixture generator](../../scripts/p1-device-fixtures.mjs)

| Case | Do this | Pass condition |
| --- | --- | --- |
| M1 Layout and input | Visit Lab, Academy, Playground, Encrypt & Open, Keys, Saved files and Help in portrait and landscape. Tap matrix cells, open More, rotate and enter hex with the on-screen keyboard. | Controls and feedback stay readable and reachable. The whole page never needs horizontal scrolling. |
| M2 Cached guest use | Wait for offline readiness, go offline, reload and repeat a trace, an Academy task, a comparison and one Protect–Receive round trip. | All four still work. Note whether reconnecting recovers the connectivity state. |
| M3 Small round trips | Encrypt the small text and binary samples and the empty file. Cover the generated key, manual key and password modes across text, single file, combined bundle and separate downloads. | Receive opens the packages with the matching secret and the original filenames and bytes match. |
| M4 Limits and memory | Open another tab or app as you would normally to exercise a busy device. Test the 1 MiB file, then the 25 MiB file and the five-entry 25 MiB bundle. Try the one-byte-oversized sample. Repeat a boundary case once. | Valid cases restore the exact bytes, the oversized file is refused, and any slowdown, crash or reload is recorded. Stop if the device becomes unstable. |
| M5 Rejection and recovery | Try the valid public package with a wrong key, then the altered package with the correct fixture key. Also try cancellation, app backgrounding mid-task, a missing file and any naturally available storage failure. | Rejected or cancelled attempts expose no restored content. The controls recover for a retry or explain what the tester needs to do. |

Return one row per case. For M4, time from pressing Encrypt/Open until the status updates. If a profiler is available, report peak browser process memory, sample interval and tool. Mark unavailable counters **not measured** and report observed responsiveness.

| Case | Pass / fail / not run | Seal and open time | SHA-256 match | Sampled memory and method | What happened |
| --- | --- | --- | --- | --- | --- |
| M1–M5, one row per case | | | | | |

Record tester label, device, RAM, OS, browser version, build, Wi-Fi/offline state and any relevant error text.

## Novice and keyboard runs

Give a novice the seven tasks in the usability protocol. Let them find the controls, make a mistake, and recover on their own. Measure success, time, first point of confusion, assistance and their own words about what they expected. Use the public AES Lab example and synthetic files. [Usability protocol](novice-usability-protocol.md)

If a participant uses Narrator and wants a textual record, they can use **Narrator + Alt + X** for Speech Recap with audio muted. This is optional. [Microsoft Narrator commands](https://support.microsoft.com/en-us/accessibility/copilot/introduction-to-microsoft-narrator).

For the keyboard check, use Tab, Shift+Tab, Enter, Space and the arrow keys as applicable.

1. Open **Lab** from the navigation, use the arrow keys on the output matrix, and select another byte. Record whether the selected row, column, value and operation are clear, and where focus goes after returning from Academy.
2. Enter invalid hex and a wrong Academy answer. Record which field receives focus, and whether the hint, correction and updated result are understandable.
3. Open a synthetic package with a wrong key, then the matching key. Record the displayed failure and success feedback, whether restored downloads or preview can be found, and where focus lands.
4. Open and dismiss the tool dialog, then use mobile More if testing on a phone. Record focus return and any unlabeled or unreachable control.

| Task or keyboard check | Tester label and elapsed time | Completed alone / with help / failed | What they observed or where they got stuck |
| --- | --- | --- | --- |
| One row per task | | | |

Return the filled rows and any exact error wording. Screenshots are optional. Exclude passwords, keys, personal files, participant names and device identifiers such as serial numbers.
