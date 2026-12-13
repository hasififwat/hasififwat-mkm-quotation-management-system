# #126 QA accessibility

The three controls overrode their visible text with shorter or differently ordered names. A voice command using the words on screen could miss the control. The selected inquiry also put green text over a tinted accent instead of the usual card. The Open pill fell below 4.5:1 at 12 px.

The [replay](check.mjs) compares base `c7f0dbcfe4988b79085dc40e81b4cc05a6e2ad55` with implementation `7818005a38b3794615bf8c07fc092c14f41b1143`. Both use the same migrated [L5 fixture](../L5/seed.mjs) and issued revision. No changes to data, pricing, permissions, file parsing, navigation or PDF generation.

## What to check

| Surface | Before | After |
| --- | --- | --- |
| Selected inquiry | [Open at 4.16:1](before.png) | [Open at 5.91:1](after.png) |
| Builder at 390 × 844 | [Short labels](before390.png) | [Numbered short labels](after390.png) |
| Builder at 768 × 1024 | [Compact row](before768.png) | [Numbered compact row](after768.png) |
| Builder at 1440 × 950 | [Full labels](before1440.png) | [Numbered full labels](after1440.png) |

These are matched Chromium light crops at 1×. Only the badge foreground and step punctuation changed visually. The selected Open pill stayed at 6.59:1 in dark mode. The light Active badge in the profile rose from 4.63:1 to 6.57:1. The expanded directory and saved review also use this tone.

## Replay selectors

- O3's partial button names and labelled file inputs still work. For exact button names use the CSV label followed by “Choose a file or drop it here” or “Reading file…”. A selection reads “Remove Master Price List CSV sample.csv” or “Remove MFF Flight Schedule CSV sample.csv”. Enter opens the chooser. The test holds the browser's file read until it checks the disabled state, then releases the original read. Space removes the selection.
- B1 reads the current button's raw `aria-label`. For step 3 use its computed button name instead. Below 1024 px expect “3. Extras (Add-ons & Discounts)”. At 1024 px and above expect “3. Add-ons & Discounts”. B2 through B4 selectors that require “3. Extras” apply only at narrow widths. The other exact names remain “1. Client Details”, “2. Package Selection” and “4. Review”. Tab through all four with visible focus. WebKit uses Option+Tab.
- Replace “Open issued PDF in new tab” with “Open in New Tab (issued PDF)”. The reconstruction variant keeps “reconstructed PDF” in parentheses. Below 640 px the link shows “Open”. Download is unchanged. The test tabs back to the link and compares the inline and attachment bytes with the baseline SHA-256 `51b638b673859fff6d4a1517cd9e4537364579692f83b7f48769b247d3d43ffe` in this run.

## Reproduce

1. Copy this script outside the checkout. At the base follow the [disposable guide](../../../../scripts/revision-ui/README.md) through migration with Node 24, web port 3950 and backend ports 15084 and 15085. Run `node docs/evidence/issue-126/L5/seed.mjs` once. Use `node scripts/revision-ui/control-fixture.mjs dump "$REVISION_UI_RUN_DIR/current.json"` and confirm both artifacts are ready.
2. In the run directory install Playwright 1.65.1 and axe-core 4.14.1. Start the guide's Next server bound to 127.0.0.1 in the snapshot. Run `node check.mjs before` in the run directory. It asserts the original failure counts. Keep the hash and fixture private.
3. Stop Next. Copy only the four changed source files into the snapshot. Run the guide's install again and restart Next. Run `node check.mjs after`. The manifest retains the base SHA. The four refreshed files matched the implementation byte for byte.
4. Run the release QA copy of `routes.mjs` with only 15082 replaced by 15084 and 3949 by 3950. Run `node routes.mjs chromium accessibility` and `node routes.mjs webkit accessibility`. Stop Next and use the guide's stop command.

## Results

Chromium 159.0.8154.6 and WebKit 27.2 each ran 54 full-document scans per build. Each of the three sizes above ran in both themes with transitions disabled. The nine scans per combination covered the selected inquiry, expanded client, create builder, saved review, empty sync and both files while reading and selected. Each scan explicitly ran `label-content-name-mismatch` and `color-contrast`.

```text
chromium 54 scans 43 with violations
webkit 54 scans 43 with violations
chromium 54 scans 0 with violations
webkit 54 scans 0 with violations
```

Before the fix, each engine flagged both upload buttons in 30 scans, all four steps in six, the PDF link in four and Open in three. After the fix, the replay also checks exact computed names because axe can skip controls named from their contents. The same non-text glyphs and overlapping mobile controls needed manual contrast review on both builds. These results do not certify the full pages or native screen readers.

Both release QA runs returned `[]` for the public pages and five focused routes. They checked overflow at all three sizes plus 320 × 640, and WCAG 2.0/2.1 A and AA tags at 1440 and 320. A cold Chromium navigation and a separate WebKit sign-in timed out during concurrent checks. Serial reruns passed unchanged. A separate edit replay passed both explicit rules and step names at 320, 390, 768, 1023, 1024 and 1440 px in both themes. Enter selected Package and Space returned to Client at 390 and 1440.

Lint had 47 warnings outside the diff and no errors. Typecheck, 864 tests, the 127 complete-submission checks and the PDF baseline raster passed. The final quotation, item, family, receipt and artifact dump matched the initial dump byte for byte. Both disposable runs removed private state and released their ports.
