# B7 review before save

Tested `7b62ff194b75f6de96e9b74e197c4b1f4b350a54` on [B6 #152](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/152), merged at `15cbf086e84751f57e19a6ebbb3a374e8472fa89`.

[QuotationBuilder](../../../../src/features/quotation/QuotationBuilder.tsx) keeps Review optional. Staff can still save from Extras on create and from any editing step. Review reads the mounted fields and the selected catalog or retained snapshot. Each Edit button returns to its section. The existing summary supplies the total. Only Save enters the submission path.

## Evidence

The [B5 mixed draft](../B5/README.md#matched-captures) uses the same masked account, theme, scroll target, cleared focus, and Chromium settings. All six B6 baselines matched B5 after images byte for byte. Review has no earlier equivalent. Its captures start at the Review heading.

| View | B6 Extras | B7 Extras | B7 Review |
| --- | --- | --- | --- |
| 1440x950 | [Light](../B5/after/mixed-light-1440x950.png) · [Dark](../B5/after/mixed-dark-1440x950.png) | [Light](after/mixed-light-1440x950.png) · [Dark](after/mixed-dark-1440x950.png) | [Light](after/review-light-1440x950.png) · [Dark](after/review-dark-1440x950.png) |
| 768x1024 | [Light](../B5/after/mixed-light-768x1024.png) · [Dark](../B5/after/mixed-dark-768x1024.png) | [Light](after/mixed-light-768x1024.png) · [Dark](after/mixed-dark-768x1024.png) | [Light](after/review-light-768x1024.png) · [Dark](after/review-dark-768x1024.png) |
| 390x844 | [Light](../B5/after/mixed-light-390x844.png) · [Dark](../B5/after/mixed-dark-390x844.png) | [Light](after/mixed-light-390x844.png) · [Dark](after/mixed-dark-390x844.png) | [Light](after/review-light-390x844.png) · [Dark](after/review-dark-390x844.png) |

Chromium 159.0.8154.6 and WebKit 27.2 at 320×640 exercised keyboard navigation, retained entries, empty extras, delayed loading, injected catalog failure and retry. Tab in Chromium and Option+Tab in WebKit reached every Edit action, Previous, Cancel and Save above the sticky total. A repeat run after saving needed the current revision because the original was no longer editable. Review and direct Save from Client Details both revealed and focused fractional room pax, a cleared room price, a negative extra price and a whitespace discount description. Axe found no WCAG 2 A, AA or 2.1 AA violations in the tested forms and dialogs.

Review and cancellation sent no quotation writes. Quotation, item, family, artifact and receipt dumps matched. Chromium then sent a click and a second submit in the same task for each save. Each pair produced one request, one receipt and one ready PDF. A second tab and reload confirmed the notes, package and amounts.

| Save | Result |
| --- | --- |
| Note on archived-package quote | RM 5,000.00. The original rows, quoted items, hotels, flight, package, and legacy date survived. The reconstructed PDF retained its warning. |
| New Marwa Family quote | RM 5,403.25 for five passengers, including RM 37.05 of transfers and a discount of RM 10.38. |
| Revision with locked inquiry client | RM 6,404.25 after changing Quad to four at RM 1,150.25. Both earlier PDF downloads remained byte-identical. |

Typecheck, 864 tests, 127 complete-submission checks and 232 focused checks passed. Lint had 47 warnings and no errors. The separate one-page PDF raster matched with two embedded images. Focused tests covered permissions, inquiry restrictions, stale snapshots and receipt recovery. The full role matrix, native screen readers and B8 recovery rehearsal remain open. The legacy source had no issued PDF. The existing uncontrolled input warning appeared on create.

## Replay

Use Node 24, the B6 commit and this evidence directory. Follow the [runtime guide](../../../../scripts/revision-ui/README.md) through auth configuration with web port 3947 and backend ports 15078 and 15079. Keep the exports. Run the [B6 setup block](../B6/README.md#replay) with 15078 in place of 15076 and 3947 in place of 3946. Use the same browser binaries and Poppler.

Start Next in the snapshot per the guide with `--hostname 127.0.0.1`. Run `node check.mjs before` in the run directory. Stop Next. From the B7 checkout run the following commands. The snapshot manifest retains the B6 SHA. Only the disposable copy gets the fixture mutation and internal controls.

```sh
b=docs/evidence/issue-126/B7
f=src/features/quotation/QuotationBuilder.tsx
cp "$f" "$r/source/$f"
node "$c" install
cp "$a/compare.mjs" "$r/"
sed 's/15076/15078/g;s/3946/3947/g' docs/evidence/issue-126/B6/extras.mjs > "$r/extras.mjs"
patch -o "$r/review.mjs" "$r/check.mjs" < "$b/review.patch"
```

Restart Next. Run the checks before writing. Use a fresh fixture for each write run.

```sh
for file in "$r"/before/*.png; do cmp "$file" "$a/after/$(basename "$file")" || exit 1; done
(cd "$r" && node check.mjs after && node review.mjs after && node review.mjs check && node extras.mjs check)
node "$c" dump "$r/nav.json"
(cd "$r" && node review.mjs write)
node "$c" dump "$r/end.json"
(cd "$r" && node compare.mjs)
```

Run [B5 step 6](../B5/README.md#replay) with `inquiries,revision-http-boundary,revision-invariants` appended inside the focused test braces. Stop the owned Next process and run `node "$c" stop`.

The repeat run left the post-save dump unchanged. Cleanup removed private state and closed all three ports.
