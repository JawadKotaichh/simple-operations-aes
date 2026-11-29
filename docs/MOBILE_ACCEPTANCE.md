# Mobile acceptance

Use an Android phone with Chrome and an iPhone with Safari. Record hardware, OS, browser, available memory, orientation, build commit and HTTPS origin. Complete the [physical-device worksheet](testing/physical-device-checklist.md) in both themes. Test at normal zoom and enlarged text. Include an older or memory-constrained device where available.

Review Home and navigation, all Lab matrices and round/key controls, Academy, Playground, Protect, Receive, Key Center, Vault, dialogs and forms. Check touch target size, keyboard behavior, scroll, focus, rotation and zoom. Open a deep link online, wait for the offline-ready indicator and reopen it in airplane mode.

Use the synthetic fixtures from `node scripts/p1-device-fixtures.mjs`. Record save and receive time, responsiveness, cancellation, browser termination or reload, and hash agreement for ordinary files, one 25 MiB file and the five-file bundle. Record unexpected results before retrying. Desktop browser emulation is covered separately in the regression suite. Physical-device runs remain pending.
