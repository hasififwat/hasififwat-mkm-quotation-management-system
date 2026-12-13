# #126 release review

**The production retest confirmed all four fixes in [#156](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/156).** The original hold is cleared for this scope. Native VoiceOver and the WebKit schedule dialog focus guards remain open. No release or rollback ran.

## Production retest

Tested QA merge `6a566724016dbc0993e56162c1dfa29c73ae0a3d` with `pnpm build` and Next 16.3.4 in production mode. Every file outside this evidence directory matched `migration/nextjs-upgrade` at `d342ade7a2db3f2f11e33207c23a8b38c0a2d343`. This retest used a fresh local L5 fixture. The full save, permission and operations results below belong to the earlier build.

Chromium 159.0.8154.6 and WebKit 27.2 each returned `[]` in the [short replay](replay.md). Both checked login, sign-up, 404, client profile, package sync, quotation creation, edit and saved review. Neither engine found document overflow in light or dark at 320, 390, 768 or 1440 px. Axe 4.14.1 ran WCAG 2.0/2.1 A and AA rules at 320 and 1440 px. All 15 previously flagged combinations per engine cleared.

The [additional checks](../QA-accessibility/check.mjs) passed 54 scans per engine at 390, 768 and 1440 px in both themes. The selected Open badge measured **5.91:1** in light mode and **6.59:1** in dark. The CSV controls kept their visible names before selection, while reading and after selection. The builder exposed “3. Add-ons & Discounts” on desktop and “3. Extras (Add-ons & Discounts)” at smaller widths. Keyboard focus checks passed. Axe still requires manual contrast review for non-text characters and overlapping elements.

Both browsers exposed “Open in New Tab (issued PDF)” and “Open in New Tab (reconstructed PDF)” at all four widths. The latter used [D2’s browser-only provenance override](replay.md#exact-names-after-156). The warning and download labels distinguished the two states. No legacy PDF was regenerated. Inline and download bytes matched the fresh fixture baseline. Quotation, item, family, receipt and artifact dumps were byte-identical before and after. Cleanup removed the private run directory and verified all three ports closed.

The [live issue](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) and first-parent history agree on all 28 prerequisites, including L5, B8, O3, O4 and O5. The [rollback plan](rollback.md) lists each PR and commit in reverse integration order. The [decision log](decisions.tsv) records the build and retest choices.

## Original findings on `c7f0dbcf`

Chromium 159.0.8154.6 and WebKit 27.2 reproduced these axe-core 4.14.1 findings on two independent fixtures. The original route replay exited nonzero. Disabling CSS transitions eliminated transient contrast reports during theme changes. The following remained.

| Surface | What staff encountered before #156 |
| --- | --- |
| Client profile, selected inquiry, light 1440×950 | The 12px Open badge used #007a55 on #d1e6f2. Both engines reported **4.16:1** against 4.5:1. Inspect the [summary](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/blob/c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55/src/features/clients/InquiryComparison.tsx#L514) and [open tone](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/blob/c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55/src/features/clients/ClientExpandedQuotations.tsx#L55). |
| [Sync](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/blob/c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55/src/app/(protected)/packages/sync/page.tsx#L71), both themes and widths | File buttons exposed the CSV title but omitted the visible chooser instruction. |
| [Create and Edit](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/blob/c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55/src/features/quotation/QuotationBuilder.tsx#L1174), both themes and widths | The visible step numbers and labels differed from the spoken names. Desktop step 3 read “Add-ons & Discounts” but its name was “3. Extras (Add-ons & Discounts)”. |
| [Saved review](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/blob/c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55/src/features/quotation/components/SavedQuotationPdf.tsx#L82), both themes at 1440 | “Open in New Tab” became “Open issued PDF in new tab”. The name interrupted the visible phrase, which could affect speech commands. The phone label “Open” passed. |

The last three are `label-content-name-mismatch` reports. Each engine flagged 15 route/theme/width combinations in the focused replay. Automated results do not establish speech or screen reader behavior. WebKit also emitted a fetch error while leaving Packages. A separate navigation replay showed cancelled requests and a failed Next route fetch for quotation creation. Both lists still loaded. One extra sign-in timed out on the local backend. Repeating it succeeded. Neither cause is established.

## Full review on `c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55`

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
