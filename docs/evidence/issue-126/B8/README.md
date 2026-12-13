# B8 revision and recovery

Tested `f48af8ed86abf029b081d2721257532062d0dd78` on [B7 #153](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/153) at `918a4267b3a18c306fcd5c9f0cf165e4e31a1146`. [B7 Review and Extras](../B7/README.md#evidence) remain unchanged.

## What staff see

On B7, opening sign-in in another tab after a 401 redirected the editor to Packages and lost the draft. [Sign in again](../../../../src/features/quotation/QuotationBuilder.tsx) now uses the existing password form in a dialog. Sign-in never submits the quote. An uncertain save stays locked until staff retry the original request. Closing or reloading the editor still discards unsaved work. No draft is stored on disk.

A successful catalog retry used to leave the failure banner visible after Escape or Cancel. Both engines reported `Escape stale catalog errors 1` before and `Escape stale catalog errors 0` after. A separate flight conflict now clears only when staff apply the reviewed selection.

[Before](before) and [after](after) contain 12 matched Chromium pairs. Compare [expired before](before/expired-light-390x844.png) with [after](after/expired-light-390x844.png), and [retry before](before/retry-dark-1440x950.png) with [after](after/retry-dark-1440x950.png). Both states use light and dark at 1440×950, 768×1024 and 390×844, scroll top, cleared focus and masked account. The retry draft totals RM 2,400.50.

## Results

- Chromium 159.0.8154.6 and WebKit 27.2 at 320×640 passed keyboard, focus return, empty rooms, delayed loading, failed catalog retry, review validation and axe WCAG A/AA checks on the tested forms, alerts and dialogs. Navigation and cancellation left quotation, item, family, receipt and artifact dumps identical.
- Before migration, snapshot review compared January 1 with January 6. Cancel kept the note. Confirm updated the saved date while retaining saved items, notes and RM 5,000. After migration, the [#119 fix](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/119) retained `01/01/2027` on a note-only revision. Its reconstructed PDF warned that dates needed verification. The legacy source had no issued PDF.
- Chromium repeated B7 Review saves with a second submit in the same task. Three requests created three receipts and three ready PDFs. Another tab and reload confirmed RM 5,000, RM 5,403.25 and RM 6,404.25. Earlier downloads matched byte for byte.
- Both engines passed direct Save after a 401. The replay dropped a successful response after commit. A mismatched actor got 409 and an unauthenticated retry got 401. Signing back in and resending the identical body returned the original ID. Each run added one revision, receipt and PDF. All prior PDF bytes and the new download matched. A stale tab got 409 and kept its note and two passengers at RM 1,350. The winning note persisted after reload.
- Chromium also rejected a changed departure with 409 and no writes. Reviewing January 3 instead of January 2 kept the entered rate and counts. The saved total was RM 4,503.25. The earlier PDF stayed identical. Focused tests also covered the legacy [#104 fix](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/104).
- Two extra expiry trials refreshed the browser session and saved normally. To isolate expiry, the replay forwarded the browser submission to the real local route with only an expired fixture JWT. Both engines received 401 and retained the draft through Escape and sign-in with identical dumps. The lost-response run separately cleared cookies.
- Typecheck, 864 tests, 127 complete-submission checks, 272 focused checks and the one-page PDF raster comparison passed. Lint reported 47 warnings and zero errors. The existing uncontrolled input warning appeared on create. Native screen readers, full role coverage and release QA remain separate. Cleanup removed private fixture state and closed all three ports.

## Replay

Use Node 24, Poppler and the [disposable guide](../../../../scripts/revision-ui/README.md) through auth configuration on the tested commit. Keep this evidence available. Use web port 3948 and backend ports 15080 and 15081. Only the disposable snapshot gets the B5 fixture, [departure change](shift.txt) and runtime controls.

```sh
r=$REVISION_UI_RUN_DIR
a=docs/evidence/issue-126/B5
b=docs/evidence/issue-126/B8
c=scripts/revision-ui/control-fixture.mjs
mkdir -p "$r/source/$a"
sed "s/15074/15080/g;s|../../../../scripts/helpers|$PWD/scripts/helpers|" "$a/fixture.mjs" > "$r/source/$a/fixture.mjs"
sed 's/15074/15080/g;s/3945/3948/g' "$a/check.mjs" > "$r/check.mjs"
patch -o "$r/review.mjs" "$r/check.mjs" < docs/evidence/issue-126/B7/review.patch
cp "$a/compare.mjs" "$b/replay.mjs" "$r/"
npm install --prefix "$r" --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1
node "$r/source/$a/fixture.mjs" prepare
cat "$b/shift.txt" >> "$r/source/convex/b5Fixture.ts"
sed '/await client.mutation("b5Fixture:legacy"/,$d' "$r/source/$a/fixture.mjs" > "$r/source/shift.mjs"
echo 'await client.mutation("b5Fixture:shift", {}); }' >> "$r/source/shift.mjs"
node "$c" install
node scripts/revision-ui/seed-local-fixture.mjs
node "$r/source/shift.mjs" seed
```

Start Next per the guide with `--hostname 127.0.0.1`. Run these from the checkout. Keep dumps private.

```sh
(cd "$r" && node replay.mjs legacy && node replay.mjs legacy webkit && node replay.mjs confirm)
node "$r/source/$a/fixture.mjs" seed
node "$c" migrate
node "$c" dump "$r/start.json"
(cd "$r" && node review.mjs check && node replay.mjs after)
for engine in chromium webkit; do
  (cd "$r" && node replay.mjs banner "$engine" && node replay.mjs cancel "$engine")
done
```

For the baseline, stop Next. Replace the four changed application files in the snapshot with B7 using the loop below. Repeat install, restart Next and run `node replay.mjs before` in the run directory. Stop Next, repeat the loop using the tested SHA as the source, install and restart. The manifest records the tested commit throughout.

```sh
for f in $(git diff --name-only 918a4267 f48af8ed -- src); do
  git show "918a4267:$f" > "$r/source/$f"
done
node "$c" install
```

Run the writes in order on the restored build.

```sh
node "$c" dump "$r/nav.json"
cmp "$r/start.json" "$r/nav.json"
(cd "$r" && node review.mjs write)
node "$c" dump "$r/end.json"
(cd "$r" && node compare.mjs && node replay.mjs recover && node replay.mjs selection && node replay.mjs recover webkit)
```

Run [B5 step 6](../B5/README.md#replay) with `inquiries,revision-http-boundary,revision-invariants,recoverable-save,quotation-api-auth,quotation-pdf-recovery,quotation-create-retry` appended to the focused test braces. Stop Next and run `node "$c" stop`.
