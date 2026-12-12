# O5 · Overview

Staff can open recent work from the sidebar. The old dashboard showed sample analytics. Login still opens Packages.

For [#126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126), the base was `a87650f5356412bbcd7a86f23f918d99c405d6e6`. The query commit was `1f3b6254`. The tested implementation was `b2713dea4b3bcafccbaf49c834d0c6938244610e`. I compared the five changed application and Convex files in the disposable snapshot with the tested checkout.

## What the numbers mean

Overview takes five rows in the default updated order from the Current list. The count comes from the full result before pagination. A reference opens the exact saved review. A name opens the canonical client. View saved drafts uses the current status filter, including inquiry overrides. It cannot restore unsaved browser edits. The action stays available when the recent read fails.

The duplicate count uses the same eligible groups as manual review. Flight Audit counts all persisted flights. Both queries authenticate before database access. They avoid sending allocations, review tokens and flight edit tokens to Overview. The reads still scale with the underlying lists. No production volume test ran.

## Matched captures

The [before](before) and [after](after) directories contain six Chromium 159.0.8154.6 pairs at 1×. Each uses the same migrated fixture, theme, viewport, top scroll position and focus on the theme toggle. The sidebar footer is masked. All PNG dimensions matched. Overview has no expandable rows.

| Viewport | Light | Dark |
| --- | --- | --- |
| 1440×950 | [Before](before/overview-light-1440x950.png) · [After](after/overview-light-1440x950.png) | [Before](before/overview-dark-1440x950.png) · [After](after/overview-dark-1440x950.png) |
| 768×1024 | [Before](before/overview-light-768x1024.png) · [After](after/overview-light-768x1024.png) | [Before](before/overview-dark-768x1024.png) · [After](after/overview-dark-768x1024.png) |
| 390×844 | [Before](before/overview-light-390x844.png) · [After](after/overview-light-390x844.png) | [Before](before/overview-dark-390x844.png) · [After](after/overview-dark-390x844.png) |

## Results

[Browser checks](check.mjs) passed in Chromium and WebKit 27.2. Both engines redirected anonymous visits to login. The signed-in fixture had three current drafts, zero eligible duplicate groups after migration and two saved flights. The current and filtered lists matched the displayed references and review URLs. Duplicate review was empty and Flight Audit showed two. The links opened review, client, new client and new quotation. Handler tests also covered a nonzero legacy duplicate group.

Both themes fit 1440, 768, 390 and 320 px. At 1440 and 320 px, keyboard traversal preserved visible focus and axe found no WCAG 2 A, AA or 2.1 AA violations in the Overview content. Native screen readers and physical devices were outside this run. The loading check held ordered socket requests. Invalid arguments injected into one subscription at a time produced unavailable states while the other reads stayed visible. These were simulated failures.

[History checks](history.mjs) rejected anonymous calls to all three readers. A real retained-selection revision replaced the original in Overview. The current count stayed at three. Archiving one family at a time through the list in a second tab changed the count to two, one and zero. Reload preserved each result. Archived ended with three families. History included all four saved records, including the earlier revision. The empty message appeared only after the last archive.

At the tested SHA, lint passed with 50 warnings and no errors. Typecheck, 846 tests and 127 complete-submission checks passed. The PDF browser raster matched the one-page baseline with two embedded images. The raster check does not verify the Convex PDF worker.

## Replay

1. Keep the O5 scripts outside the checkout. Use Node 24 and install dependencies with `pnpm install --frozen-lockfile` on the base. Follow the [runtime guide](../../../../scripts/revision-ui/README.md) through seed with a fresh external directory, web port 3925 and backend ports 15032 and 15033. Run `node docs/evidence/issue-126/D3/seed.mjs` before the guide's migrate command. Migration freezes legacy creation.
2. Start Next in the snapshot as documented with `--hostname 127.0.0.1`. Copy the three O5 scripts into the run directory. There install `npm install --prefix . --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1` and the matching Chromium and WebKit builds. Run `node capture.mjs before`.
3. Stop Next. From the tested checkout copy each file from `git diff --name-only a87650f5 b2713dea -- src convex` into the same relative path under the snapshot source. Preserve the private environment. Run the guide's install command again and restart Next. The manifest still names the base. Only the guide's internal controls were added.
4. In the run directory run `node capture.mjs after`, `node check.mjs` and finally `node history.mjs --append` once. The last check creates a revision and archives all three disposable families. Start a fresh fixture to repeat it.
5. In the tested checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission` and `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"`. Stop Next and run the guide's stop command. Cleanup removed private state and all three ports closed.
