# Accessibility acceptance

Run `npm run test:browser` for the axe scans, responsive layout and keyboard journeys. Run `node scripts/p1-zoom-audit.mjs` in Chrome or Edge for a browser-level 200% zoom pass. Record the browser version and results for Obsidian, White and reduced-motion settings.

Perform manual checks with NVDA and Firefox or Edge on Windows, VoiceOver and Safari on iOS, and TalkBack and Chrome on Android. Navigate by landmarks and headings, then work the same tasks by keyboard or screen-reader gestures. Verify matrix row, column and selected-byte announcements, dialog focus and escape, status changes, form error targeting and the navigation selected state. Verify the Academy, key schedule and Receive with no mouse. Include Connected sign-in, verification, account deletion confirmation and its inline Workshop.

Record the task, screen reader and browser versions, expected announcement, observed speech or braille, focus position and severity. Record screenshots or transcripts only with synthetic data. The manual assistive-technology checks are pending.

Pass when each task can be completed with the specified input method, essential announcements convey the current value or error once, and dialogs return focus to the triggering control. Report any trap, inaccessible control, clipped essential content at 200% zoom or incorrect matrix announcement as a blocking defect and retest after repair.
