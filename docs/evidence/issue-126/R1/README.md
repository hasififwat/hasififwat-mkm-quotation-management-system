# R1 review of the Clients pilot

[The design decision](../../../../DESIGN.md#r1-decision-for-responsive-listings) accepts the visual pattern. Staff can identify the client and read each saved amount without panning sideways. The cost is more vertical travel. No pilot repair blocks reuse. This review changes no listing.

## What changed on screen

I inspected each [L1 before and after image](../L1/README.md#matched-views-for-r1) separately. The 12 pairs cover collapsed and expanded Clients in light and dark at 1×. Each starts at the top with keyboard focus on Aina Sample's disclosure. The contrasts below held in both themes.

| View | Collapsed | Expanded |
| --- | --- | --- |
| 1440×950 | The long name and phone used to push Client Since beyond the right edge. Both now wrap. Initials, the profile link, and the count separate identity from metadata. The pager moves below the fold. | The focus outline remains distinct against the tinted row. The leading rule groups three bordered records. The standalone heading separates the draft from the two options. Amounts align on the right. |
| 768×1024 | The rail leaves too little room for six columns. The old view showed names alone. Four labelled fields now fit beneath each name. A long word can leave one letter on the next line. | Dates and record information wrap below the actions. The first status and amount fit together. More history continues below the viewport. |
| 390×844 | Three complete cards fit. The two-by-two field layout distinguishes a zero count from a missing last date. Search and Agent stay above the results. | The old view cut through the dates and hid amounts. The first card now shows Preview, Edit, Active, and RM 3,600. Scroll for the RM 2,400 option and RM 4,800 standalone draft. |

The [L1 replay](../L1/README.md#what-the-replay-showed) reports opaque contrast checks for the link, muted label, and focus ring. I saw a clear ring in both themes. Those measurements exclude translucent badge states. I accept the occasional short final line to preserve the whole value.

## What stays specific to each list

The [F4 evidence](../F4/README.md#matched-evidence) uses a different fixture with one RM 5,000 draft. I compared all 66 pairs by RGB pixels and dimensions. Only the 12 options pairs and one light tablet Clients expansion differed. I inspected representative views of both lists, including the phone [Agent](../F4/after/clients-options-dark-390x844.png) and [Fields](../F4/after/quotations-options-dark-390x844.png) focus indicators, loading and empty views, and the [Clients read failure](../F4/after/clients-failed-dark-390x844.png). Keep unavailable totals distinct from zero.

L1 changed only three Clients source files. The F4 [desktop expansion](../F4/after/quotations-expanded-light-1440x950.png), [tablet expansion](../F4/after/quotations-expanded-dark-768x1024.png), [phone row](../F4/after/quotations-collapsed-dark-390x844.png), and [phone expansion](../F4/after/quotations-expanded-light-390x844.png) remain the Quotations comparator. The phone shows the reference and client but requires horizontal travel for status, amount, and the action menu. L2 owns that correction. F4's single record cannot prove simultaneous expansion.

I opened both lists in the handover's MKM-Workspace.html and MKM-Expanded.html. In Expanded I changed themes, closed and reopened the first disclosure, then opened the second. The first closed on both lists. Keep the app's independent Quotation expansions. The two four-page Listing and Expanded comparison PDFs pair reconstructions with concepts. They illustrate intent only. Q-1048 and Q-1042 both show RM 47,940. Six triple passengers with RM 600 transfers differ from four quad and two double passengers with RM 1,000 transfers. Preserve the saved allocation and charges in L2. The Clients pilot proves grouping and access to review, not an allocation comparison.

## Browser evidence on the merged application

I replayed the 14-client L1 fixture at 390×844, 320×844, 768×1024, and 1440×950. Neither engine showed document overflow or directory descendants with more than 1 px of extra scroll width, excluding inputs. All six Preview and Edit links passed trial clicks after scroll. The new light phone captures supplement the original pairs.

| Browser | Second option and standalone draft | Long name and phone |
| --- | --- | --- |
| Chromium 159.0.8154.6 | [Actions and totals](chromiumbottom.png) | [Wrapped fields](chromiumlong.png) |
| WebKit 27.2, build 2388 | [Actions and totals](webkitbottom.png) | [Wrapped fields](webkitlong.png) |

At 390 px, Enter opened the focused disclosure. Forward and reverse navigation reached the profile, each reference and action, and the next client. The focused element's center remained visible. Chromium used Tab. Plain Tab skipped links and buttons in this macOS WebKit setup. Option+Tab included them. Space closed the panel after resize and focus stayed on its button. WebKit printed RM without a space before the number. The amounts agreed.

The [directory](../../../../src/features/clients/ClientsListingPage.tsx) renders a block table with grid rows at narrow widths. The four visible captions have `aria-hidden`. Losing the original headers could make the two dates indistinguishable. The [probe](review.mjs) separates three kinds of evidence.

- Playwright's role locators found six column headers and ten row headers. These are DOM-derived expectations.
- Chromium's `Accessibility.getFullAXTree` exposed the Clients table, an empty disclosure header, Name, Phone, Quotations, Last Quotation, and Client Since. Aina's row contained a disclosure cell, a row header, and four cells. The phone and dates were values alone. The count was "3 current quotations".
- WebKit's `DOM.getAccessibilityPropertiesForNode` reported both rows under the table with the same ordered roles. The header objects had empty labels. Their accessible child IDs resolved to the five header texts. WebKit ignored the four duplicate captions. Only the count had an explicit field label. The phone and dates rely on their content and column position.

The suspected loss of table roles did not reproduce. Neither inspector establishes spoken header associations. Native Safari, VoiceOver, physical devices, and a full permission matrix remain unverified. Recheck the two date columns with VoiceOver during accessibility QA. If navigation loses their context, expose the labels with the values before copying that implementation.

## Reproduce the review

| Evidence | Base | Tested application |
| --- | --- | --- |
| F4 #131 | `25258efe3f94a75553a0439ac6fe3004e864a0b3` | `92f10595cc4bdc84b2cc001a2fb5d079bdcad470` |
| L1 #132 | `53e1079806ccd72cc863a7db6b6c53509276daa8` | `0b50bd7dae4214cedd3174181b2ba600619d024d` |
| R1 | `migration/nextjs-upgrade` including #132 | `70bb397fd6e0f8e67d442d12d11aaf60b58d48f1` |

1. Use the R1 commit above and Node 24. Run `pnpm install --frozen-lockfile`. Follow the [local guide](../../../../scripts/revision-ui/README.md) and [L1 seed sequence](../L1/README.md#replay) on that commit. Use a fresh external run directory. This run used loopback ports 14893 and 14894 for SQLite Convex and 3893 for Next dev. Start Next in the snapshot. Skip the L1 source swap.
2. Copy [clients.mjs](../L1/clients.mjs) and [review.mjs](review.mjs) to the run directory. From there use the [F1 setup](../F1/README.md) with Playwright 1.62.1 and the installed Chromium via `CHROMIUM_PATH`. Run `node clients.mjs check` and `node clients.mjs failure`. Both passed, including rapid search, Back, paging, and standalone history during an injected inquiry failure.
3. In that directory run `npm install --prefix . --no-audit --no-fund playwright@1.65.1`. Use its matching WebKit build. Version 1.62.1 failed at page creation with build 2388. Run `node review.mjs --capture` once in the fresh directory. Omit the flag to repeat checks without replacing images. The WebKit inspector session uses a private Playwright interface tied to this version.
4. Stop the owned Next process and run the guide's stop command. Cleanup removed private state and all three listeners closed. Only the disposable fixture received seed writes. No browser save or archive ran.

Repository checks passed with 56 existing lint warnings, a clean typecheck, 837 tests, and 16 client inquiry tests. No quotation logic changed. R1 did not repeat the submission or PDF suites.
