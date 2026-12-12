# L5 package usage

Staff can now tell whether a package has never been quoted or has only historical records. The [statistics page](../../../../src/app/(protected)/packages/stats/page.tsx) is the only product change for [#126 L5](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126).

Base `443bc2e09a8ab8006ef55a1ba5a27231839f3e17` includes L2 #136 and L3 #137. Tested implementation `366c169e0426bded03cc8835ecb3846e420b78cb`. The running page and the committed file had the same Git blob. The later O2 merge affects Flights.

## What counts

[Package statistics](../../../../convex/packages.ts) and [quotation filters](../../../../convex/quotations.ts) use the same [current records](../../../../convex/lib/currentQuotations.ts). Current includes the latest quotation in each unarchived family and unarchived standalone legacy records. Only those records contribute to status badges. History includes every other saved record, including the latest quotation in an archived family. Archived shows just the latest archived records. Adding Archived to History would double count them.

Both handover prototypes opened filtered quotations from a package name. The supplied desktop and phone pairs put history in its own field. We kept the existing year, season and publication details, the inset shell from #124 and R1's labelled phone layout. The year and season can have identical values. Each now has a label. There is no expansion or form on this page.

| Disposable package | Current | History | View archived |
| --- | --- | --- | --- |
| Safa Winter | 1448H-0002-R1, Active | 1448H-0002 | Empty |
| Revision verification package | Empty | 1448H-0001 | 1448H-0001 |
| Amanah with a long name | Empty | Empty | No shortcut |

The package name and Current count open the same package filter. History adds `visibility=history`. View archived adds `visibility=archived` when history exists. It can return an empty list because the statistics query supplies no separate archived count. Zero counts remain links. W1 owns changes to the destination tabs, which currently reset filters. D4 owns the editor. L5 feeds release QA.

## Matched captures

Chromium 159.0.8154.6, Next dev, 1×, top left, keyboard focus on Safa Winter, same records and masked account email. At tablet and phone widths the old table put both counts beyond the right edge. The new rows wrap and take more vertical space.

| Size | Light | Dark |
| --- | --- | --- |
| 1440×950 | [Before](before/light-1440x950.png) / [After](after/light-1440x950.png) | [Before](before/dark-1440x950.png) / [After](after/dark-1440x950.png) |
| 768×1024 | [Before](before/light-768x1024.png) / [After](after/light-768x1024.png) | [Before](before/dark-768x1024.png) / [After](after/dark-768x1024.png) |
| 390×844 | [Before](before/light-390x844.png) / [After](after/light-390x844.png) | [Before](before/dark-390x844.png) / [After](after/dark-390x844.png) |

## Checks

Chromium and WebKit 27.2 followed all 11 links with Enter. Each engine checked the package ID, active view and exact references or empty result on arrival and reload, then used Back. The seed read back its writes through the API. The separate browser report and quotation views confirmed the revision and archive after reload. No product writes originate on this page.

At 1440, 768, 390 and 320 px both inspectors exposed a table with four column headers, a row header and three cells per checked record. No document or table content overflowed horizontally. WebKit omitted desktop captions and ignored the duplicate narrow captions. Forward and reverse focus stayed visible at 320 px using Tab in Chromium and Option+Tab in WebKit. Against the opaque card, link, muted text and ring contrast ratios from the CSS colors were 8.09, 6.75 and 14.47 in light mode and 5.45, 7.63 and 9.44 in dark mode. These checks exclude translucent states, native VoiceOver and physical devices.

The replay delayed the statistics WebSocket response, then substituted an empty array. Only that empty response showed four zeros. A separate invalid query argument produced the failure alert with no totals. An early probe delivered messages out of order. The final probe queues later messages until release. Neither simulation changed the database.

Repository checks passed. Lint reported 51 warnings outside the changed files. Typecheck passed, all 837 tests and 127 complete-submission checks passed, and the one-page PDF raster matched the browser baseline. The PDF check did not exercise Convex PDF generation. Permissions were unchanged. Only the disposable account was exercised.

## Replay

1. Save this directory outside the checkout. At the base SHA install with Node 24 and `pnpm install --frozen-lockfile`. Follow the [disposable guide](../../../../scripts/revision-ui/README.md) through seed and migrate using a fresh external run directory. This run used web port 3905 and backend ports 14982 and 14983. Keep the exported variables in both shells.
2. Copy [seed.mjs](seed.mjs) and [stats.mjs](stats.mjs) into that run directory. From there run `npm install --prefix . --no-audit --no-fund playwright@1.65.1`, install matching Chromium and WebKit with `npx playwright install chromium webkit`, then run `node seed.mjs` once. WebKit inspection uses this version's private session. The reference assertions assume a fresh sequence.
3. From the snapshot source directory start `node node_modules/next/dist/bin/next dev --turbopack --hostname 127.0.0.1 --port 3905`. In the run directory execute `node stats.mjs before`. Stop the owned web process.
4. From the repository copy only the tested page into the same snapshot using the commands below. No Convex source changed. Restart Next as above and run `node stats.mjs after` and `node stats.mjs check` in the run directory while the disposable session is valid.
5. Stop Next and run `node scripts/revision-ui/control-fixture.mjs stop` from the repository. This run removed the snapshot and private state and confirmed all three listeners closed. To roll back, revert the product commit. No migration is required.

```sh
page='src/app/(protected)/packages/stats/page.tsx'
git show "366c169e0426bded03cc8835ecb3846e420b78cb:$page" > "$REVISION_UI_RUN_DIR/source/$page"
```
