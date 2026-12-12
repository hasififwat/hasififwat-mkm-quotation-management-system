# B5 live pricing

Staff can see the draft total before saving. On edit, **Saved total** stays at the amount recorded on the source quotation. The desktop summary shows the passenger count and separate totals for rooms, add-ons and discounts. On smaller screens **Breakdown** reveals the same figures above the total.

[PR #150](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/150) merged B4 at `492e0dad8dd525e454e166f4a77d9edb1af819b0`. The tested implementation is `7ed9bada7c8dcc8fae078b5f2b0ee357c6822e3a`.

The [builder](../../../../src/features/quotation/QuotationBuilder.tsx) reads the quoted lines from the form. [Draft pricing](../../../../src/domain/quotation-pricing.ts) shares the signed cents calculation with [revision saves](../../../../convex/quotationRevisionSaves.ts). The saved document supplies the comparison amount. This keeps an incomplete draft from looking like a free quotation. The legacy write path, permissions, and PDF renderer are unchanged.

On B4, clearing a saved rate and confirming the same package displayed NaN and removed the input. The builder now keeps the price field for saved items that survive review. The catalog rate stays separate. Removing and selecting the room again still takes the current catalog rate. New catalog items keep their existing controls.

## Matched captures

The draft uses Safa Family, three Quad passengers at RM 1,200.00, two Double passengers at RM 888.29, three transfers at RM 12.35, and two discounts at RM 5.19. Chromium 159.0.8154.6 used en-US, Asia/Kuala_Lumpur and 1× scale. The replay centers the transfer description after fonts load, clears focus, hides the development overlay, and masks the account email.

| View | Light | Dark |
| --- | --- | --- |
| 1440x950 | [Before](before/mixed-light-1440x950.png) · [After](after/mixed-light-1440x950.png) | [Before](before/mixed-dark-1440x950.png) · [After](after/mixed-dark-1440x950.png) |
| 768x1024 | [Before](before/mixed-light-768x1024.png) · [After](after/mixed-light-768x1024.png) | [Before](before/mixed-dark-768x1024.png) · [After](after/mixed-dark-768x1024.png) |
| 390x844 | [Before](before/mixed-light-390x844.png) · [After](after/mixed-light-390x844.png) | [Before](before/mixed-dark-390x844.png) · [After](after/mixed-dark-390x844.png) |

## What the checks established

The [browser replay](check.mjs) used Chromium and WebKit 27.2 at 320×640. Enter opened the breakdown and Space closed it. Reverse Tab initially put Save and Cancel behind the expanded summary. After the scroll margin fix, the replay checked the element at the center of each focused control. Axe reported no WCAG 2 A, AA or 2.1 AA violations in the tested forms and dialogs. Chromium also checked the six after captures. Native screen readers and the full role matrix remain untested.

A package without rooms prompted a selection. Cleared, negative and overprecise amounts or invalid quantities hid the draft total. The archived selection kept its values during loading, failure, retry, Escape and cancellation. The replay delayed the local subscription and injected an invalid argument to provoke the catalog error. The first replay expectation omitted RM 200.00 of retained net adjustments. The corrected check includes them.

The [database comparison](compare.mjs) found identical quotations, items, families, receipts and artifacts before and after navigation and cancellation. Chromium then saved three times. A second tab showed the expected notes, package and total before and after reload.

- A note-only revision retained the archived package, rooms, adjustments, flight, hotels, legacy date and RM 5,000.00. Its reconstructed PDF kept the date warning. The legacy fixture had no original issued PDF.
- The mixed rooms cost RM 5,376.58. The transfer added RM 37.05 and the discount deducted RM 10.38. The draft, saved review, database and extracted PDF text agreed on RM 5,403.25.
- After same-package review the cleared rate stayed blank. Next focused the field. Entering RM 1,150.25 and increasing Quad to four changed the draft to RM 6,404.25. The saved source still showed RM 5,403.25 in the editor. The new review, database and PDF matched the revised draft.

All three artifacts were ready. The first issued PDF and the reconstructed PDF matched their earlier downloads byte for byte. The original quotation and items were unchanged.

Typecheck, 862 tests, 127 complete-submission checks and 197 focused checks passed. Lint reported 47 warnings and no errors. The standalone PDF raster matched one page with two embedded images. The browser replay separately exercised local Convex generation. Both versions logged an uncontrolled-to-controlled input warning on create.

## Replay

1. Use Node 24 and the tested implementation with this evidence directory available. Run `pnpm install --frozen-lockfile`. Follow the [runtime guide](../../../../scripts/revision-ui/README.md) through auth configuration with a fresh external directory, backend port 15074 and web port 3945. Keep the exports.
2. Set `a=docs/evidence/issue-126/B5` and `r=$REVISION_UI_RUN_DIR`. Run `node "$a/fixture.mjs" prepare`, the guide's install and seed commands, then `node "$a/fixture.mjs" seed` and the guide's migrate command. Only the snapshot gets the [fixture mutation](fixture.mjs) that archives the original package and sets the legacy date. The fixture also creates two mixed packages and one empty package.
3. Run `node scripts/revision-ui/control-fixture.mjs dump "$r/start.json"`. Copy check.mjs and compare.mjs from this directory into the run directory. Run `npm install --prefix "$r" --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1`. Use Chromium shell 1255, WebKit 2388 and Poppler's pdftotext.
4. Set `file=src/features/quotation/QuotationBuilder.tsx`. Run `git show "492e0dad:$file" > "$r/source/$file"`. The baseline uses the B4 builder with the same disposable backend. Start Next in the snapshot per the guide with `--hostname 127.0.0.1`. Run `node check.mjs before` in the run directory. Stop Next. From the checkout run `cp "$file" "$r/source/$file"`, repeat install and restart Next.
5. In the run directory run `node check.mjs after` and `node check.mjs check`. Dump as nav.json from the checkout. Run `node check.mjs write` once, dump as end.json and run `node compare.mjs`. Keep dumps private.
6. From the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission`, `pnpm test:quotation-pdf "$r/pdf"` and `node --test scripts/{quotation-rooms,quotation-selection,quotation-amounts,quotation-revision-saves,quotation-revision-ui,quotation-legacy-update,quotation-stale-snapshots,refresh-snapshot,snapshot-refresh-review,snapshot-refresh-route}.test.mjs`.
7. Stop the owned Next process and run the guide's stop command. The reproduction, initial implementation and final runs all used separate disposable directories. Cleanup removed private fixture state. Ports 3945, 15074 and 15075 closed.
