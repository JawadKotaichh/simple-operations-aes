# P1 Windows usability walkthrough

2026-11-25. An evaluator used the local v36 build in a fresh Microsoft Edge 158.0.4370.33 browser session on Windows at 1280 × 900. The walkthrough used visible controls, public AES values and a synthetic file. All seven tasks were completed. No independent first-time participant, physical mobile device or audio was included.

| Task | Outcome |
| --- | --- |
| Find the Lab and round 10 | Opened the Showcase from the homepage, computed the public trace and selected round 10. The 4 × 4 state and ciphertext `69C4E0D86A7B0430D8CDB78070B4C55A` were visible. |
| Inspect a byte and return from Academy | SubBytes explained the mapping from `00` to `63`. Academy opened at SubBytes practice. The return restored the selected round, stage and byte and focused the Lab heading. |
| Learn, Watch, Try and Review | Watched the computed state, submitted an incorrect block-size answer, read the hint, corrected the answer and saw the updated review. |
| Experiment and export | Flipped message bit 0 and found 65 differing final ciphertext bits. The table and redacted report each covered all 11 rounds. The report omitted both messages and the key. |
| Protect and Receive | Generated a sample key and downloaded a package. Receive rejected the wrong key with no restored items. The matching key restored the original filename and every byte. Protect explained that losing the key can prevent recovery. |
| Manage local data | Saved, searched for, renamed and removed a Vault package. When the new label no longer matched the search, focus returned to the search box. Cleared opt-in activity history. |
| Operate by keyboard | Reached Find a tool by tabbing from the homepage, typed “AES Lab” and verified focus on the Lab heading after activation. Also verified dialog dismissal and focus return, invalid hex recovery, labelled matrix arrow navigation and keyboard submission of Receive. |

The walkthrough identified a mismatch between the homepage action “Open the showcase” and the task name “AES Lab.” Shell v37 changes the homepage action to “Open AES Lab.” It opens the section with the Lab and its message and key inputs.

The v37 retest passed with click and Enter in Chrome and Edge. Keyboard activation moved focus to the destination. Edge also passed the cached homepage retest offline.

This records the desktop evaluator result. Participant task times and first-time user responses were not collected. Physical mobile testing is deferred at the user's request.
