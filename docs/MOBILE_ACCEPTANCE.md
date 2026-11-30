# Mobile acceptance

Use an Android phone with Chrome and an iPhone with Safari. Record hardware, OS, browser, available memory, orientation, build commit and HTTPS origin. Complete the [physical-device worksheet](testing/physical-device-checklist.md) in both themes. Test at normal zoom and enlarged text. Include an older or memory-constrained device where available.

Review Home and navigation, the Lab matrices and round/key controls, Academy, Playground, Encrypt & Open, Keys, Saved files, and the Connected workspace. Check touch target size, keyboard behavior, scroll, focus, rotation and zoom. Open a Workshop deep link online, wait for the offline-ready indicator and reopen it in airplane mode.

Use the synthetic fixtures from `node scripts/p1-device-fixtures.mjs`. Record save and receive time, responsiveness, cancellation, browser termination or reload, and hash agreement for ordinary files, one 25 MiB file and the five-file bundle. Record unexpected results before retrying. Desktop browser emulation is covered separately in the regression suite. Physical-device runs remain pending.

| Target | Procedure and expected behavior | Evidence and pass criteria |
| --- | --- | --- |
| Android Chrome | Use the Android file picker to seal, save and open a fixture. Rotate during the Lab, then reopen a cached deep link in airplane mode. | Record the viewport, downloads, fixture hashes and offline entry route. Pass when both themes are usable, controls remain reachable and hashes match. |
| iOS Safari | Use Files to save and reopen a fixture. Repeat after foregrounding Safari and with larger text. Verify navigation and offline reload in Safari and any supported installed mode. | Record device, iOS build and how Files completed the round trip. Pass when restored content is exact and no essential controls or recovery messages are clipped. |
| Representative low-memory phone | Run the single-file and bundle fixtures, cancel one operation, then retry. Repeat with an ordinary workload in the background. | Record available memory, timing, cancellation state, exact hashes and any OS termination. Pass when the supported size completes consistently and cancellation leaves no partial result or stale secret display. |
