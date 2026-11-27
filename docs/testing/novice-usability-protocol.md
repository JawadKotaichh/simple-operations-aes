# Novice usability and accessibility protocol

Status: **pending external participants**. Use the local preview and synthetic values only. Do not coach during a task; ask the participant to think aloud and record where they hesitate. Obtain consent before recording. Never request a personal password or private file.

## Setup

Record app build, device/browser and assistive technology/version, prior AES experience, zoom and input method. Explain that the app is being tested, not the participant. Ask the participant to use their normal interaction method; the facilitator records success, time, errors and assistance without capturing secrets.

## Tasks

1. **Discover and explore:** Starting at the home page, find the Lab, enter the provided public reference message and key, compute the trace and find round 10. Expected: a 4×4 state and the published reference ciphertext are visible.
2. **Understand a byte:** Find a SubBytes example, identify its input and output, then open the related Academy practice and return to the same Lab view. Expected: the selected context is understandable and return works.
3. **Learn and recover:** Complete one Learn → Watch → Try → Review cycle, intentionally enter an incorrect answer, use a hint and retry. Expected: feedback supports correction; revealing a solution does not claim independent practice credit.
4. **Experiment:** Flip one public reference bit, identify the round-difference table and export a redacted report. Expected: the selected bit and computed difference are apparent, and the participant understands the report's limitations.
5. **Protect and receive:** With a facilitator-provided synthetic file, encrypt it, keep the generated sample key separately, then open the package and restore the file. Expected: the file matches byte-for-byte; a wrong key releases no content. Ask what happens if the key is lost.
6. **Local data:** Save an encrypted sample in the Vault, find and rename it, then remove it and clear opt-in history. Expected: the participant can distinguish stored ciphertext, local labels, passwords and saved progress.
7. **Keyboard and accessibility:** Repeat representative navigation, errors, matrix and package tasks without a mouse, or with the participant's usual assistive technology. Record focus order, feedback, missed controls and recovery. Spoken output is optional. Automated scans alone do not establish the participant's experience.

## Feedback questionnaire

For each task ask: What did you expect? What happened? What was confusing? What would you change? Then ask participants to rate ease of finding a task, understanding the AES state, interpreting incorrect-answer feedback, protecting/restoring a file, and understanding key loss and local storage (1–5, with an optional explanation). Ask whether any label, color, motion, focus change or announcement was difficult to use. Record task completion, assistance and observations separately from opinions.

## Evidence and follow-up

Report participant count and experience, exact build and environment, task outcomes, assistance, accessibility barriers and recommended fixes. Do not generalize one participant into full accessibility or security certification. Re-test corrected issues and keep the external acceptance gate open until the agreed evaluation is completed.
