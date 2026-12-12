# Package forms · #126 O1

Staff can compare a draft with the rates and flights saved when they opened the editor. The [phone editor](after/edit-light-390x844.png) starts with the summary closed so the Name field fits. Opening [saved details](after/saved-light-390x844.png) costs one extra action. The shell owns the edit heading. Create from schedule has its own page heading because that breadcrumb is plain text.

Base `319d62040d97a85bec3f68951b3afe75b688f007` includes [D4](../D4/README.md) (#139) and [L4](../L4/README.md) (#135). All 16 changed files in the disposable source matched tested commit `7f50b96bf5acdfa261c0f5a445f283e6234f46d4`. The handover pairs rates with dates. We retained the six steps, existing write endpoints and D4 links. Package sync stays with O3.

## Matched Chromium views

[Before](before) and [after](after) contain 24 matching pairs. Each row includes light and dark at 1440×950, 768×1024 and 390×844, 1×, en-US, Asia/Kuala_Lumpur. The replay returns to the top, hides the Next dev indicator and masks the synthetic email. Dimensions and desktop and tablet masks passed pixel checks. The baseline normally opens saved details. The replay sets the same disclosure state on both versions.

| State and focus | Before | After |
| --- | --- | --- |
| Create, Name | [Desktop](before/create-dark-1440x950.png) | [Desktop](after/create-dark-1440x950.png) |
| Edit, Name | [Phone](before/edit-light-390x844.png) | [Phone](after/edit-light-390x844.png) |
| Saved details, disclosure | [Phone](before/saved-dark-390x844.png) | [Phone](after/saved-dark-390x844.png) |
| Schedule, first group open | [Tablet](before/schedule-dark-768x1024.png) | [Tablet](after/schedule-dark-768x1024.png) |

## Verification

- Chromium 159.0.8154.6 saved both manual years, 2025/2026 and 2026/2027. Each opened in another tab and after reload with its year as season, RM 1,500.75 and no flights. Each double click sent one request. The main form has no independent season picker.
- A draft change left RM 7,120.55 in the opening snapshot. Saving replaced that rate with RM 7,450.25. An older editor got HTTP 409 and kept its name change with Save blocked. The second tab and reload retained the winner, zero price, disabled room, School holidays season and both manual and synced flights. Flight audit showed two scoped records.
- The schedule had two Orchid groups. Selecting RAMADAN alone sent one request and reopened with RM 7,250.35, SV812 and both February dates. Uploading again marked it as existing. The form still offers only 2026/2027. The workflow test covers identical flight details in two seasons. Each row keeps its CSV season. No majority or tie inference runs here. #95 concerns separate legacy repair. No repair or sync ran.
- Chromium and WebKit 27.2 checked 390×844 and 320×510. Tab or Option+Tab reached Name and both saved links. Enter and Space operated the disclosure. Both browsers checked the six steps at 320, keyboard selection, Escape and focus return, required year, invalid name, negative price, switching seasons, blank and fractional rates, retained selection and an aborted schedule save. The first invalid field remained visible below the header. A header-only CSV showed an empty state.
- Chromium held Convex messages to verify loading, then used an invalid package ID for a read failure. Injected HTTP 400 and network aborts retained the draft. An uncertain outcome blocked resubmission. An inverted date range showed a schedule error. These faults do not simulate a committed write with a lost response.
- Browser inspectors exposed Name, the saved link and the schedule disclosure. Axe 4.14.1 checked WCAG 2 A, AA and 2.1 AA rules in light and dark. Chromium reported no violations in the sampled views. WebKit flagged two unnamed Base UI focus guards in each open schedule dialog. The replay reports these and rejects other findings. Native VoiceOver, physical devices and a browser role matrix remain unverified.
- Lint passed with 51 existing warnings. Typecheck passed. All 840 tests passed. The separate package auth, complete submission and focused suites passed 32, 127 and 75 checks respectively. The focused suite includes authorization, references, stale writes and workflow tests. Quotation and PDF logic did not change.

## Replay

1. Keep a copy of [replay.mjs](replay.mjs), [rooms.json](rooms.json) and [details.mjs](../D4/details.mjs) outside the checkout. Use Node 24, the base commit, `pnpm install --frozen-lockfile` and the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed. Use a new external directory, web 3921 and backend 14992/14993. Skip migration.
2. Copy the three files into the run directory. There run `npm install --prefix . --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1`, install the matching Chromium and WebKit if needed, then run `node details.mjs seed`. In the disposable source only, verify the self-hosted URL is http://127.0.0.1:14992 and no other deployment is configured. Run `node_modules/.bin/convex import --table room_templates --append --yes ../rooms.json` once. This supplies the single Double template. No fixture-only application code was added.
3. Start Next in the snapshot as in the guide with `--hostname 127.0.0.1`. From the run directory with the web port exported, run `node replay.mjs before`. Stop the owned Next process. Check out the tested commit and copy files from `git diff --name-only 319d6204 7f50b96b -- src scripts` to matching paths in the snapshot. Preserve the generated environment. Repeat the guide's install step and restart Next.
4. Run `node replay.mjs after`, `node details.mjs failure` and `node replay.mjs` with each of `check`, `inspect`, `errors` and finally `writes`. WebKit inspection uses Playwright's private inspector interface. Writes change the fixture. The final writes run used a fresh disposable backend prepared directly from the tested commit with the same seeds after correcting the manual season expectation in the replay.
5. Stop Next and run the guide's stop command. Both runs removed private fixture state. All three ports closed.
6. In the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:packages-auth`, `pnpm test:complete-submission` and `node --test scripts/package-{flights-authorization,stale-edits,references,reference-route,workflows}.test.mjs`.
