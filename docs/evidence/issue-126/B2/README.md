# B2 client and PIC

On a valid quotation, Enter in Notes or on the client picker advanced to Package Selection. The [base reproduction](repro.mjs) showed both failures in Chromium and WebKit. The fieldset treated every Enter as Next, including events from the popup. The picker also lacked the ID referenced by Client Name.

The [builder](../../../../src/features/quotation/QuotationBuilder.tsx) now prevents implicit submission only on inputs owned by the quotation form. Buttons, popup searches and the inline client form keep their own keyboard behavior. This removes the Enter shortcut on ordinary inputs throughout the shared form. Staff use Next or the step buttons to advance. The mobile Extras button now includes both Extras and Add-ons & Discounts in its accessible name.

Both handover prototypes put the client first. B2 uses that order so staff can check a prefilled client before editing PIC and branch. The [single-select dropdown](../../../../src/components/SearchableDropdown.tsx) accepts the label target, validation attributes and focus ref. Its popup uses the trigger width and a named search. Package and import pickers share that popup. Their selection logic is unchanged. [#96](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/96) concerns the separate multi-select component. No other source file imports it.

A failed destination query removed the form in both browsers during the first rehearsal. B2 follows D1 and reads errors as query results. A failed lookup leaves the draft on screen and offers no destination to confirm. Clear the selection and select the client again to retry. The existing save check still requires the reviewed client, canonical destination, inquiry and cycle to match.

## Matched captures

The base is B1 [#145](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/145) at `3bbc9c660b91bb34f896681b7bd5b6eb3607960f`. It includes D1 [#134](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/134) and W1 [#141](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/141). Both application files matched tested commit `327b74d34d2c9e76106c08209ede45d5e28c0dbf` byte for byte. O1 landed separately after the base. A local merge-tree check against `4fba6263` found no conflict.

[Capture](capture.mjs) used Chromium 159.0.8154.6 at 1× with the same synthetic account, PIC, branch and client, scroll at top, no focus and the account email masked. The selected view shows a new inquiry awaiting confirmation.

| View | Empty | Prefilled |
| --- | --- | --- |
| 1440x950 light | [Before](before/create-light-1440x950.png) · [After](after/create-light-1440x950.png) | [Before](before/selected-light-1440x950.png) · [After](after/selected-light-1440x950.png) |
| 1440x950 dark | [Before](before/create-dark-1440x950.png) · [After](after/create-dark-1440x950.png) | [Before](before/selected-dark-1440x950.png) · [After](after/selected-dark-1440x950.png) |
| 768x1024 light | [Before](before/create-light-768x1024.png) · [After](after/create-light-768x1024.png) | [Before](before/selected-light-768x1024.png) · [After](after/selected-light-768x1024.png) |
| 768x1024 dark | [Before](before/create-dark-768x1024.png) · [After](after/create-dark-768x1024.png) | [Before](before/selected-dark-768x1024.png) · [After](after/selected-dark-768x1024.png) |
| 390x844 light | [Before](before/create-light-390x844.png) · [After](after/create-light-390x844.png) | [Before](before/selected-light-390x844.png) · [After](after/selected-light-390x844.png) |
| 390x844 dark | [Before](before/create-dark-390x844.png) · [After](after/create-dark-390x844.png) | [Before](before/selected-dark-390x844.png) · [After](after/selected-dark-390x844.png) |

## Results

[Client checks](check.mjs) passed at 320×640 in Chromium and WebKit 27.2. Both engines followed Create quote from the directory and Create Quotation from the profile. The directory choice survived reload. Invalid links left the picker empty. Next focused the required client and exposed its error. The checks covered Enter, Space, Escape, focus return, a 500-character empty search, selection, clearing a reviewed destination, an injected HTTP 500 on inline creation and retention of PIC, branch and notes across steps.

[Lookup checks](lookup.mjs) delayed local responses and injected an invalid ID only into the destination subscription. Both engines showed loading, an alert and successful recovery with the note intact. This simulates a query failure, not an outage. The [B1 regression](../B1/check.mjs) also passed at all three capture sizes and 320 px, including sticky-bar focus checks and invalid edit loading and failure. Axe WCAG 2 A, AA and 2.1 AA checks found no violations on the tested client form, popup or dialog. Two unnamed Extras removal controls remain for B6. Native screen readers, physical keyboards on phones, the package import modal and the full role matrix were outside this run.

Navigation and injected failures left all five quotation dump collections unchanged. The [write check](write.mjs) created an inline client, confirmed the directory link in another tab after reload and reused the existing client on a duplicate phone warning. The new client required a fresh destination review. After save the inquiry client was read-only with no create action. A second tab showed the saved client, PIC, branch and notes before and after reload on both revisions. The shortcut then offered to join the open inquiry. The dump gained two receipts and two RM 1,200 revisions for the same client. The seeded RM 5,000 row was identical. The first note and issued PDF bytes survived the edit.

Lint had 50 warnings outside the changed files and zero errors. Typecheck, 842 tests, 127 complete-submission tests and 50 focused tests passed. The standalone PDF check matched the one-page raster with two embedded images. The browser write check used the disposable Convex worker.

## Replay

1. Copy the five B2 scripts and [B1 check](../B1/check.mjs) as `layout.mjs` to an external staging directory. Check out the tested commit, use Node 24 and run `pnpm install --frozen-lockfile`.
2. Follow the [runtime guide](../../../../scripts/revision-ui/README.md) through local auth with a fresh directory, web port 3942 and backend ports 15042 and 15043. Keep the exports. For each of the two linked source paths, run `git show "3bbc9c66:$file" > "$REVISION_UI_RUN_DIR/source/$file"` from the checkout. The manifest retains the tested SHA. Install fixture controls, seed and migrate per the guide.
3. Start Next in the snapshot per the guide with `--hostname 127.0.0.1`. Copy the staged scripts into the run directory. There run `npm install --prefix . --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1` with Chromium headless shell 1255 and WebKit 2388 installed. Run `node repro.mjs` and `node capture.mjs before`.
4. Stop the owned Next process. Copy both tested files back to their snapshot paths. Repeat fixture install and restart Next. From the checkout run `node scripts/revision-ui/control-fixture.mjs dump "$REVISION_UI_RUN_DIR/start.json"`.
5. In the run directory run `node capture.mjs after`, `node check.mjs`, `node lookup.mjs` and `node layout.mjs`. Repeat the dump as `nav.json`. Run `node write.mjs` once in the run directory. Dump as `end.json` and compare quotations, totals and receipt counts. Keep dumps private.
6. In the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission`, `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"` and `node --test scripts/{inline-client,clients-authorization,client-inquiry-preview,inquiries,client-quotation-copy}.test.mjs`.
7. Stop Next and run the guide's stop command. Both rehearsal and final cleanup removed private fixture state. All three listeners closed.
