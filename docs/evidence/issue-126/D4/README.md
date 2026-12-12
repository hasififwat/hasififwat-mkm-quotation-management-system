# Package details · #126 D4

Staff can check the saved season, publication status, room rates and flight sources before editing a package. The [phone view](after/details-light-390x844.png) shows the cost of putting the details first. The name input moves below the fold. Collapse **Saved rates and flights** to reach the form sooner.

The base was `443bc2e09a8ab8006ef55a1ba5a27231839f3e17` on `migration/nextjs-upgrade`, including L3 (#137). The tested implementation was `1aa250d82ae6360a9f0cc3174a36f0d01280a8ad`. All four source files matched the runtime snapshot byte for byte.

## Matched captures

Chromium 159.0.8154.6 used the same disposable Safa Family record, scroll origin, Name focus, en-US locale, Asia/Kuala_Lumpur time zone and 1× scale. The script masks the fixture email and hides the Next development overlay. All six pairs match in dimensions. The baseline has no disclosure. The new panel starts open.

| Viewport | Light | Dark |
| --- | --- | --- |
| 1440×950 | [Before](before/details-light-1440x950.png) · [After](after/details-light-1440x950.png) | [Before](before/details-dark-1440x950.png) · [After](after/details-dark-1440x950.png) |
| 768×1024 | [Before](before/details-light-768x1024.png) · [After](after/details-light-768x1024.png) | [Before](before/details-dark-768x1024.png) · [After](after/details-dark-768x1024.png) |
| 390×844 | [Before](before/details-light-390x844.png) · [After](after/details-light-390x844.png) | [Before](before/details-dark-390x844.png) · [After](after/details-dark-390x844.png) |

## Decisions and verification

Both handover prototypes pair room rates with departures. The [R1 review](../R1/README.md) supports stacking labelled groups when the rail leaves too little space. The [edit route](../../../../src/app/(protected)/packages/edit/[pid]/page.tsx) uses the existing authenticated package read for [saved details](../../../../src/features/packages/SavedPackageDetails.tsx). The form conversion omits season and source. Keeping the snapshot outside the form retains those values without adding fields to a save. [PackageBuilder](../../../../src/features/packages/PackageBuilder.tsx) hides the old snapshot after success. Reopen the saved package to see fresh values. A concurrent edit can leave the opening snapshot stale until reload.

The [audit page](../../../../src/app/(protected)/flights/audit/page.tsx) scopes its existing results and counts by package ID. Searching by name could include records from another season. Quotation links use the existing package filter. Both open in new tabs. No write, access check, availability rule or season selection changed. Publication does not establish seat availability. #11 and #95 remain separate, as do sync and import changes in #107 and #116.

- Chromium and WebKit 27.2 exposed both links in their accessibility trees. Playwright snapshots included both groups, disabled text and new-tab labels at 1440, 768, 390 and 320 px. The page and panel fit. At 320 px Enter closed the panel and Space reopened it with focus retained. Tab (Option+Tab in WebKit) reached both links with a visible outline and unobstructed center. Both opened with Enter. The original unsaved name survived.
- Both browsers found two flights for the package after reload. Clearing the scope restored three. The quotation view showed no matches for Safa and the expected reference for the seeded package. The unpublished sample showed no rooms and no linked flights.
- Chromium held local Convex responses during reload to check the loading status. An invalid fixture ID triggered the read alert without an editable form. A one-character name blocked Next and focused Name. A draft price change left the saved RM 7,120.55 visible. After Save Package a second editor and the original reloaded tab both showed Safa Revised and RM 7,450.25. The enabled zero, disabled room, season, manual and synced sources and return flight remained visible.
- Lint passed with 51 warnings and no errors. Typecheck and all 837 tests passed. The package authorization command passed 32 checks. The focused flight authorization, stale edit and reference suites passed 70 checks. No quotation logic changed. Native VoiceOver, other user roles in the browser, concurrent saves and PDF generation were outside this run.

## Replay

1. Keep [details.mjs](details.mjs) outside the checkout. Use Node 24 and run `pnpm install --frozen-lockfile` on the base. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed with a fresh external directory. Use web port 3914 and backend ports 14972 and 14973. Skip migration. Keep the same environment in each terminal.
2. Copy the script into the run directory. There run `npm install --prefix . --no-audit --no-fund playwright@1.65.1` and install matching browsers with `node_modules/.bin/playwright install chromium webkit` if needed. WebKit uses a version-specific inspector interface. Run `node details.mjs seed` once.
3. From the snapshot source directory start `node node_modules/next/dist/bin/next dev --turbopack --hostname 127.0.0.1 --port 3914`. In the run directory execute `node details.mjs before`. Stop the owned Next process.
4. Check out the tested implementation. Copy only the four source files linked above into the snapshot at the same paths. Run the guide's install command again and restart Next. No extra fixture-only server edits were needed.
5. In the run directory execute `node details.mjs after`, `node details.mjs check`, `node details.mjs failure` and finally `node details.mjs writes`. The last command changes the sample. Stop Next and run the guide's stop command. Cleanup removed private state and all three ports closed.
6. From the checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:packages-auth` and `node --test scripts/package-{flights-authorization,stale-edits,references,reference-route}.test.mjs`.

After D4 merges, O1 has both prerequisites. B3 also needs B2.
