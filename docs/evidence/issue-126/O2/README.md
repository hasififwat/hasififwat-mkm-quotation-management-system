# O2 flight import preview

Staff can now trace each flight to a CSV row and see why other rows disappeared. In this example row 7 names two packages, so one accepted row produces two flights. Row 8 is JUALAN AGENT. Row 9 lacks a code and return sector. The disclosure starts open so staff see both reasons. They can collapse it to reach the flights in a long report.

[Before](before) and [after](after) contain 12 matched pairs at 1×. Each uses the same local file or the initial empty state, at the top with focus cleared. The replay masks the fixture email and hides the development indicator. All dimensions matched. The six empty pairs were byte identical.

| View | Before | After |
| --- | --- | --- |
| Desktop | [Light](before/preview-light-1440x950.png) · [Dark](before/preview-dark-1440x950.png) | [Light](after/preview-light-1440x950.png) · [Dark](after/preview-dark-1440x950.png) |
| Tablet | [Light](before/preview-light-768x1024.png) · [Dark](before/preview-dark-768x1024.png) | [Light](after/preview-light-768x1024.png) · [Dark](after/preview-dark-768x1024.png) |
| Phone | [Light](before/preview-light-390x844.png) · [Dark](before/preview-dark-390x844.png) | [Light](after/preview-light-390x844.png) · [Dark](after/preview-dark-390x844.png) |

## Scope and decisions

Base `aa0b0e4428b7ff4d06492de27b94aea5de3cfe5e` includes L4 #135. Tested application `50dd13407f7bdcd9db41d62b5312c7ab1d6cf77a` changes FlightMaster, the preview branch of FlightListings, the local [parser](../../../../src/features/flights/preview.ts) and [tests](../../../../scripts/flight-preview.test.mjs). The evidence commit changes no application code.

Both handover prototypes take Preview import to Package Sync. The live Flights page only reads a file. O2 keeps that boundary and L4's labelled cards. A single report pairs accepted flights with skipped source rows. A separate read state lets an error explain why the previous report remains visible. The input resets on selection so the same path works again. Only the latest read may replace the report.

Acceptance means the required values are present. The preview keeps the row 6 layout, fixed 2026/2027 season, package aliases and fallback names. It trims whitespace, ignores blank records and empty parts of a package split, and counts CSV records including the preamble. It does not validate calendar dates or match a package for sync. A valid header with no data or only skipped rows produces a new empty report. A file error keeps the previous report. The browser reads the entire file into memory. Large files were not stress tested.

The open issues [#107](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/107) and [#116](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/116) concern Apply. The base already skips removals after a failed replacement and compares a reviewed flight token on update. The existing integration tests passed for both cases. O2 adds no Apply action, backend change or permission change. O3 also requires O1.

## Verification

- Chromium 159.0.8154.6 reproduced the old loss of the preview with incorrect headings. Both Chromium and WebKit 27.2 retained the report after bad headings, malformed quotes, a short file and an injected read failure. The replay rewrote the short file at the same path and selected it again. Both flights showed the corrected code. A delayed read showed loading and could not replace a newer selection. The replay injects both read conditions in the browser.
- The fixture added a synced departure and edited the manual sector through existing authenticated handlers. A second audit tab showed both sectors and dates before and after reload. The full saved flight query matched before and after each browser run. Reload cleared the local preview.
- Both engines checked overflow at ten widths from 320 through 1440 px. Enter opened the chooser. Tab and reverse Tab used Option in WebKit. Focus stayed visible below the header at 320×510. Space closed the reasons and Enter reopened them. At 320, 390, 768 and 1440 px both accessibility inspectors exposed the disclosure, reasons, five column headers and the row header with four cells. Chromium checked summary and reason contrast against 4.5 to 1 in both themes. Native VoiceOver, physical devices and a full role matrix remain unverified.
- Lint passed with 51 warnings outside the change. Typecheck and all 840 tests passed, including the 50 focused preview, authorization, sync integration and schedule safety tests. No quotation or PDF code changed.

## Replay

1. Use Node 24 and the base commit. Run `pnpm install --frozen-lockfile`. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed and web startup in a fresh directory. This run used web 3922 and backend 14942 and 14943.
2. Copy [replay.mjs](replay.mjs) to the run directory. There run `npm install --prefix . --no-audit --no-fund playwright@1.65.1` and install its Chromium and WebKit builds. Keep REVISION_UI_WEB_PORT exported. Run `node replay.mjs before --capture` once on the base. Keep the account, logs and session private.
3. Stop the owned Next process. From the repository run `git archive 50dd13407f7bdcd9db41d62b5312c7ab1d6cf77a src/features/flights | tar -x -C "$REVISION_UI_RUN_DIR/source"`. Repeat the guide's install step and restart Next. No fixture-only application changes were needed.
4. Run `node replay.mjs after --capture` in the run directory within the fixture session lifetime. Omit the capture flag to repeat functional checks. The WebKit inspector uses a private Playwright interface.
5. Stop the owned Next process and run the guide's stop command. This run removed private fixture state and confirmed all three ports closed.
