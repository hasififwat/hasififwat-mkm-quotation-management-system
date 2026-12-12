# Package forms · #126 O1

Staff can compare a draft with the rates and flights saved when they opened the editor. The [phone editor](after/edit-light-390x844.png) starts with the summary closed so the Name field fits. Opening [saved details](after/saved-light-390x844.png) costs one extra action. The shell owns the edit heading. Create from schedule has its own page heading because that breadcrumb is plain text.

Base `319d62040d97a85bec3f68951b3afe75b688f007` includes [D4](../D4/README.md) (#139) and [L4](../L4/README.md) (#135). The initial 16 changed files in the disposable source matched `7f50b96bf5acdfa261c0f5a445f283e6234f46d4`. The handover pairs rates with dates. We retained the six steps, existing write endpoints and D4 links. Package sync stays with O3.

## Schedule target year follow-up

Tested implementation `d398dd323418050265111021a090bdfa3f464ef1` follows `52aa30d6a0d2b4c65b15399438ee9fcb3fb765d6`. All six changed files matched the disposable runtime. The [old selection](before/target-light-390x844.png) marked BIASA as existing because the file name indicated 2025/2026. The [corrected selection](after/target-light-390x844.png) identifies the action in 2026/2027 for each group. This remains the only schedule save year.

| Iris group | 2025/2026 file year | 2026/2027 target before save | Observed after save |
| --- | --- | --- | --- |
| BIASA | Present | Absent | Created a new package with SV810. The source record stayed identical. |
| RAMADAN | Absent | Present | Added SV812 to the same package ID. Rooms and rates stayed identical. |

The [replay](target-year.mjs) checks the source year on both submitted flights, the target year on the request and both saved results in a second tab and after reload. Chromium and WebKit checked the dialog labels and widths in both themes down to 320 px. Chromium delayed and faulted only the target lookup. Neither the loading nor failure state exposed selection or Save.

A lookup is a snapshot. The form sends the reviewed ID for an update and explicit null for a create. The existing mutation checks every expectation against its own name, season and year match before any writes. An intervening create in the disposable backend produced HTTP 409, preserved the selection and left the new package without flights. Handler tests also cover removal and replacement. Callers that omit the optional expectation keep the original write behavior. Changes to flight fields on the same package remain outside this identity check.

Lint passed with 51 warnings and typecheck passed. All 844 tests passed. Separate runs passed 32 authorization checks, 127 complete submission checks and 143 focused checks including supported years. The original browser checks, inspector checks, validation faults and writes passed again. WebKit still reported the shared focus guards described below.

## Matched Chromium views

[Before](before) and [after](after) contain 30 matching pairs. The six target dialog pairs compare the follow-up against the initial PR. The other pairs use the original migration base. Each row includes light and dark at 1440×950, 768×1024 and 390×844, 1×, en-US, Asia/Kuala_Lumpur. The replay returns to the top, hides the Next dev indicator and masks the synthetic email. Dimensions and desktop and tablet masks passed pixel checks. The baseline normally opens saved details. The replay sets the same disclosure state on both versions.

| State and focus | Before | After |
| --- | --- | --- |
| Create, Name | [Desktop](before/create-dark-1440x950.png) | [Desktop](after/create-dark-1440x950.png) |
| Edit, Name | [Phone](before/edit-light-390x844.png) | [Phone](after/edit-light-390x844.png) |
| Saved details, disclosure | [Phone](before/saved-dark-390x844.png) | [Phone](after/saved-dark-390x844.png) |
| Schedule, first group open | [Tablet](before/schedule-dark-768x1024.png) | [Tablet](after/schedule-dark-768x1024.png) |

## Initial verification

- Chromium 159.0.8154.6 saved both manual years, 2025/2026 and 2026/2027. Each opened in another tab and after reload with its year as season, RM 1,500.75 and no flights. Each double click sent one request. The main form has no independent season picker.
- A draft change left RM 7,120.55 in the opening snapshot. Saving replaced that rate with RM 7,450.25. An older editor got HTTP 409 and kept its name change with Save blocked. The second tab and reload retained the winner, zero price, disabled room, School holidays season and both manual and synced flights. Flight audit showed two scoped records.
- The schedule had two Orchid groups. Selecting RAMADAN alone sent one request and reopened with RM 7,250.35, SV812 and both February dates. Uploading again marked it as existing. The form still offers only 2026/2027. The workflow test covers identical flight details in two seasons. Each row keeps its CSV season. No majority or tie inference runs here. #95 concerns separate legacy repair. No repair or sync ran.
- Chromium and WebKit 27.2 checked 390×844 and 320×510. Tab or Option+Tab reached Name and both saved links. Enter and Space operated the disclosure. Both browsers checked the six steps at 320, keyboard selection, Escape and focus return, required year, invalid name, negative price, switching seasons, blank and fractional rates, retained selection and an aborted schedule save. The first invalid field remained visible below the header. A header-only CSV showed an empty state.
- Chromium held Convex messages to verify loading, then used an invalid package ID for a read failure. Injected HTTP 400 and network aborts retained the draft. An uncertain outcome blocked resubmission. An inverted date range showed a schedule error. These faults do not simulate a committed write with a lost response.
- Browser inspectors exposed Name, the saved link and the schedule disclosure. Axe 4.14.1 checked WCAG 2 A, AA and 2.1 AA rules in light and dark. Chromium reported no violations in the sampled views. WebKit flagged two unnamed Base UI focus guards in each open schedule dialog. The replay reports these and rejects other findings. Native VoiceOver, physical devices and a browser role matrix remain unverified.
- Lint passed with 51 existing warnings. Typecheck passed. All 840 tests passed. The separate package auth, complete submission and focused suites passed 32, 127 and 75 checks respectively. The focused suite includes authorization, references, stale writes and workflow tests. Quotation and PDF logic did not change.

## Follow-up replay

1. Follow the setup below using `52aa30d6` as the starting commit and include [target-year.mjs](target-year.mjs) in the run directory. After the standard and D4 seeds and room template import, run `node target-year.mjs seed` then `node target-year.mjs before`.
2. Stop Next. Copy the files listed by `git diff --name-only 52aa30d6 d398dd32 -- convex src scripts` from the tested implementation into the snapshot. Rerun the guide’s install command and restart Next. This includes the Convex validator and transaction check.
3. Run `node target-year.mjs` once for each argument in order, `after`, `write`, `race`, `failure`. The failure run injects an invalid query argument over the local WebSocket. Rerun the original browser checks below before the final `writes` changes Safa. Include `scripts/supported-umrah-years.test.mjs` in the focused test command. Stop Next and the fixture. Cleanup removed private state and verified all three ports closed.

## Initial replay

1. Keep a copy of [replay.mjs](replay.mjs), [rooms.json](rooms.json) and [details.mjs](../D4/details.mjs) outside the checkout. Use Node 24, the base commit, `pnpm install --frozen-lockfile` and the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed. Use a new external directory, web 3921 and backend 14992/14993. Skip migration.
2. Copy the three files into the run directory. There run `npm install --prefix . --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1`, install the matching Chromium and WebKit if needed, then run `node details.mjs seed`. In the disposable source only, verify the self-hosted URL is http://127.0.0.1:14992 and no other deployment is configured. Run `node_modules/.bin/convex import --table room_templates --append --yes ../rooms.json` once. This supplies the single Double template. No fixture-only application code was added.
3. Start Next in the snapshot as in the guide with `--hostname 127.0.0.1`. From the run directory with the web port exported, run `node replay.mjs before`. Stop the owned Next process. Check out the tested commit and copy files from `git diff --name-only 319d6204 7f50b96b -- src scripts` to matching paths in the snapshot. Preserve the generated environment. Repeat the guide's install step and restart Next.
4. Run `node replay.mjs after`, `node details.mjs failure` and `node replay.mjs` with each of `check`, `inspect`, `errors` and finally `writes`. WebKit inspection uses Playwright's private inspector interface. Writes change the fixture. The final writes run used a fresh disposable backend prepared directly from the tested commit with the same seeds after correcting the manual season expectation in the replay.
5. Stop Next and run the guide's stop command. Both runs removed private fixture state. All three ports closed.
6. In the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:packages-auth`, `pnpm test:complete-submission` and `node --test scripts/package-{flights-authorization,stale-edits,references,reference-route,workflows}.test.mjs`.
