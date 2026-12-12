# B1 quotation layout and steps

Staff can now identify the active step on a phone and see the saved amount while editing. The [phone edit](after/edit-dark-390x844.png) shows RM 5,000. Changing the passenger count leaves that figure labelled **Saved total**. New quotations say **Available after save**. [Issue #126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) assigns live pricing to B5 and review to B7.

The base is D2 [#142](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/142) at `9a36a3465c72b2b8487591a913537b1f4cbfb9d7`. The tested implementation is `820d5397c7a26107ed9ffce0ecb38ad57994bbf1`. The only changed app file, [QuotationBuilder](../../../../src/features/quotation/QuotationBuilder.tsx), matched the disposable source byte for byte. D1 has merged. B2 follows B1.

## Decisions

Both routes already use one form. Its three steps stay mounted. A single step list supplies short phone labels and full accessible names. The handover prototypes informed the active step, summary and total bar. The layout uses the inset shell from #125. At 1280 px the summary sits beside the form. Below that width it becomes a sticky bottom bar. Actions wrap in the form and remain reachable by scrolling.

The fieldset retains the existing Enter handling for fields. Step buttons use native keyboard activation. A successful step change focuses its heading. Scrolling every focused control into view caused a click near the bottom bar to miss Next in Chromium. The final version adjusts scrolling for visible focus and checks that same pointer position in both engines.

## Matched captures

[Chromium capture](capture.mjs) used 159.0.8154.6 at 1×, top scroll, no focused control and a masked account email. Create shows the same synthetic PIC and branch with no client selected. Edit shows the seeded Quad allocation on step two.

| View | Create | Edit |
| --- | --- | --- |
| 1440x950 light | [Before](before/create-light-1440x950.png) · [After](after/create-light-1440x950.png) | [Before](before/edit-light-1440x950.png) · [After](after/edit-light-1440x950.png) |
| 1440x950 dark | [Before](before/create-dark-1440x950.png) · [After](after/create-dark-1440x950.png) | [Before](before/edit-dark-1440x950.png) · [After](after/edit-dark-1440x950.png) |
| 768x1024 light | [Before](before/create-light-768x1024.png) · [After](after/create-light-768x1024.png) | [Before](before/edit-light-768x1024.png) · [After](after/edit-light-768x1024.png) |
| 768x1024 dark | [Before](before/create-dark-768x1024.png) · [After](after/create-dark-768x1024.png) | [Before](before/edit-dark-768x1024.png) · [After](after/edit-dark-768x1024.png) |
| 390x844 light | [Before](before/create-light-390x844.png) · [After](after/create-light-390x844.png) | [Before](before/edit-light-390x844.png) · [After](after/edit-light-390x844.png) |
| 390x844 dark | [Before](before/create-dark-390x844.png) · [After](after/create-dark-390x844.png) | [Before](before/edit-dark-390x844.png) · [After](after/edit-dark-390x844.png) |

## Verification and limits

[Browser checks](check.mjs) passed in Chromium and WebKit 27.2. The form fit at all three capture sizes and 320×640. At 320 px the script focused each enabled visible control and hit-tested its top and bottom edges. It checked Tab, Shift+Tab, WebKit Option+Tab, Enter, Space, active step names, focus transfer, required client and package errors, empty extras, retained notes and passenger changes, Cancel and the absence of early create Save. An invalid edit ID exposed the loading status and then the server error screen. This does not establish recovery from an outage.

Axe checked WCAG 2 A, AA and 2.1 AA tags in the builder at 320 px, including both themes for extras. Both engines reported the same unnamed client selector and two unnamed removal buttons as the [base check](base.mjs). These remain for B2 and B6. No additional axe violations appeared in the tested states. Physical phones, virtual keyboards and native screen readers remain untested.

Navigation left the quotation, item, family, receipt and artifact dumps identical. The [write check](write.mjs) created a quotation on the final step and saved an edit on the first step. Both notes appeared in another tab and survived reload. The final run added two receipts and two RM 1,200 revisions. The first note and original issued PDF bytes remained unchanged. An earlier rehearsal had already added two synthetic revisions to this fixture.

Lint finished with 51 warnings in unchanged code and zero errors. Typecheck, 841 tests and 127 complete-submission checks passed. The one-page PDF raster matched with two embedded images. That regression script skips Convex. The browser write check used the disposable Convex worker.

## Replay

1. Copy the four B1 scripts outside the checkout. Start from the base above with Node 24 and run `pnpm install --frozen-lockfile`. Follow the [disposable guide](../../../../scripts/revision-ui/README.md) through seed and migrate with web port 3941 and backend ports 15022 and 15023. Keep the environment exported. Use a fresh external run directory.
2. Copy the scripts into the run directory. There run `npm install --no-audit --no-fund --save-exact playwright@1.65.1 axe-core@4.14.1`. Use Chromium headless shell build 1255 and WebKit 2388. Start Next in the snapshot per the guide with `--hostname 127.0.0.1`. From the run directory execute `node base.mjs` and `node capture.mjs before`.
3. Stop the owned Next process. Copy only the builder file from the tested commit into the snapshot at the same path. Preserve the environment. Repeat the guide's install command and restart Next. The manifest retains the base SHA. From the checkout run `node scripts/revision-ui/control-fixture.mjs dump "$REVISION_UI_RUN_DIR/start.json"`.
4. In the run directory run `node capture.mjs after` and `node check.mjs`. Repeat the dump from the checkout with filename `nav.json`. In the run directory run `node write.mjs` once. It compares both dumps before saving. Dump again as `end.json` to compare receipt and quotation counts.
5. At the tested commit run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission` and `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"`. Stop Next and run the guide's stop command. Cleanup confirmed private state removal and all three listeners closed. Keep logs and dumps outside the checkout.
