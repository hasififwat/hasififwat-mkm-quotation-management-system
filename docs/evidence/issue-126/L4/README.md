# L4 Flights and Flight Audit

Staff could see a departure under Status and a return under Amount. The preview omitted the return sector. The phone audit cut off the first date and hid the source beyond the viewport. Both pages now pair each date with its sector. The card switches to five columns at 42 rem of available width. Below that, the package spans the record and four labelled fields follow in two columns. This costs vertical space and keeps each journey together.

The handover's Flight audit comparison combines source totals and filters. The buttons here retain the existing overall totals. The footer counts matches across source, season and search, including zero. A failed read has no count. The preview shows the CSV code and month. Audit shows the stored airline, any return flight and the Manual or Synced source. Search still covers the package, either sector, outbound airline and departure date. The prototype's sync shortcut and sample schedules stay out of these views.

## Matched views

The [before](before) and [after](after) folders have 18 matching Chromium pairs at 1×. Each state has light and dark captures at 1440×950, 768×1024 and 390×844. Both routes lack row expansion. Each capture starts at the top with focus cleared, the email masked where present and the Next dev indicator hidden. I checked dimensions, theme and masking across the pairs.

| State | Before | After |
| --- | --- | --- |
| Saved audit | [Phone](before/audit-dark-390x844.png) | [Phone](after/audit-dark-390x844.png), [tablet](after/audit-dark-768x1024.png), [desktop](after/audit-light-1440x950.png) |
| No file selected | [Phone](before/empty-light-390x844.png) | [Phone](after/empty-light-390x844.png) |
| Local CSV | [Desktop](before/preview-light-1440x950.png) | [Desktop](after/preview-light-1440x950.png), [phone](after/preview-dark-390x844.png) |

## Verification

Base `4a4f7d32c7811f248e87b221b4aeaffa9727d0e4` includes R1 #133. Tested application `abae5826d02f176f041f9febb117bb4e47df4a81` changes only the two routes and flight display files. The evidence commit adds no runtime changes.

- The standard seed created a manual January flight. The replay added a February flight through the existing mutation with source set to sync. Both appeared in another tab and after reload. Enter and Space changed the source. Season selection, package, sector, airline and date searches returned the expected counts. The fixture had one season. The full MFF process and permission matrix were outside L4.
- The preview split MT / UMJ P and omitted JUALAN AGENT. A short file showed an error and retained the two previous rows. Headers alone produced zero rows. Selecting a valid file recovered. Reload cleared the preview. The saved query returned identical rows before and after. The missing sixth row now has a display error. The parser's mapping, fixed season, filtering and package rules remain unchanged. No import writes or O2 workflow changes were added.
- Chromium saw loading followed by an alert with no table when the replay delayed responses and injected an invalid argument into the local audit subscription. This was a test fault. The replay did not simulate a disk failure. Chromium checked opaque foreground contrast of the selected filter, both badges and the result count against 4.5:1 in both themes.
- Chromium 159.0.8154.6 and WebKit 27.2 passed the document and content overflow checks from 320 to 1440 px. At 320×510, forward and reverse Tab (Option+Tab in WebKit) kept the audit controls and source triggers visibly focused below the sticky header. Enter opened the file chooser.
- Both inspectors exposed five column headers and a row header followed by four cells on each page at 320, 390, 768 and 1440 px. WebKit ignored duplicate card captions. The private WebKit inspector interface depends on the Playwright build. Inspector results do not establish spoken VoiceOver associations. Native Safari and physical devices remain unverified.
- `pnpm lint` passed with 51 warnings outside the edited files. `pnpm typecheck` passed and `pnpm test` passed all 837 tests. No quotation or PDF logic changed.

## Replay

1. Use Node 24 and the base above. Run `pnpm install --frozen-lockfile`. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed and web startup. Use a new external directory. This run used web 3904 and SQLite Convex 14922 and 14923. Keep the generated account and session private.
2. Copy [replay.mjs](replay.mjs) from this evidence directory into the run directory. In that directory run `npm install --prefix . --no-audit --no-fund playwright@1.65.1` and install its matching Chromium and WebKit (2388). Keep REVISION_UI_WEB_PORT exported. Run `node replay.mjs before --capture`. This adds the synced example once. The script uses the snapshot's Convex client.
3. Stop the owned web process. From the tested application commit copy the two Flights page files and replace the snapshot's src/features/flights directory with the tracked version, including both file removals. Preserve the private environment. Run the guide's install command again and restart Next in the snapshot. No fixture-only application edits are needed.
4. From the run directory run `node replay.mjs after --capture` and `node replay.mjs failure`. Omit the capture flag to repeat functional checks without writing images. Run within the fixture session lifetime.
5. Stop the owned Next process and run the guide's stop command. This run removed the private fixture state and confirmed all three listeners closed.
