# B4 room allocation

Staff can change the passenger count without replacing the quoted rate. For example, four passengers at RM 1,150.25 cost RM 4,601.00 even when the catalog lists RM 1,200.00. Removing and selecting the room again takes the catalog rate.

[PR #149](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/149) merged into the target at `ecbb2fb02946f05fdd11256e401233c11eb2a6f4`. The tested implementation is `b5f6a2a77c64168e04739390233e9c64fe5bd1a6`.

The [builder](../../../../src/features/quotation/QuotationBuilder.tsx) shares a passenger field and line total across catalog and saved rows. The prototype lets minus remove the last passenger. Here minus stops at one because removing a saved room can lose a negotiated rate. Staff can still type a count. The [form](../../../../src/features/quotation/schema.ts) checks the existing whole passenger and currency rules before advancing. The saved editor keeps the original item order and editable rates. B5 owns the live quotation summary.

## Same draft in both themes

Chromium 159.0.8154.6 shows Safa Family with three Quad passengers and two Double passengers. Each pair uses the same local fixture, en-US, Asia/Kuala_Lumpur and 1× scale. The replay centers the room fieldset after fonts load, clears focus, masks the account email and hides the development overlay. The tablet rail leaves enough space for the controls beside each room. The phone stacks them under the rate.

| View | Light | Dark |
| --- | --- | --- |
| 1440x950 | [Before](before/mixed-light-1440x950.png) · [After](after/mixed-light-1440x950.png) | [Before](before/mixed-dark-1440x950.png) · [After](after/mixed-dark-1440x950.png) |
| 768x1024 | [Before](before/mixed-light-768x1024.png) · [After](after/mixed-light-768x1024.png) | [Before](before/mixed-dark-768x1024.png) · [After](after/mixed-dark-768x1024.png) |
| 390x844 | [Before](before/mixed-light-390x844.png) · [After](after/mixed-light-390x844.png) | [Before](before/mixed-dark-390x844.png) · [After](after/mixed-dark-390x844.png) |

## Checks

At 320×640, Chromium and WebKit 27.2 passed Enter, Space, touch taps, minimum count, focus, room removal, same package ID, cancellation and confirmed replacement. Empty, negative, zero and fractional passenger counts blocked Next, focused the field and hid the charge. Axe found no WCAG 2 A, AA or 2.1 AA violations in the tested forms and dialogs. Native screen readers and the full role matrix remain untested.

A package with no enabled rooms showed an empty state. A delayed response and a deliberately invalid argument to the local catalog subscription exercised loading, failure and retry. Escape and Cancel preserved the entered rate, count, notes and other values on the archived package. The [rendering tests](../../../../scripts/quotation-rooms.test.mjs) also cover missing and disabled rooms independently of the archive.

Lint passed with 47 warnings on unchanged lines. Typecheck, 859 tests, 127 complete-submission checks and 194 focused checks passed. The standalone PDF comparison matched the one-page raster with two embedded images. Both base and implementation logged an uncontrolled-to-controlled input warning on create.

The [database comparison](compare.mjs) found no changes to quotations, items, families, receipts or artifacts after navigation and cancellation. Chromium verified three saves in another tab and after reload.

- A note-only revision retained the archived package, saved flight, raw departure date, hotels, items and RM 5,000.00. The reconstructed PDF still warned about the legacy date. This fixture had no original issued PDF.
- Three Quad at RM 1,200.00 and two Double at RM 888.29 gave RM 5,376.58. After catalog review, four Quad at the entered RM 1,150.25 and the same Double gave RM 6,377.58. Both totals matched the database and extracted PDF text.
- All three artifacts were ready. The first issued PDF and reconstructed file still matched their earlier downloads byte for byte. The original database row and items were unchanged.

The first save replay selected a hidden mobile total on desktop. The final replay filters for visible amounts and passed on a fresh backend. Both disposable backends and web processes were stopped. Ports 3944, 15072 and 15073 closed.

## Replay

1. Use Node 24 and the tested commit. Keep this evidence directory at its current path so [fixture.mjs](fixture.mjs) can import the checkout helpers. Run `pnpm install --frozen-lockfile`.
2. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through auth configuration. Use an unused external directory under /private/tmp, web port 3944 and backend port 15072. Keep the exports. Run `node docs/evidence/issue-126/B4/fixture.mjs prepare` before the guide's install command. Seed per the guide, run the same fixture script with `seed`, then migrate. Only the snapshot gets an internal mutation that archives the original package and sets its legacy departure date. The script adds two packages with Quad and Double plus one with no departures or enabled rooms.
3. Dump to `$REVISION_UI_RUN_DIR/start.json`. Copy [check.mjs](check.mjs) and [compare.mjs](compare.mjs) into the run directory. There run `npm install --prefix . --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1`. Use Chromium shell 1255, WebKit 2388 and Poppler's pdftotext.
4. From the checkout run `for file in src/features/quotation/{QuotationBuilder.tsx,schema.ts}; do git show "ecbb2fb0:$file" > "$REVISION_UI_RUN_DIR/source/$file"; done`. Start Next in the snapshot per the guide with `--hostname 127.0.0.1`. Run `node check.mjs before` in the run directory. Stop Next, copy both tested files back into the snapshot, repeat install and restart Next. The manifest records the implementation SHA throughout.
5. In the run directory run `node check.mjs after` and `node check.mjs check`. Dump as nav.json. Run `node check.mjs write` once, dump as end.json and run `node compare.mjs`. Keep dumps private.
6. From the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission`, `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"` and `node --test scripts/{quotation-rooms,quotation-selection,quotation-amounts,quotation-revision-saves,quotation-revision-ui,quotation-legacy-update,quotation-stale-snapshots,refresh-snapshot,snapshot-refresh-review,snapshot-refresh-route}.test.mjs`.
7. Stop the owned Next process. Run the guide's stop command and confirm all three ports closed.
