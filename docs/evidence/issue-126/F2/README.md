# F2 shared controls and initial theme

For [#126 F2](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126), the base was merged F1 `1e4af89091baf14678761e7974f361a515ab8d87`. The tested application was `9198b313e264bd8f23979f2049560d2ba195375f`. The subsequent commit contains documentation and evidence only.

## What changed

The five levels from #124 already existed. Card used the panel surface and shadow. Dialog, popover, select content and menus used the overlay pair. Sheets and drawers used the canvas instead. They now use the overlay fill, text and shadow. The sidebar keeps its explicit rail colors. Combobox and multiselect results use the overlay shadow. Grouped controls and select triggers follow the input surface.

The handover comparisons use named statuses and distinct control surfaces. We kept the existing labels and layout. Buttons and badges now pair destructive fills with their own text color. A focused invalid field keeps the error border and gains a separate focus ring.

| Fixture at 480×560 | Light | Dark |
| --- | --- | --- |
| Keyboard focus and validation | [before](before/validation-light.png) / [after](after/validation-light.png) | [before](before/validation-dark.png) / [after](after/validation-dark.png) |
| Destructive hover | [before](before/hover-light.png) / [after](after/hover-light.png) | [before](before/hover-dark.png) / [after](after/hover-dark.png) |
| Sheet | [before](before/sheet-light.png) / [after](after/sheet-light.png) | [before](before/sheet-dark.png) / [after](after/sheet-dark.png) |
| Drawer | [before](before/drawer-light.png) / [after](after/drawer-light.png) | [before](before/drawer-dark.png) / [after](after/drawer-dark.png) |

Shift+Tab from the select focused the invalid field. Enter opened each overlay. Escape dismissed it and returned focus to its trigger. The overlay backgrounds changed from #edf2f5 to #ffffff and from #0d141b to #243544.

| Contrast ratio | Light before | Light after | Dark before | Dark after |
| --- | ---: | ---: | ---: | ---: |
| Invalid field focus ring against card | 1.44 | 6.78 | 1.86 | 5.98 |
| Error text on card | 4.76 | 6.53 | 5.26 | 8.38 |
| Destructive text on tinted menu focus | 3.96 | 5.53 | 3.41 | 4.62 |
| Destructive label on default fill over card | 4.76 | 6.53 | 5.67 | 9.37 |

The first row uses relative luminance from pixels (71,150) and (64,150) in the validation PNGs. The remaining rows use browser canvas sRGB composites of CSS tokens. The menu model overlays 10% or 20% destructive on popover. The old dark fill used 60% destructive on card. These are selected pairs. Feature overrides and every status color were outside this check.

## Initial theme

For #98, [paint.mjs](paint.mjs) blocks external scripts and waits for paint on the login route. On F1, the Login button was absent and the root stayed light in all six cases. After F2, both system preferences worked with no saved theme, an opposite saved preference and an invalid value. The login form and matching toggle icon appeared before hydration. With scripts enabled, toggling, reloading and toggling back passed without hydration errors. A future policy that blocks inline scripts would require a nonce. No such policy was tested.

## Route comparisons and replay

[Both](before/routes.sha256) [manifests](after/routes.sha256) cover the same 36 byte-identical PNG pairs. [Routes](routes) stores one copy per pair. Each theme and size (1440×950, 768×1024 and 390×844 at 1×) includes both lists collapsed and expanded, creation with a client and the saved package step. The checks found no document overflow. Tables still scroll internally on phones. The saved selection retained four passengers at RM 1,200 each. Empty searches, invalid client cursor and missing client validation passed in dark mode at 390 px.

1. Follow [F1 replay](../F1/README.md) on the base through migration and capture. Preserve the screenshots. This run used Node 24, Playwright 1.62.1 and Chromium 159.0.8154.6 on 12 December 2026. A single disposable SQLite backend served the RM 5,000 fixture on ports 14852 and 14853. Next dev used 3852.
2. Copy [the control example](page.tsx.txt) to `src/app/f2/page.tsx` only in the disposable source. This was the only extra fixture route. Copy [controls.mjs](controls.mjs) and [paint.mjs](paint.mjs) to the run directory. Run `node controls.mjs before` there. The example has no data handlers.
3. Stop the web process and [refresh the snapshot](../../../../scripts/revision-ui/README.md) with changed source files. Reinstall the local fixture controls and restart. The manifest retains the base SHA. We compared each refreshed application file with the tested checkout. Repeat F1 capture, run `node controls.mjs after` and `node paint.mjs`. Compare route directories with `diff -qr`. The committed copies can be checked from `routes` with `shasum -a 256 -c ../before/routes.sha256` and the corresponding after manifest.
4. Stop the web process and run fixture cleanup. Private state was removed and all three ports closed.

Lint passed with the same 56 warnings as F1. Typecheck passed. All 837 tests passed. No browser writes to business records, PDF generation, role matrix, production build or cross-browser checks ran. No quotation logic, permissions, PDF code or shell layout changed. F3 and O4 depend on F2 merging.
