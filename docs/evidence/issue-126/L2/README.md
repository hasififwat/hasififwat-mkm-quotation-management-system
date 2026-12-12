# L2 quotation listing

Staff can compare two saved quotations with the same total without scrolling sideways. [The first quote](after/expanded-light-1440x950.png) has six Triple passengers at RM 7,890 and a RM 600 transfer. [The second quote](allocation.png) has four Quad passengers at RM 7,600, two Double passengers at RM 8,300, a RM 1,000 transfer and a RM 60 discount. Both saved totals are RM 47,940. The disposable package lists all three room types at RM 1,200.

[Issue #126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) L2 starts at R1 #133 on `migration/nextjs-upgrade`, `4a4f7d32c7811f248e87b221b4aeaffa9727d0e4`. The tested app is `c5272c41dd709ecf1f3790da3c9d9be60e7d0a87`. I compared the five files in the snapshot with the checkout byte for byte. The evidence commit adds only this directory.

## Matched views

Chromium 159.0.8154.6 at 1×. Each pair starts at the top with keyboard focus on the first disclosure. The account email is masked. The next row stays closed in these captures.

| View | Collapsed | Expanded |
| --- | --- | --- |
| 1440x950 light | [Before](before/collapsed-light-1440x950.png) · [After](after/collapsed-light-1440x950.png) | [Before](before/expanded-light-1440x950.png) · [After](after/expanded-light-1440x950.png) |
| 1440x950 dark | [Before](before/collapsed-dark-1440x950.png) · [After](after/collapsed-dark-1440x950.png) | [Before](before/expanded-dark-1440x950.png) · [After](after/expanded-dark-1440x950.png) |
| 768x1024 light | [Before](before/collapsed-light-768x1024.png) · [After](after/collapsed-light-768x1024.png) | [Before](before/expanded-light-768x1024.png) · [After](after/expanded-light-768x1024.png) |
| 768x1024 dark | [Before](before/collapsed-dark-768x1024.png) · [After](after/collapsed-dark-768x1024.png) | [Before](before/expanded-dark-768x1024.png) · [After](after/expanded-dark-768x1024.png) |
| 390x844 light | [Before](before/collapsed-light-390x844.png) · [After](after/collapsed-light-390x844.png) | [Before](before/expanded-light-390x844.png) · [After](after/expanded-light-390x844.png) |
| 390x844 dark | [Before](before/collapsed-dark-390x844.png) · [After](after/collapsed-dark-390x844.png) | [Before](before/expanded-dark-390x844.png) · [After](after/expanded-dark-390x844.png) |

## Decisions and checks

The [page](../../../../src/app/(protected)/quotations/page.tsx) keeps the existing search, URL sort, package filter and browser Back behavior. The History link opens the existing read-only view. The [table](../../../../src/features/quotation/components/QuotationTable/data-table.tsx) uses one set of cells. Below 56 rem of available space it stacks labelled fields. The action menu, status and amount fit on the phone. The cost is fewer rows per screen. The [listing](../../../../src/features/quotation/QuotationListing.tsx) and [columns](../../../../src/features/quotation/components/QuotationTable/columns.tsx) use the query's row type so snapshot provenance reaches the cells.

[Details](../../../../src/features/quotation/components/QuotationTable/QuotationExpandedRow.tsx) show saved flight fields only. A catalog-only package displays as unrecorded. Each line uses the saved original price or unit price and quantity. The total comes directly from the record. An item read failure leaves the total and itinerary available. A stale warning now appears inline because the tooltip did not appear during the Tab check. The expanded dark reference changed from primary to accent foreground. The opaque token pair against the accent fill went from 4.16:1 to 7.85:1. This calculation excludes translucent states.

- [Browser checks](check.mjs) opened two rows together and verified both allocations, long notes, a long client name, controlled panel IDs, Enter, Space, reverse focus traversal and resize. With the disclosure deliberately behind the sticky header, reverse navigation brought its outline back into view. No document or table descendant overflow appeared at 320, 390, 768, 960, 1152 or 1440 px. Chromium used Tab and WebKit 27.2 build 2388 used Option+Tab.
- Both inspector trees exposed seven column headers and a row header in the second cell. Chromium exposed the field values. WebKit returned empty cell labels and exposed header text through child nodes. It ignored the four duplicate captions. These checks cannot establish spoken header associations. Native Safari, VoiceOver, physical devices and a full permission matrix remain untested.
- [Flow checks](flow.mjs) verified Fields, including Hide All and Show All, and spans of six, two and seven columns. Next returned seven distinct records after the first ten. Previous restored the original ten. A package filter and ascending creation sort returned five on page two. Client search cleared the cursor. Reference and package searches, review, profile and eligible edit opened. Active options had no archive action.
- The replay held socket responses to observe loading, searched for an absent name and supplied an invalid cursor to exercise a real list error. It injected invalid item arguments and separately changed a browser response to simulate an empty item list, missing snapshot, unavailable total, closed option and stale warning. Those cases made no database changes. There is no form validation on this listing.
- Cancel preserved the standalone family. Confirm moved it to Archived in another tab and it survived reload. Archived and History offered family history without edit or archive. No builder save ran.
- Typecheck passed. Lint reported 56 warnings and zero errors. All 837 tests and 127 complete-submission checks passed. The PDF check matched the browser baseline raster with one page and two embedded images. The script reports Convex runtime verification as false.

## Replay

1. Keep the L2 scripts outside the checkout. At the base SHA use Node 24 and `pnpm install --frozen-lockfile`. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed with a fresh external directory. This run used web port 3902 and backend ports 14902 and 14903.
2. Run [L1 seed](../L1/seed.mjs) with `legacy`, run the guide's migrate command, then run L1 seed with `options`. Run `node /path/to/L2/seed.mjs` once. The [extra seed](seed.mjs) uses public handlers. It adds the two comparison options to the 15 existing quotations.
3. Start Next in the snapshot with the guide's command and `--hostname 127.0.0.1`. Copy [capture.mjs](capture.mjs), [check.mjs](check.mjs) and [flow.mjs](flow.mjs) to the run directory. There run `npm install --prefix . --no-audit --no-fund playwright@1.65.1` and use the matching Chromium and WebKit builds. Run `node capture.mjs before`. The WebKit inspector uses a private Playwright interface tied to this version.
4. Stop Next. Copy the five application files above from the tested commit to their original paths in the snapshot. Run the guide's install command again and restart Next. The manifest retains the base SHA. No fixture-only source edits beyond the guide's controls were needed.
5. In the run directory run `node capture.mjs after`, `node check.mjs --capture` and finally `node flow.mjs --archive`. Omit the archive flag for read-only checks before the final run. The archive changes page counts. Use a fresh fixture to replay from the beginning.
6. Stop the owned web process and run the guide's stop command. Cleanup confirmed removal of private state. All three ports closed.
7. In the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission` and `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"`.
