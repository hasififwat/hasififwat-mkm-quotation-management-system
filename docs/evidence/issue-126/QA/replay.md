# Replay on a candidate commit

Use Node 24, pnpm 11, Poppler and the installed Convex local binary. Keep these QA files available outside the checkout when testing an earlier commit. Run `git rev-parse HEAD` before setup. Use a clean checkout without shared environment settings. Never publish the private run directory.

## Short accessibility retest

1. Run `pnpm install --frozen-lockfile`. Follow the [disposable guide](../../../../scripts/revision-ui/README.md) through seed using web 3949 and backend 15082/15083. Use a fresh physical directory outside the checkout. Set `r=$REVISION_UI_RUN_DIR` and `e=docs/evidence/issue-126`. Check that the manifest names the candidate commit and loopback URLs.
2. Build the checkout with the three URL variables below. Start that build with the same environment. The backend snapshot supplies internal test controls only.

   ```sh
   export NEXT_PUBLIC_CONVEX_URL=http://127.0.0.1:15082
   export NEXT_PUBLIC_CONVEX_SITE_URL=http://127.0.0.1:15083
   export CONVEX_URL=$NEXT_PUBLIC_CONVEX_URL
   pnpm build
   node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3949
   ```

3. In the fixture shell run the following. Allow both PDF workers to finish before the dump. If the PDF request is pending, repeat the dump after generation. Seed once only.

   ```sh
   c=scripts/revision-ui/control-fixture.mjs
   node "$c" migrate
   cp "$e/L5/seed.mjs" "$e/QA/routes.mjs" "$r/"
   npm install --prefix "$r" --no-audit --no-fund playwright@1.65.1 axe-core@4.14.1
   (cd "$r" && npx playwright install chromium webkit && node seed.mjs)
   node "$c" dump "$r/current.json"
   (cd "$r" && node routes.mjs chromium accessibility)
   (cd "$r" && node routes.mjs webkit accessibility)
   ```

4. Run both commands even if the first fails. The original `c7f0dbcf` build reports 15 affected combinations per browser. Require an empty findings array on the candidate and inspect visible text against names at each breakpoint. Run the extra name checks below before cleanup. Stop the owned web server and run `node "$c" stop`. Remove the private dumps, extra account files, logs and local captures from the owned directory. Check all three listeners are gone between runs.

## Exact names after #156

The [D2 check](../D2/check.mjs#L126) uses a **partial** role name, `Open issued PDF`. Those words no longer appear together. In the replay copy use `Open in New Tab (issued PDF)` or a pattern such as `/^Open in New Tab \(issued PDF\)$/`. The href and `Download issued PDF` stay unchanged. The visible phone text is still “Open”. Keep the original D2 evidence intact.

For the reconstructed label, use only the browser response override in [D2 permissions](../D2/permissions.mjs#L36) on a second tab. Use the latest revision ID from `current.json` and override its ready status provenance to `legacy_reconstruction`. Stop before inquiry mutations. Check the warning, `Download reconstructed PDF` and the exact link name `Open in New Tab (reconstructed PDF)` at 320, 390, 768 and 1440 px. Both variants must target the same revision URL.

For the extra contrast, keyboard and upload states, copy [#156’s check](../QA-accessibility/check.mjs) into the run directory. Substitute 3949 and 15082 for 3950 and 15084. Before running `node check.mjs after`, write the SHA-256 of the authenticated inline PDF response for the latest revision to the private `hash` file as lowercase hex without a newline. This checks stability within the run. It does not compare across different fixtures. Repeat the dump and compare it to `current.json` before cleanup.

## Full checks

Run `node scripts/check-quotation-integrity.mjs --self-test`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission` and `pnpm test:quotation-pdf "$r/pdf"`. Reuse the same production bundle for the same commit and URLs. Start a clean disposable backend and restart Next for each row. Use the existing replays with the current source throughout. Skip all baseline source swaps. Copy each row’s scripts into its run directory with Playwright and axe as above.

| Run | Order and changes to copied scripts |
| --- | --- |
| [Revision recovery](../B8/README.md#replay) | Follow B8 from auth configuration. Substitute 15082 for 15080 and 3949 for 3948 throughout its instructions and copied scripts. Also update the copied B8 replay itself. Install B5 and the departure shift only in the fixture. Before the first recovery run, use the commands below. Skip screenshot-only modes. |
| [Usage](../L5/README.md#replay) | Same seed as the short retest. Run `node stats.mjs check` once. |
| [Listings](../W1/README.md#replay) | L1 legacy, migrate, L1 options, L2 seed. Run W1 workflows, L2 flow with `--archive`, then W1 archived. Also open both lists with `?cursor=null` and use First page when offered. |
| [Sync](../O3/README.md#replay) | Replace localhost:3923 with 127.0.0.1:3949 and 15052 with 15082. In the copied replay exit before the engine loop for `before` only. Run that seed, then `after`, then failure. |
| [Flight preview](../O2/README.md#replay) and [forms](../O1/README.md#follow-up-replay) | Use 127.0.0.1. Exit O2 before `const saved = await list()` for `before` only. Run that seed and `after`. Then D4 seed, O1 room template import on the disposable instance, target-year seed, after, write, race, failure, and O1 check and writes. |
| [Duplicates](../D3/README.md#replay) | Substitute 15082 and 3949 for 15012 and 3913 in flow. Run seed and check, bracket archive and migration with the three dumps and run persistence. |

From the checkout, prepare the second account and the additional retry assertion once. Only this disposable backend receives the generated account ID in its admin allowlist.

```sh
cp "$e/QA/"{admin,routes}.mjs "$r/"
patch "$r/replay.mjs" < "$e/QA/actor.patch"
(cd "$r" && node admin.mjs)
sed 's/localhost:3874/127.0.0.1:3949/' "$e/O4/auth.mjs" > "$r/auth.mjs"
(cd "$r" && node auth.mjs)
```

If WebKit leaves B7 Cancel while navigating to review, run the last `check` block in a fresh WebKit context. Keep the no-write comparison. After the final B8 recovery run, execute the full matrix. Admin registration creates a disposable agent on each run.

```sh
node "$c" dump "$r/current.json"
(cd "$r" && node routes.mjs chromium)
(cd "$r" && node routes.mjs webkit)
node "$c" dump "$r/last.json"
cmp "$r/current.json" "$r/last.json"
```
