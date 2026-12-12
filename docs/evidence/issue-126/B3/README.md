# B3 package and flight selection

On [B2](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/147) at `9726b3b8f9e31e0b4076c5f9e7b5bcc83781102f`, choosing Safa twice hid its name while three passengers remained. Choosing Marwa then cleared those passengers without warning. Both B2 and [D4](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/139) were merged into the target branch.

Tested implementation `7c8db1c21ea6da91df6bf52da9e82fe6438318ac`. The [dropdown](../../../../src/components/SearchableDropdown.tsx) now displays the value its caller accepts. This removed an effect and its [lint suppression](../../../../eslint-suppressions.json). The [builder](../../../../src/features/quotation/QuotationBuilder.tsx) keeps a proposed switch or catalog review separate from the form. Cancel and Escape discard the proposal. The handover prototypes also defer a switch. B3 keeps the existing pricing rules and three steps.

A desktop rehearsal exposed a second problem. Both packages offered Quad. After a switch Chromium gave the reused card a zero-sized box. Including the package ID in its key let staff choose the new Quad and save. B4 still owns room controls.

## Matched selection

The same synthetic create draft shows Safa Family, a return flight and three Quad passengers. Chromium 159.0.8154.6 used 1× scale, en-US and Asia/Kuala_Lumpur. Both sides center the flight label after fonts load, blur focus, mask the account email and hide the development overlay.

| View | Light | Dark |
| --- | --- | --- |
| 1440×950 | [Before](before/selected-light-1440x950.png) · [After](after/selected-light-1440x950.png) | [Before](before/selected-dark-1440x950.png) · [After](after/selected-dark-1440x950.png) |
| 768×1024 | [Before](before/selected-light-768x1024.png) · [After](after/selected-light-768x1024.png) | [Before](before/selected-dark-768x1024.png) · [After](after/selected-dark-768x1024.png) |
| 390×844 | [Before](before/selected-light-390x844.png) · [After](after/selected-light-390x844.png) | [Before](before/selected-dark-390x844.png) · [After](after/selected-dark-390x844.png) |

## Results

Chromium and WebKit 27.2 passed the 320×640 keyboard checks. Next and the Extras shortcut exposed invalid fields. The package and flight controls had accessible names and linked errors. Repeating the same ID, using a compatible reviewed selection, cancelling and pressing Escape kept the form values. A confirmed switch cleared the flight and rooms. Empty search and a package without flights showed separate messages. Axe reported no WCAG 2 A, AA or 2.1 AA violations on the tested form, empty popup and dialogs. The B2 client checks also passed.

The replay delayed local Convex responses and supplied an invalid search argument to the catalog subscription. Both engines showed loading and failure. A retry opened review with the archived package absent and the saved selection intact. Cancel returned focus to the review button and retained the edited price, passenger count, note and extras. Confirmation returned focus to the picker. No quotation, item, family, receipt or artifact changed during navigation.

Chromium verified three saves in another tab and after reload. The [#118](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/118) fix already shipped in [#119](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/119). The note-only revision retained the archived package, saved flight, raw `01/01/2027` departure, hotels and RM 5,000 total. Text extracted from its reconstructed PDF included “Saved travel dates need verification”. The original row and items matched the starting dump. The legacy fixture had no original issued file.

The new quotation and replacement each totaled RM 3,600. Fresh reads confirmed Marwa on 2 January and Safa on 1 January 2027 with distinct IDs. Review of the same package kept an edited RM 1,150 rate and three passengers before the explicit switch. All three PDF artifacts were ready. The first issued PDF and reconstructed PDF still matched their earlier downloads byte for byte.

Lint passed with 50 warnings outside the change. Typecheck, 850 tests, 127 complete-submission checks and 134 focused checks passed. The standalone PDF comparison matched the one-page raster and two embedded images. Both disposable runs were cleaned up and all three listeners closed.

Native screen readers, the import modal and the full permission matrix were outside this run. The shared picker now relies on callers to supply the selected value. All three current callers do. Next logged an uncontrolled-to-controlled input warning on both base and tested create runs. No server, permission, pricing or PDF code changed. B4 follows B3 after merge.

## Replay on a disposable backend

1. Save this directory and the [B2 check](../B2/check.mjs) outside the checkout. Use Node 24 and the tested commit. Run `pnpm install --frozen-lockfile`. Restore the B3 scripts to this directory so [fixture.mjs](fixture.mjs) can import the checkout helpers.
2. Follow the [runtime guide](../../../../scripts/revision-ui/README.md) through auth configuration. Use a fresh directory under /private/tmp, port 3943 and backend ports 15062 and 15063. Keep the exports. Run `node docs/evidence/issue-126/B3/fixture.mjs prepare` before the guide's install command. Seed per the guide, run the same fixture script with `seed`, then run the guide's migration. The snapshot-only internal mutation changes one legacy departure and archives its package before migration. The fixture adds two packages with Quad and one without departures.
3. Dump to `$REVISION_UI_RUN_DIR/start.json`. Copy [check.mjs](check.mjs), [compare.mjs](compare.mjs) and B2's check as client.mjs into the run directory. There install `npm install --prefix . --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1`. Use Chromium shell 1255, WebKit 2388 and Poppler's pdftotext.
4. From the checkout, for each linked TSX path run `git show "9726b3b8:$file" > "$REVISION_UI_RUN_DIR/source/$file"`. Start Next in the snapshot per the guide with `--hostname 127.0.0.1`. Run `node check.mjs before` in the run directory. Stop Next, restore both tested files, repeat the guide's install and restart Next. The manifest records the implementation SHA throughout.
5. In the run directory run `node check.mjs after`, `node client.mjs` and `node check.mjs check`. Dump as nav.json. Run `node check.mjs write` once, dump as end.json and run `node compare.mjs`. Keep all dumps private.
6. From the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission`, `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"` and `node --test scripts/{quotation-revision-saves,quotation-revision-ui,quotation-legacy-update,quotation-stale-snapshots,refresh-snapshot,snapshot-refresh-review,snapshot-refresh-route}.test.mjs`.
7. Stop Next and use the guide's stop command. Confirm all three ports closed.
