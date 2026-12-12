# Packages listing, #126 L3

Staff can compare publication status, the lowest enabled room rate and the number of linked departures without scrolling sideways. The [390 px baseline](before/expanded-light-390x844.png) only showed names and durations. The [same results after L3](after/expanded-light-390x844.png) show fewer packages at once but keep the actions beside the name.

The starting point was `4a4f7d32c7811f248e87b221b4aeaffa9727d0e4` on `origin/migration/nextjs-upgrade`, including [R1](../R1/README.md) via #133. The tested application was `ca823bf4866b2d763a4a59abddf8d544f191a11a`. The evidence commit adds no app code.

## Matched views

Chromium 159.0.8154.6 captured the same five disposable records in three seasons at 1×, en-US, Asia/Kuala_Lumpur. Each view starts at the top with keyboard focus on search. The script masks the fixture email and hides the Next development overlay. Expansion applies to seasons. Package details still open in the editor.

| View | Expanded | Collapsed |
| --- | --- | --- |
| 1440×950 light | [before](before/expanded-light-1440x950.png) · [after](after/expanded-light-1440x950.png) | [before](before/collapsed-light-1440x950.png) · [after](after/collapsed-light-1440x950.png) |
| 1440×950 dark | [before](before/expanded-dark-1440x950.png) · [after](after/expanded-dark-1440x950.png) | [before](before/collapsed-dark-1440x950.png) · [after](after/collapsed-dark-1440x950.png) |
| 768×1024 light | [before](before/expanded-light-768x1024.png) · [after](after/expanded-light-768x1024.png) | [before](before/collapsed-light-768x1024.png) · [after](after/collapsed-light-768x1024.png) |
| 768×1024 dark | [before](before/expanded-dark-768x1024.png) · [after](after/expanded-dark-768x1024.png) | [before](before/collapsed-dark-768x1024.png) · [after](after/collapsed-dark-768x1024.png) |
| 390×844 light | [before](before/expanded-light-390x844.png) · [after](after/expanded-light-390x844.png) | [before](before/collapsed-light-390x844.png) · [after](after/collapsed-light-390x844.png) |
| 390×844 dark | [before](before/expanded-dark-390x844.png) · [after](after/expanded-dark-390x844.png) | [before](before/collapsed-dark-390x844.png) · [after](after/collapsed-dark-390x844.png) |

## Decisions and checks

The Workspace prototype shows a starting price and publication state. The comparison PDFs illustrate Clients and Quotations. Packages retains its own season groups, preview and copy action, source explanations and section checks. The [page](../../../../src/app/(protected)/packages/page.tsx) subscribes to the same Convex query through useQueries so a read error can appear inside the listing. The [filters](../../../../src/features/packages/PackageList.tsx) use the shared list choices. The [table](../../../../src/features/packages/components/PackageListTable/data-table.tsx) switches to columns at 56 rem of available space. A 64 rem threshold never fit the pilot's 1000 px maximum.

- Safa Family showed RM 7,120.55. Its disabled RM 100 room did not set the minimum. Safa Winter showed RM 0.00. Both an empty room list and a disabled-only list showed “No enabled rooms”. The existing section check still counts a disabled room with a positive price as entered data. Departure counts include all linked flights. They say nothing about remaining seats.
- Both browsers found the two Safa links after rapid typing and retained the search after reload. Status and season switches supported multiple selections and an empty intersection. Filters remain local. The table resets groups to open when results change. The previous reset hid every match behind a closed heading. The replay checked name sort in both directions, Created sort, both create destinations, matching name and Edit destinations, and the preview dialog.
- The replay held Convex responses to observe the busy table and loading announcement before empty results. A separate Chromium run sent an invalid search argument through the local WebSocket. The page reported the injected read failure and did not claim zero matches.
- Two Chromium tabs shared one synthetic account. The second saw unpublish live and after reload. Republishing there updated the first tab live and after reload. The listing now uses the subscribed status throughout. Cancelling archive kept the sample. Confirming archive hid it in the other tab and left four records after reload.
- Chromium and WebKit 27.2 build 2388 passed at 320, 360, 390, 540, 768, 1024, 1280 and 1440 px. The document fit. No directory descendant other than inputs exceeded its client width by more than 1 px. The checks include an unbroken package name and season. At 320×600 Enter and Space toggled a group. Forward and reverse Tab traversal checked visible focus, the sticky header boundary and center hit testing for every body control. WebKit used Option+Tab. Escape returned focus to Status. The season menu moved focus to the selected group after dismissal.
- Chromium's full accessibility tree and WebKit's inspector exposed seven column headers and a package row with one row header and six cells. WebKit ignored the five duplicate captions. These checks do not establish spoken header associations. Native Safari, VoiceOver and hardware devices remain untested.
- Relative luminance of the opaque CSS colors gave light and dark link contrast of 8.09 and 5.45 against the card. Muted labels measured 6.75 and 7.63. Accent text measured 6.84 and 7.85 on accent. The focus ring against accent measured 12.24 and 7.21. These calculations exclude translucent states.

Lint passed with 56 warnings, including the existing TanStack React Compiler warning. Typecheck passed. All 837 repository tests and the 32 tests in the package authorization command passed. The browser run used one authenticated profile. It did not exercise every permission, clipboard export, mutation failure, editor validation, quotation submission or PDF generation. No editor, quotation, statistics, sync, flight, shared control or backend source changed.

## Replay

1. Use Node 24 and run `pnpm install --frozen-lockfile`. Keep [packages.mjs](packages.mjs) outside the checkout while switching commits. Follow the [local guide](../../../../scripts/revision-ui/README.md) through seed on the starting commit in a fresh external directory. This run used ports 14912, 14913 and 3903. Skip migration. Copy packages.mjs into the run directory.
2. From that directory run `npm install --prefix . --no-audit --no-fund playwright@1.65.1` and install matching Chromium and WebKit with `node_modules/.bin/playwright install chromium webkit` if necessary. The WebKit session uses private Playwright interfaces tied to this version. Run `node packages.mjs seed` once. This adds four records through the authenticated package handler.
3. From the snapshot source directory start `node node_modules/next/dist/bin/next dev --turbopack --hostname 127.0.0.1 --port "$REVISION_UI_WEB_PORT"`. Keep the same environment in the browser terminal. From the run directory execute `node packages.mjs before`.
4. Stop the owned web process. Check out the tested application and copy only the four changed source files into the snapshot at their original relative paths. Run the guide's install command again from the checkout. Restart Next as above. The snapshot used the guide's fixture controls and no other backend edits.
5. From the run directory run `node packages.mjs after`, `node packages.mjs check` and `node packages.mjs failure`. Run `node packages.mjs writes` last because it archives one disposable record. The final replay script uses an explicit browser context for the second tab. The captures and read checks used Playwright's equivalent single-page context.
6. Stop the owned web process and use the guide's stop command from the checkout. This run removed the private fixture state and verified all three listeners closed.
