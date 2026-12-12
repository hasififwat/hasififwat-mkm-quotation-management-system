# F4 shared list controls

Staff can use the keyboard to filter Clients and choose Quotation fields with the same controls. The two lists still have different rules for opening rows, searching and moving between pages. [Issue #126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) assigns the Clients pilot to L1 and visual review to R1.

The base was `25258efe3f94a75553a0439ac6fe3004e864a0b3`, including F3 #130 and O4 #129. The tested application was `92f10595cc4bdc84b2cc001a2fb5d079bdcad470`. The following commit adds evidence only.

## What the lists share

[TableToolbar](../../../../src/components/ui/table-toolbar.tsx) already provides a named search form and wraps controls at its container breakpoint. Clients keeps [ListPageLayout](../../../../src/components/ui/list-page-layout.tsx). Quotations keeps its wider workspace. Both HTML references and the listing and expansion comparisons informed the review. The Expanded example opens one row per list and replaces narrow tables with cards. Production still scrolls tables internally.

[Agent and Fields](../../../../src/components/ui/list-choices.tsx) share the popover, local text search and labelled switches. Each feature supplies choices, checked values and actions. Agent retains repeated pic parameters and Clear filter. Fields keeps visibility local and preserves Hide All and Show All. The two list searches retain their own debounce intervals and navigation.

[Shared controls](../../../../src/components/ui/list-controls.tsx) take a disclosure label, current expansion and a callback. The button points to its detail row only while mounted. Clients owns one ID and clears it on query changes. Quotations retains TanStack expansion and spans the visible columns. The pager disables actions without handlers. Features decide when to supply them, including the existing browser Back behavior. Loading has a persistent status region. Empty text has one visible status. A failed client read raises an alert and keeps the count unavailable. Quotation read errors still follow the existing route behavior.

## Matched evidence

[Before](before) and [after](after) contain 66 pairs. Both themes cover 1440×950, 768×1024 and 390×844 at 1×. Each list has collapsed, expanded, options, loading and empty views. Clients also has an invalid cursor failure. The synthetic email is masked. No document overflow occurred.

| View | Before | After |
| --- | --- | --- |
| Client directory | [Desktop](before/clients-collapsed-light-1440x950.png) | [Desktop](after/clients-collapsed-light-1440x950.png) |
| Client history | [Tablet](before/clients-expanded-dark-768x1024.png) | [Tablet](after/clients-expanded-dark-768x1024.png) |
| Agent focus | [Phone](before/clients-options-light-390x844.png) | [Phone](after/clients-options-light-390x844.png) |
| Fields focus | [Phone](before/quotations-options-dark-390x844.png) | [Phone](after/quotations-options-dark-390x844.png) |
| Saved adjustments | [Desktop](before/quotations-expanded-light-1440x950.png) | [Desktop](after/quotations-expanded-light-1440x950.png) |
| Read failure | [Phone](before/clients-failed-dark-390x844.png) | [Phone](after/clients-failed-dark-390x844.png) |

Pillow compared the full RGB images with ImageChops.difference. All 12 options pairs changed around the shared switches and focus indicators. Of the remaining 54 pairs, 53 matched exactly. The expanded light tablet Clients pair changed by one level in red and green at (267, 350).

Enter opened details and Space closed them with focus retained. Tab reached the first switch. Escape restored trigger focus. The replay selected and cleared an agent, hid individual and all fields, restored fields and searched both lists. It held loopback WebSocket replies during search to capture the real busy states. The post-change checks also covered agent search across reopening, filters after reload, six visible columns after hiding Amount, the current action menu, Archived and Back. The first implementation repeated the empty message in a hidden region. The final replay found one message and one status inside each empty table.

The [phone example](page.tsx.txt) composes a list item, Card, disclosure and definition list. Its [four views](phone) show wrapped names and references with keyboard focus. The example uses local page indexes to exercise enabled and disabled buttons. It has no product route or data access. L1 owns the real card layout.

## Replay and limits

1. Follow the [disposable fixture guide](../../../../scripts/revision-ui/README.md) through migration on the base. Use the [F1 browser setup](../F1/README.md). This run used Node 24, Playwright 1.62.1, Chromium 158.0.8127.18, Next dev on 3884 and SQLite Convex on 14884 and 14885.
2. Start the snapshot web process. Copy [lists.mjs](lists.mjs) into the run directory and run `node lists.mjs before` there. Keep the same migrated RM 5,000 standalone draft for both runs.
3. Stop Next. Copy the five changed source files from the tested application into the snapshot at their original paths. Compare each copy with the checkout, reinstall the local fixture controls and restart Next. The manifest retains the base SHA. Run `node lists.mjs after`. The committed pairs come from the matched capture pass. The final script adds action and navigation checks after capture and passed a second replay.
4. In the disposable snapshot only, copy [page.tsx.txt](page.tsx.txt) to `src/app/f4/page.tsx`. Copy [phone.mjs](phone.mjs) to the run directory and run `node phone.mjs` there. This was the only extra route. Stop Next and run the fixture stop command. Cleanup removed private state and all three listeners closed.

Lint passed with 56 existing warnings. Typecheck, 837 tests, 127 complete-submission checks and the F1 replay passed. The PDF browser raster matched. The PDF check did not verify Convex generation. The client inquiry tests now load the real shared controls for row assertions.

One synthetic record cannot verify multiple simultaneous expansions or real cursor transitions. No screen reader, second browser, production build, quotation read failure, role matrix or business writes ran. L1 follows F4 merge. R1 reviews L1 before other lists adopt its styling.
