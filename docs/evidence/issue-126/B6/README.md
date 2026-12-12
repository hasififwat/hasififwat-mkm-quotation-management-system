# B6 quotation extras

Tested `7942f1201226719c605495e93920f9a5ea11054e` against [B5 #151](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/151), merged at `bc7e01db0cac4646cff709b350b35ada01571038`.

In Chromium 159.0.8154.6 and WebKit 27.2, clearing either Pax field on B5 displayed zero. The form accepted 1.5 while the summary withheld the total. Removal sent keyboard focus to the document body. The [builder](../../../../src/features/quotation/QuotationBuilder.tsx) now shares the row controls and the [room count rule](../../../../src/features/quotation/schema.ts). A cleared field stays empty. Removing an item focuses its Add button. Testing also caught native validation blocking Save on an earlier step. Save now reveals the invalid extra and focuses it.

## Results

At 320×640 both engines checked empty sections, whitespace descriptions, blank, zero, negative and fractional counts, Enter, Space, focus visibility and cancellation. The [B5 replay](../B5/check.mjs) also covered delayed catalog loading, injected failure, retry and retained fields. Axe found no WCAG 2 A, AA or 2.1 AA violations in the tested forms and dialogs. Native screen readers and the full role matrix remain untested. The create flow logged the existing uncontrolled input warning on both builds.

The [B6 replay](extras.mjs) found identical database dumps before and after cancellation. Chromium edited a disposable archived-package quotation with four Quad passengers at RM 1,200 each. Each draft matched its saved review in another tab, after reload, in storage and in the generated PDF.

| Revision | Adjustments | Total |
| --- | --- | --- |
| Multiple extras | Transfer 3 × 12.35, Meals 2 × 10, Group 2 × −5.19, Child 1 × −3 | RM 4,843.67 |
| Edited extras | Removed Transfer and Group. The surviving controls kept their identity and values. Changed Meals to Lunch 2 × 13.25 and Child to Family 3 × −1.25 | RM 4,822.75 |
| Skipped extras | Saved a note from Client Details. Lunch and Family stayed intact | RM 4,822.75 |

Discounts had negative unit prices in storage and negative subtotals in review and PDF. All three artifacts were ready. Earlier downloads remained byte-identical. The original rows, package, flight and hotel snapshots stayed intact. The legacy source had no issued PDF.

All six before and six after PNGs matched the [B5 after captures](../B5/after) byte for byte, so both sides reuse those files. The [same mixed draft](../B5/README.md#matched-captures) used light and dark themes at 1440×950, 768×1024 and 390×844. Chromium ran at 1× with the account masked.

Typecheck, 864 tests, 127 complete-submission checks and 199 focused checks passed. Lint reported 47 warnings and no errors. The separate one-page PDF raster matched with two embedded images.

## Replay

Use Node 24 with this evidence available. Follow the [disposable guide](../../../../scripts/revision-ui/README.md) through auth configuration on the B5 commit with ports 15076, 15077 and 3946. Keep the exports. Set up the B5 fixture and browser tools from the repository root.

```sh
r=$REVISION_UI_RUN_DIR
a=docs/evidence/issue-126/B5
c=scripts/revision-ui/control-fixture.mjs
mkdir -p "$r/source/$a"
sed "s/15074/15076/g;s|../../../../scripts/helpers|$PWD/scripts/helpers|" "$a/fixture.mjs" > "$r/source/$a/fixture.mjs"
sed 's/15074/15076/g;s/3945/3946/g' "$a/check.mjs" > "$r/check.mjs"
node "$r/source/$a/fixture.mjs" prepare
node "$c" install
node scripts/revision-ui/seed-local-fixture.mjs
node "$r/source/$a/fixture.mjs" seed
node "$c" migrate
node "$c" dump "$r/start.json"
npm install --prefix "$r" --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1
```

Use Chromium shell 1255, WebKit 2388 and Poppler's pdftotext. Start Next per the guide with `--hostname 127.0.0.1`. Run `node check.mjs before` in the run directory. Stop Next. From the B6 checkout copy the two changed application files into the snapshot. The manifest continues to identify B5. Only the disposable backend gets the B5 fixture mutation and internal controls.

```sh
cp src/features/quotation/{QuotationBuilder.tsx,schema.ts} "$r/source/src/features/quotation/"
cp docs/evidence/issue-126/B6/extras.mjs "$r/"
node "$c" install
```

Restart Next. Run these commands from the B6 checkout once per fresh fixture.

```sh
(cd "$r" && node check.mjs after && node check.mjs check && node extras.mjs check)
for file in "$r"/{before,after}/*.png; do cmp "$file" "$a/after/$(basename "$file")" || exit 1; done
node "$c" dump "$r/nav.json"
(cd "$r" && node extras.mjs write)
node "$c" dump "$r/end.json"
(cd "$r" && node extras.mjs compare)
```

Run the [B5 repository checks](../B5/README.md#replay) in step 6. Stop the owned Next process and run `node "$c" stop`. Cleanup removed private state and all three ports closed.
