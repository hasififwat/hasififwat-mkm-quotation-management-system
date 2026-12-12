# D1 client creation and inquiry history

At 768 px the rail left too little room for the profile's three columns. The last zero of RM 10,800.00 fell onto its own line. The [profile](../../../../src/features/clients/ClientDetailPage.tsx) now stacks the metrics below 40 rem of available width. It uses the directory's labelled cards for standalone quotations. The extra record details cost vertical space. The summary counts all three current quotes. Only one belongs under Standalone Quotations.

[PR #125](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/125) already delivered the profile and split timeline requested in [#124](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/124). The Expanded prototype links client names to inquiries and current quotes. Its listing comparisons show the value of grouping records, but its combined history omits the app's eligibility rules. D1 keeps the split pane at 880 px of available space, the narrow disclosure and the option menu. [InquiryComparison](../../../../src/features/clients/InquiryComparison.tsx) gives narrow options the full row for package and dates. Status, saved amount and menu follow. The directory preview is unchanged. The [create route](../../../../src/app/%28protected%29/clients/create/page.tsx) wraps the existing form in a card. It keeps the shared form and builder untouched.

## Matched views

Base `4a4f7d32c7811f248e87b221b4aeaffa9727d0e4` includes R1 #133. Tested application `692d83f171e2e27b93c54d7d98a2d057d72b426b`. All three application files matched the snapshot byte for byte. The evidence commit adds only this directory.

[Before](before) and [after](after) contain 24 pairs from Chromium 159.0.8154.6 at 1×. Each pair uses the same fixture, theme, viewport, focus target and scroll command. Name and profile start at the top. Options align the focused timeline button to the start, so the new scroll margin is visible. History opens with focus on its trigger at the bottom of the page. The wide timeline always has a selected inquiry. The other widths start collapsed. The sidebar account area is masked.

| View | 1440×950 | 768×1024 | 390×844 |
| --- | --- | --- | --- |
| Create light | [before](before/create-light-1440x950.png) / [after](after/create-light-1440x950.png) | [before](before/create-light-768x1024.png) / [after](after/create-light-768x1024.png) | [before](before/create-light-390x844.png) / [after](after/create-light-390x844.png) |
| Create dark | [before](before/create-dark-1440x950.png) / [after](after/create-dark-1440x950.png) | [before](before/create-dark-768x1024.png) / [after](after/create-dark-768x1024.png) | [before](before/create-dark-390x844.png) / [after](after/create-dark-390x844.png) |
| Profile light | [before](before/profile-light-1440x950.png) / [after](after/profile-light-1440x950.png) | [before](before/profile-light-768x1024.png) / [after](after/profile-light-768x1024.png) | [before](before/profile-light-390x844.png) / [after](after/profile-light-390x844.png) |
| Profile dark | [before](before/profile-dark-1440x950.png) / [after](after/profile-dark-1440x950.png) | [before](before/profile-dark-768x1024.png) / [after](after/profile-dark-768x1024.png) | [before](before/profile-dark-390x844.png) / [after](after/profile-dark-390x844.png) |
| Options light | [before](before/options-light-1440x950.png) / [after](after/options-light-1440x950.png) | [before](before/options-light-768x1024.png) / [after](after/options-light-768x1024.png) | [before](before/options-light-390x844.png) / [after](after/options-light-390x844.png) |
| Options dark | [before](before/options-dark-1440x950.png) / [after](after/options-dark-1440x950.png) | [before](before/options-dark-768x1024.png) / [after](after/options-dark-768x1024.png) | [before](before/options-dark-390x844.png) / [after](after/options-dark-390x844.png) |
| History light | [before](before/history-light-1440x950.png) / [after](after/history-light-1440x950.png) | [before](before/history-light-768x1024.png) / [after](after/history-light-768x1024.png) | [before](before/history-light-390x844.png) / [after](after/history-light-390x844.png) |
| History dark | [before](before/history-dark-1440x950.png) / [after](after/history-dark-1440x950.png) | [before](before/history-dark-768x1024.png) / [after](after/history-dark-768x1024.png) | [before](before/history-dark-390x844.png) / [after](after/history-dark-390x844.png) |

## Checks

At 320 px, Shift+Tab put Edit behind the sticky header in Chromium on the first implementation. The profile now reserves 6 rem above focused controls during scrolling. Chromium and WebKit 27.2 passed forward and reverse focus center hit tests at 320 and 390 px. WebKit required Option+Tab. Enter opened the timeline, Space collapsed it and Escape returned focus from the menu. Both engines retained the selected inquiry across resizing. The expanded profile passed horizontal overflow checks at all four widths, including 320×844. A separate long name and phone passed at 320 px.

Chromium's full accessibility tree and WebKit's inspector exposed the named Inquiry history and Quotations lists and the first option's named action button at both phone widths. The WebKit probe uses a private Playwright interface. These checks do not verify VoiceOver speech, native Safari, physical devices or contrast ratios.

The browser delayed loopback responses and sent an invalid client ID only for the inquiry subscription. Both engines showed loading and then the inline alert. The RM 4,800 standalone record remained readable. Both the archived family and historical revision still opened in the disclosure with saved review links.

Chromium at 320 px exercised required fields, a whitespace name, a duplicate phone warning and creation with a new phone. The directory showed the new client after reload. A second page showed the phone and empty current and historical records. The following writes used the same synthetic account. Each step reloaded the profile, opened the directory preview in another page and reread the inquiry through the public query.

| Action | Observed result |
| --- | --- |
| Record follow-up | The server deadline advanced. Both options stayed active. |
| Review and accept | Escape returned focus to the menu trigger. Confirmation stayed disabled until verification. Accepting the RM 3,600 revision closed the RM 2,400 option. The winner's menu offered only View. |
| Undo acceptance | Both options became active again. |
| Close option | The first became read-only. The second stayed active. |
| Close inquiry | Both closed. Follow-up disappeared. |

The browser covered state-based eligibility under active revision release. It did not cover every role, release mode or a forced duplicate save. No quotation save logic or PDF code changed. No separate PDF suite ran. The 16 preview tests and seven inquiry tests passed. The full suite passed 837 tests. Typecheck passed. Lint returned 56 existing warnings and no errors.

## Replay

1. Save [history.mjs](history.mjs), [profile.mjs](profile.mjs) and [L1 seed.mjs](../L1/seed.mjs) outside the checkout. On the base above use Node 24 and `pnpm install --frozen-lockfile`. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through the initial seed. Use a new external directory and free loopback ports. This run used 3911 for Next and 14932 and 14933 for Convex.
2. Copy the three scripts to that directory. With the guide's variables exported, run `node "$REVISION_UI_RUN_DIR/seed.mjs" legacy`, then `node scripts/revision-ui/control-fixture.mjs migrate`, then `node "$REVISION_UI_RUN_DIR/seed.mjs" options`. Run `node "$REVISION_UI_RUN_DIR/history.mjs"` once. It appends a synthetic standalone revision for Aina, archives that family and revises one inquiry option. It uses public handlers on the disposable backend.
3. Start Next in the snapshot per the guide with `--hostname 127.0.0.1`. In the external directory run `npm install --prefix . --no-audit --no-fund playwright@1.65.1`. Use its matching Chromium and WebKit builds. Run `node profile.mjs before`.
4. Stop the owned web process. Copy the three linked application files from the tested commit into the snapshot at the same paths. Reinstall fixture controls as described in the guide and restart Next. Leave the snapshot environment intact. The manifest retains the original base commit.
5. In the external directory run `node profile.mjs after`, then `node profile.mjs check`. Run `node profile.mjs writes` last and only once per fresh fixture. This changes the records used for the comparisons.
6. Stop the owned Next process. In the checkout run `node scripts/revision-ui/control-fixture.mjs stop`. Cleanup confirmed removal of private state and all three listeners closed. Run `node --test scripts/client-inquiry-preview.test.mjs scripts/inquiries.test.mjs`, `pnpm lint`, `pnpm typecheck` and `pnpm test`.
