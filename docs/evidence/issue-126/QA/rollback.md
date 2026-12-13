# Rollback plan for #126

Planning only. The first-parent range from `0091e415` (after #125) through `d342ade7` contains the 28 prerequisites and the #156 accessibility correction. Read down for a full reversal. For a single regression, include its dependent changes first and inspect shared files for later edits. For example, undo B8 through B3 before D4. Undo O3 and O1 before D4 too. Keep unrelated fixes in place.

Pause affected writes and drain open editors before a coordinated reversal. Resolve uncertain submissions against their original actor and receipt before changing clients. Reload loses in-memory drafts. Preserve a verified backup of rows, auth configuration and PDF storage. Rehearse inverse commits on a branch and review the resulting web and Convex diff together. Withdraw callers before removing backend support. Keep validators and auth checks for cached clients. A forward correction is safer where reverting would reopen an unsafe write path.

| PR and commit | Effect and check before reopening |
| --- | --- |
| #156 QA accessibility `d342ade7` | Revert before the underlying client, sync, builder or saved review changes in a full rollback. An isolated revert restores the low-contrast Open badge and name mismatches. Prefer a focused correction and repeat both browser checks. No data, auth or PDF storage change. |
| #154 B8 `c7f0dbcf` | Removes inline reauthentication. Resolve pending saves first. Retest actor conflicts and expiry. |
| #153 B7 `918a4267` | Removes Review. Recheck direct validation, modal Enter and single submission. |
| #152 B6 `15cbf086` | Restores old extras controls. Guard fractional pax and recheck retained discounts. |
| #151 B5 `bc7e01db` | Revert the summary and Convex cents calculation together. Compare saved lines and total to the issued PDF. |
| #150 B4 `492e0dad` | Recheck unavailable rooms, quantities and quoted rates without steppers. |
| #149 B3 `ecbb2fb0` | Restores package selection behavior. Check cancellation, retained dates and the shared schedule picker. |
| #148 O3 `311aefb0` | Stop sync. Keep flight reference and stale checks until old callers are gone. Reconcile partial writes by package and departure before any retry. |
| #147 B2 `9726b3b8` | Recheck client locks, inline creation, PIC and inquiry destination before Save. |
| #146 O5 `5b9e3914` | Hide Overview before withdrawing count queries. Keep sample metrics out of navigation. |
| #143 O1 `4fba6263` | Suspend schedule imports. Preserve year and expected-package checks. Audit already created records for season collisions. |
| #145 B1 `3bbc9c66` | Restore the old builder layout and check phone access to Save. |
| #144 D3 `a87650f5` | Disable cleanup before reverting comparison queries. Confirm the surviving family and archive flag. |
| #142 D2 `9a36a346` | Recheck history, archived eligibility and PDF provenance against saved IDs. |
| #141 W1 `4506ef28` | Retire filtered links before narrowing query arguments. Reset cursors and check saved package links. |
| #140 L5 `c38194d4` | Check current and superseded counts separately before relinking statistics. |
| #139 D4 `319d6204` | Reopen editor snapshots and check flight links and stale protection. |
| #138 O2 `7d56a1a0` | Discard local previews. Verify persisted manual flights remain unchanged. |
| #137 L3 `443bc2e0` | Verify seasonal grouping and unpublished package controls. |
| #136 L2 `8ad267c7` | Verify expansion, saved allocations and archive confirmation. |
| #135 L4 `aa0b0e44` | Check preview and persisted flight audit remain separate. |
| #134 D1 `fdbb81f2` | Check inquiry choices, accepted option and standalone history. |
| #133 R1 `4a4f7d32` | Documentation only. Retire pilot acceptance with dependent layouts. |
| #132 L1 `70bb397f` | Check phone search, agent filters and expansion. |
| #131 F4 `53e10798` | Remove shared list patterns only after their consumers. Check paging and fields. |
| #130 F3 `25258efe` | Check all protected destinations, drawer focus and actual sign-out. |
| #129 O4 `04b70624` | Retest login, redirects, 404 and admin-only provisioning. Keep the admin allowlist intact. |
| #128 F2 `fe1cdf03` | Restore palettes and primitives together. Check first paint, focus and contrast. |
| #127 F1 `1e4af890` | Documentation and baseline only. Retain the evidence for incident comparison. |

A revert does not undo accepted inquiries, created accounts, package edits or archives. Never replay an entire CSV to repair one failed mutation. Preserve family pointers, item links, receipt keys and stored bytes. Keep revision gates and migration state independent of UI rollback. Do not unfreeze legacy writers, regenerate issued files or rotate signing keys as part of this plan. Verify denied calls, both signed-in roles, historical downloads, stale writes and a new disposable save before restoring traffic.
