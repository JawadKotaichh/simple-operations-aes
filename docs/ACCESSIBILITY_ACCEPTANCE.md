# Accessibility acceptance

Run `npm run test:browser` and `npm run test:connected-ui` for axe and responsive checks. Run `node scripts/p1-zoom-audit.mjs` in Chrome or Edge for a browser-level 200% zoom pass. Record the browser version and results for both themes and reduced motion.

Perform manual checks with NVDA and Firefox or Edge on Windows, VoiceOver and Safari on iOS, and TalkBack and Chrome on Android. Navigate by landmarks and headings, then work the same tasks by keyboard or screen-reader gestures. Verify matrix row, column and selected-byte announcements, dialog focus and Escape, status changes, form error targeting and the navigation selected state. Verify Academy, the key schedule and Encrypt & Open by keyboard. Include Connected sign-in, workspace navigation, the file unlock dialog and account deletion confirmation.

Record the task, screen reader and browser versions, expected announcement, observed speech or braille, focus position and severity. Record screenshots or transcripts only with synthetic data. The manual assistive-technology checks are pending.

Pass when each task can be completed with the specified input method, essential announcements convey the current value or error once, and dialogs return focus to the triggering control. Report any trap, inaccessible control, clipped essential content at 200% zoom or incorrect matrix announcement as a blocking defect and retest after repair.
