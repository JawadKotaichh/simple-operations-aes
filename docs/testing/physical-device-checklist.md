# Physical-device validation checklist

Status: **pending external validation**. Desktop emulation is not physical-device evidence. Use synthetic sample data only; AESX is a preview and its format and limits are provisional. Do not upload secrets, package contents or screenshots containing keys.

## Record before testing

- Date, tester, device model, OS/version, installed memory if known, browser/version, available storage, battery/power state and connectivity.
- App build/commit, local URL and secure-context status; note how the local server is reached and whether the shell was cached before going offline. Browser Web Crypto requires a secure context; a LAN HTTP address may not qualify.
- Record observed result, steps, timings, failure messages and measurement method. Mark untested items **not run**, never passed. Avoid recording plaintext or secrets.

## Responsive, keyboard and offline

1. At portrait and landscape sizes, open Showcase, Lab, Academy, Playground, Protect, Receive, Key Center and Vault. Check readable controls, usable matrix, zoom/reflow and no unintended page overflow.
2. Using touch and any available keyboard, navigate controls and confirm focus, labels, error messages and reduced-motion settings. Participants can use their usual assistive technology. Record the setup and specific failures. Spoken output is optional.
3. While online, load each local route and establish offline readiness. Disconnect network, reload and repeat an AES trace, an Academy task, comparison and sample package round-trip. Reconnect and check behavior. Record cache eviction or first-load failures separately.

## AESX sample round-trips and failure cases

1. Prepare deterministic synthetic files: small text and binary files, a multi-entry set, then progressively larger files up to the current 25 MiB aggregate preview cap. Record sizes and byte hashes outside the app.
2. Test generated-key, manual-key and password modes; test single, combined and separate packages. Download and reopen on the same device and, where possible, another browser/device. Compare every restored filename and byte hash.
3. Verify wrong secret and deliberately altered sample packages do not expose filenames or content; test cancellation, missing files, oversized selection, storage exhaustion and app/background interruption. Never use personal files.
4. Record seal/open elapsed time, peak memory and the measurement source for each case. Measure browser **native process memory** as well as JavaScript heap/backing storage where tools allow; note sampling rate and whether peak values are unavailable. Include low-memory pressure and repeated runs without claiming an unsampled peak.
5. Stop if the device becomes unstable. Record crashes, reloads, responsiveness and memory constraints; do not raise limits based on desktop viewport emulation.

## Report

For each case provide pass/fail/not run, exact environment, observed result and reproducible steps. Send findings without sample secrets. A physical-device result is one input to AESX acceptance, not a production-security approval.
