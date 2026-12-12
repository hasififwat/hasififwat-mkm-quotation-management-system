# D3 duplicate comparison

Staff can check why two quotations both total RM 47,940 before deciding whether to archive either one. In the [phone comparison](after/comparison-dark-390x844.png), 1448H-0002 has four Quad and two Double places, a RM 1,000 transfer and a RM 60 discount. The other quote has six Triple places and a RM 600 transfer. Both remain current until someone confirms Archive.

[Issue #126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) D3 starts at D2 [#142](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/142), `9a36a3465c72b2b8487591a913537b1f4cbfb9d7`. The tested implementation is `1222273a849ee3851f5548b0c6d0d151c46fdc06`. All three changed files matched the disposable snapshot byte for byte.

## What protects the decision

[The page](../../../../src/app/%28protected%29/quotations/duplicates/page.tsx) keeps reference links, Kuala Lumpur save dates and explicit confirmation from [#106](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/106), which addressed [#105](../../issue-105/README.md). Both handover prototypes show paired allocations. The page uses the current inset shell and semantic colors from #125 and #102. A text label marks differences in each item category. Changing only line order leaves the label off. Larger groups wrap in pairs. Phones may require vertical scrolling to reach Archive.

[The query and mutation](../../../../convex/quotations.ts) use the same eligible legacy groups. The query reads saved items by quotation ID for matches only. The displayed total comes from the quotation. If the comparison changes, the open dialog disables confirmation. The server also checks the reviewed data in the archive transaction to catch a change that the browser has yet to receive. This adds a current-record scan to duplicate confirmations. Large inventories were not load tested. The ordinary list archive omits this optional check and retains its existing guards. No change to pricing, revision writes, PDFs, the builder or the dashboard.

## Matched captures

Chromium 159.0.8154.6 at 1× with the same disposable pair, top scroll position, first reference focused and account email masked.

| Viewport | Light | Dark |
| --- | --- | --- |
| 1440x950 | [Before](before/comparison-light-1440x950.png) · [After](after/comparison-light-1440x950.png) | [Before](before/comparison-dark-1440x950.png) · [After](after/comparison-dark-1440x950.png) |
| 768x1024 | [Before](before/comparison-light-768x1024.png) · [After](after/comparison-light-768x1024.png) | [Before](before/comparison-dark-768x1024.png) · [After](after/comparison-dark-768x1024.png) |
| 390x844 | [Before](before/comparison-light-390x844.png) · [After](after/comparison-light-390x844.png) | [Before](before/comparison-dark-390x844.png) · [After](after/comparison-dark-390x844.png) |

## Results

[Browser checks](check.mjs) passed in Chromium and WebKit 27.2 in both themes. Both cards fit side by side at 320, 390, 768 and 1440 px without horizontal overflow. Tab in Chromium and Option+Tab in WebKit reached Archive from the reference. Enter opened the named dialog with focus on Cancel. Escape and Space on Cancel restored focus to the trigger. The accessibility snapshots exposed the named buttons. Axe reported no violations of the selected WCAG A and AA rules in the comparison or dialog at 320 px. Native screen readers, physical devices and the full role matrix remain unverified.

[The Chromium flow](flow.mjs) held a query and injected an invalid argument to check loading and read failure. No archive control appeared on failure. With real queries, one tab opened confirmation for 1448H-0002. The other archived 1448H-0003 and focused the result. The first dialog disabled Archive. Both tabs showed the empty state after reload. Current and Archived linked to the correct records before and after reload. Both saved reviews reopened.

[The dump comparison](persistence.mjs) found only the newer quotation's archive flag and update time changed. Backfill preserved each family's visibility. The disposable dump covers revision receipts. [Handler tests](../../../../scripts/current-family-reads.test.mjs) separately verified both legacy create receipts, out-of-order dates, immutable exclusions and stale decisions after a changed transfer or a removed peer.

Repository lint passed with 50 warnings in unchanged files. Typecheck, all 842 tests and all 127 complete-submission checks passed. The PDF comparison matched the one-page baseline raster with two embedded images. That check does not run Convex generation. These legacy fixtures had no issued artifacts. D3 did not repeat D2's issued-byte checks.

## Replay

1. Copy the five D3 scripts outside the checkout. At the D2 base above, use Node 24 and run `pnpm install --frozen-lockfile`. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed with web port 3913, backend port 15012 and site port 15013. Keep the exported environment for all steps. Leave migration off until step 5.
2. Copy the scripts into the run directory. There run `npm install --prefix . --no-audit --no-fund --save-exact playwright@1.65.1 axe-core@4.14.1` and install Playwright Chromium and WebKit. Run `node seed.mjs` once. The [seed](seed.mjs) uses public legacy create handlers. Start Next in the snapshot as in the guide with `--hostname 127.0.0.1`. From the run directory run [the capture script](capture.mjs) with `node capture.mjs before`. Stop that web process.
3. At the tested implementation, copy the files from `git diff --name-only 9a36a346 1222273a -- src convex scripts` into the snapshot at the same paths. Preserve its private environment. Run the guide's install command again and restart Next. The manifest records the original base. Compare each copied file with its source using `cmp`.
4. From the run directory run `node capture.mjs after` and `node check.mjs`. From the checkout run `node scripts/revision-ui/control-fixture.mjs dump "$REVISION_UI_RUN_DIR/original.json"`. In the run directory run `node flow.mjs archive` once.
5. Repeat the dump command with `reloaded.json`. Run the guide's migrate command and dump to `migrated.json`. From the run directory run `node persistence.mjs`. Stop Next, then run the guide's stop command. This run removed the private fixture and verified all three ports closed.
6. In the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission` and `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"`. Keep logs, dumps and private files outside the checkout.
