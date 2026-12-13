# #126 release review

**Hold accessibility sign-off.** Staff can save and recover revisions on `migration/nextjs-upgrade` at `c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55`. A low-contrast inquiry badge and three groups of accessible names still need attention. Retest the merged correction with the [short replay](replay.md). No release or rollback ran.

The [live issue](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) and first-parent history agree on all 28 prerequisites, including L5, B8, O3, O4 and O5. The [rollback plan](rollback.md) lists each PR and commit in reverse integration order. The [decision log](decisions.tsv) records the build and retest choices.

## What blocks sign-off

Chromium 159.0.8154.6 and WebKit 27.2 reproduced these axe-core 4.14.1 findings on two independent fixtures. The route replay exits nonzero. Disabling CSS transitions eliminated transient contrast reports during theme changes. The following remained.

| Surface | What staff encounter |
| --- | --- |
| Client profile, selected inquiry, light 1440×950 | The 12px Open badge uses #007a55 on #d1e6f2. Both engines reported **4.16:1** against 4.5:1. Inspect the [summary](../../../../src/features/clients/InquiryComparison.tsx#L514) and [open tone](../../../../src/features/clients/ClientExpandedQuotations.tsx#L55). |
| [Sync](../../../../src/app/(protected)/packages/sync/page.tsx#L71), both themes and widths | File buttons expose the CSV title but omit the visible chooser instruction. Check whether the instruction belongs in a separate description. |
| [Create and Edit](../../../../src/features/quotation/QuotationBuilder.tsx#L1174), both themes and widths | The visible step numbers and labels differ from the spoken names. Desktop step 3 reads “Add-ons & Discounts” but its name is “3. Extras (Add-ons & Discounts)”. Check all four steps and phone abbreviations. |
| [Saved review](../../../../src/features/quotation/components/SavedQuotationPdf.tsx#L82), both themes at 1440 | “Open in New Tab” becomes “Open issued PDF in new tab”. The visible phrase is interrupted, which can affect speech commands. The phone label “Open” passed. |

The last three are `label-content-name-mismatch` reports. Each engine flagged 15 route/theme/width combinations in the focused replay. Automated results do not establish speech or screen reader behavior. WebKit also emitted a fetch error while leaving Packages. A separate navigation replay showed cancelled requests and a failed Next route fetch for quotation creation. Both lists still loaded. One extra sign-in timed out on the local backend. Repeating it succeeded. Neither cause is established.

## What passed

Node 24.19.0 and pnpm 11.20.0 passed lint (47 warnings, no errors), typecheck, 864 tests, the overlapping 127 complete-submission tests, production build and the one-page PDF raster comparison with two images. The bounded integrity self-test detected all injected auth and association defects. The build used the clean application and loopback settings. The snapshot alone lacks workspace build policy and its B5 fixture fails TypeScript. Neither was part of the production bundle.

**Coverage.** [Routes](routes.mjs) lists the 18 protected pages, including dynamic profile, editor, review and history paths. Both engines visited those as staff plus login, registration and a missing page. Light and dark layouts had no document overflow at 1440×950, 768×1024, 390×844 or 320×640. Full-document axe checks used the two endpoint widths and WCAG 2/2.1 A and AA tags. Enter expanded a client and Enter then Space kept two quotations open. The package editor exposed one H1. Some lists use H2 without an H1.

**Permissions.** Both engines saw anonymous redirects on all 18 pages and 401 on all six write routes and the PDF endpoint. Staff and a separate allowlisted admin downloaded a PDF. Admin HTTP reads returned 200 on all 18 pages. Each admin registration produced a working login. Chromium also verified invalid login, anonymous and staff registration denial, keyboard form focus, theme persistence, 404 recovery and both logout paths. Visiting `/logout` kept the session. Sidebar Sign Out cleared it. Admin checks covered provisioning and reads, not every business write.

**Saves.** Before migration, cancel preserved the draft. Confirming the changed departure retained RM 5,000. After migration, a note-only revision kept the seeded legacy date and reconstruction warning. Review returned to each section, exposed earlier invalid fields and preserved adjustments. Navigation, catalog failure, Escape, cancellation and restored sessions left the baseline rows identical. WebKit interrupted the next test navigation after Cancel twice. Its remaining checks passed in a new context.

Chromium doubled each Review submission in the same task. Three requests produced three receipts. A second tab and reload confirmed RM 5,000, RM 5,403.25 and RM 6,404.25. Saved items matched Quad and Double quantities, RM 888.29 Double rate, transfers and discounts. A changed flight returned 409 before the reviewed January 3 selection saved at RM 4,503.25.

Both engines lost a successful response after commit. A [second signed-in account](actor.patch) replayed the original body and got 409. An unauthenticated retry got 401. Signing in and explicitly retrying returned the original ID. A stale editor kept its note, two passengers and RM 1,350 rate after 409. Repeated downloads matched earlier issued bytes. The final two families held seven quotations, 26 items, six receipts and six ready artifacts. The matrix left all five collections identical. The original legacy record had no issued file to compare.

**Operations.** Both engines previewed and cancelled sync without changes. Chromium rejected a stale token and blocked Apply on a failed read. A confirmed replacement changed RM 1,200 to RM 2,500 and added January 3. A second tab and reload confirmed persistence. The linked January 1 departure, manually edited package and quotation dump remained intact. Both engines followed 11 package statistics links each, including zero usage, superseded revisions and archive.

**Listings.** Both engines recovered from invalid and literal `null` cursors. Direct links passed reload, Previous, Back and First page. Combined package and status filters, pending search, prefilled creation and the duplicate shortcut passed. Chromium checked Fields, injected item failure, missing snapshots and confirmed family archive after cancellation. Both browsers retained read-only actions in Archive and History after reload.

**Imports.** Both browsers preserved manual and synced flights through invalid preview files. Chromium saved two seasons to 2026/2027, retained source-year records and existing room rates, then reopened both targets in another tab and reloaded. An intervening package creation returned 409 with no flights written. An injected lookup failure blocked selection. A stale editor kept its draft. Both supported years saved, and a double-click imported just the selected RAMADAN group once.

**Dialogs.** Both engines passed keyboard selection, Escape and focus return at 320px. WebKit again reported two unnamed Base UI focus guards per open schedule dialog (`aria-command-name`). This matched [O1](../O1/README.md). Check their native exposure before dismissing them.

**Duplicates.** Both engines passed light and dark layout, axe, focus and cancellation checks. Chromium verified a failed read and disabled a stale peer after confirmation. Only the newer record’s archive flag and timestamp changed. Both records reopened after reload. Migration preserved family visibility.

All six local backends stopped. Cleanup removed their private state and all three listeners closed.

## Residual risk and prior evidence

- Keep the original tab open during recovery. No durable draft survives reload. The legacy date and expired JWT were injected. We did not wait for a natural expiry, issue a production PDF or rehearse disaster recovery.
- Sync commits several mutations. A later failure can leave earlier writes in place. The [integration suite](../../../../scripts/sync-integration.test.mjs) covered failed replacements and skipped removals. The browser replay did not force a mid-Apply crash. Legacy callers omitting the expected package ID and duplicate entries in a direct payload remain outside the form test.
- Code inspection suggests whitespace-only season choices, invalid creation dates and a minus sign before unavailable discounts remain possible on malformed data. Extreme zero-rate room totals and nonfinite extras were not injected. Large inventories, high reference counts and performance remain unmeasured.
- Prior [room](../B4/README.md), [pricing](../B5/README.md) and [review](../B7/README.md) evidence covers explicit reselection, development input warnings and section validation. No new conclusion on no-flight focus, focus behind an open breakdown, skipped-row disclosure state across uploads or superseded-only archive links. Native VoiceOver, physical keyboards and devices, sticky headers and decorative drawer contrast need manual review.
- Reuse [Clients](../L1/README.md), [Quotations](../L2/README.md) and [recovery](../B8/README.md) captures. All 36 existing before/after pairs matched dimensions. These are earlier fixtures. This QA change has no visual delta. The handover prototypes informed the comparison only.
