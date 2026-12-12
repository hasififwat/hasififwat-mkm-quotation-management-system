# Package sync · #126 O3

Staff can review either file or both without changing the catalogue. In the [old review](before/review-light-1440x950.png), an unmatched departure counted as a fourth change. The [new review](after/review-light-1440x950.png) explains why that row cannot apply. The three writes are a Quad rate update, a change from manual to sync management and a new departure.

Tested application `04bd861d17573ea1ded5e82022720b1f8914d2be` on `9726b3b8f9e31e0b4076c5f9e7b5bcc83781102f`. O1 (#143, 4fba6263) and O2 (#138, 7d56a1a0) are merged ancestors. The final base also includes O5's flight count and B2. All changed application and backend files matched the disposable snapshot. The two handover prototypes informed the three steps and summary. The handover has no Package Sync before image, so both sides here use the running app.

## What changed and why

- The 2026/2027 table spans June through March. January to March previously derived a new year from the season start. The fixed table now targets one Umrah year. Duplicate names within a season, other-year matches, unsupported price headings, bad prices and duplicate departures block Apply. A schedule alone uses the same date ranges and cannot authorize removal.
- A complete schedule still needs explicit package and date confirmation. An authenticated lookup reads quotation links only for candidate removals. Review excludes linked departures. The delete transaction checks references again and rejects changes to the reviewed flight. Adds check the target and dates in the write transaction. Failed replacements still prevent removals for that package.
- #94 concerns separate legacy scripts. O3 leaves those untouched and blocks conflicting source segments in the browser. Tests for #107, #113 and #116 cover failed replacements, disabled hotels, placeholders, room rates and intervening edits. Manual flight details remain intact during source classification. The backend reports how many eligible records it classified. A legacy row without an explicit manual source can appear manual but stay ineligible. Result reports that shortfall.
- Apply still uses separate mutations. A later error can leave earlier writes saved. Review retained files rebuilds the plan and clears removal approval. The selected-scope lookup can read many quotation rows for a large replacement. Production volumes were not measured.

## Observations

[Before](before) and [after](after) contain 12 matched Chromium pairs for Files and Review. Each covers light and dark at 1440×950, 768×1024 and 390×844. Six additional [Result](after/result-dark-390x844.png) captures follow the valid replacement file. PNG dimensions passed. The captures mask the synthetic email and hide the development indicator.

The [replay](replay.mjs) compared complete package, hotel, meal, room and flight query results plus the fixture's quotation, item, family, receipt and PDF artifact dump. Chromium and WebKit observed equality after preview, cancellation and scoped review. They also checked each file alone, empty and malformed files, delayed and failed reads, keyboard file selection, Enter, Space, focus transitions and page overflow down to 320×600. Chromium inspected accessible names for the warnings and Apply. WebKit checked heading and button exposure through the inspector. [Read failure](failure.mjs) injected invalid query arguments in Chromium. Apply stayed unavailable. Reload restored Files and Tab moved visible focus to the schedule control at 320 px.

Chromium sent a deliberately stale package token. No record changed. After a fresh review with complete schedule approval, Apply changed RM 1,200 to RM 2,500 and added January 3, 2027. A second tab disabled its stale Apply. Both editors confirmed the records before and after reload. The linked January 1 flight, the manually edited RM 1,800 package and the full quotation dump were identical. The seeded legacy quotation does not prove live PDF generation. Native screen readers, physical devices and a full role matrix remain unverified.

Lint passed with 47 warnings. Typecheck and all 857 tests passed. Separate runs passed 199 focused checks, 32 package authorization checks, 31 profile authorization checks and 127 complete submissions. The PDF raster matched the browser baseline. These counts overlap.

## Replay

1. With Node 24 and the base above, run `pnpm install --frozen-lockfile`. Use the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed and web startup. Use 3923 for Next and 15052 and 15053 for Convex. Keep the run directory private. Only the guide's internal controls were installed.
2. Copy both scripts here into that directory. From there run `npm install --prefix . --no-audit --no-fund playwright@1.65.1` and install its Chromium and WebKit builds. Run `node replay.mjs before`. This prepares the two synthetic packages and explicitly classifies the seeded departure as synced.
3. Stop the owned web process. From the repository run the command below, repeat the guide's install step and restart Next. Keep the same fixture and session.

   ```sh
   git archive 04bd861d17573ea1ded5e82022720b1f8914d2be convex/packageFlights.ts convex/packages.ts src/features/packages/sync 'src/app/(protected)/packages/sync' | tar -x -C "$REVISION_UI_RUN_DIR/source"
   ```

4. From the run directory execute `node replay.mjs after` once, then `node failure.mjs`. The first command applies the reviewed changes. Start with a fresh fixture for a repeat. Stop Next and run the guide's stop command. This run removed private state and verified all three ports closed.
5. On the tested commit run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:packages-auth`, `pnpm test:profiles-auth`, `pnpm test:complete-submission`, `pnpm test:quotation-pdf` and `node --test scripts/{sync*,package*,repository-behavior,convex-server-auth}.test.mjs`.
