# D2 saved quotation review

Staff can tell which revision they opened and read its saved allocation even when the browser displays the issued PDF. The [historical view](after/history-dark-768x1024.png) opens on 1448H-0016. Its newer revision has the same RM 47,940 total. Only the newer active option offers Edit. Selecting the older reference returns to its own Overview and PDF.

[Issue #126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) D2 builds on L2 #136 at `8ad267c7b3964f0206990135e616cc9a10286449`. The tested implementation is `578b44aab46801b9d7441c0d898b4ded9a8e3a47`. All 11 changed source files matched the disposable snapshot byte for byte. The later L3 merge #137 touches separate package files. D3 and B1 depend on D2.

## Design and scope

[#125](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/125) already supplied #124's inset workspace, tabs, summary rail, timeline and PDF actions. D2 keeps them. The [review header](../../../../src/features/quotation/components/SavedRevisionReview.tsx) pairs the saved client and reference with revision state. The [timeline](../../../../src/features/quotation/components/SavedRevisionHistory.tsx) distinguishes the selected row, family archive state and active inquiry. A missing record gets a return link. A failed read offers retry. A legacy quotation without a family keeps its separate preview.

The [PDF panel](../../../../src/features/quotation/components/SavedQuotationPdf.tsx) reads status for the same revision ID it uses to open, download and retry. The preview marks reconstructions. Desktop users now scroll below the PDF for saved items and notes. Phones keep Open and Download instead of embedding the viewer. The [R1 decision](../R1/README.md) and the handover's labelled fields guided wrapping and grouping. The app keeps the server's saved amounts and permission checks. No change to listings, queries, builder, duplicate handling or PDF generation.

## Matched captures

Chromium 158.0.8127.18 at 1× with the same disposable records, top scroll position and selected tab focused. The account email is masked. Overview shows the current option, History opens from the earlier revision and Archived has no original PDF.

| View | Overview | History | Archived |
| --- | --- | --- | --- |
| 1440x950 light | [Before](before/overview-light-1440x950.png) · [After](after/overview-light-1440x950.png) | [Before](before/history-light-1440x950.png) · [After](after/history-light-1440x950.png) | [Before](before/archived-light-1440x950.png) · [After](after/archived-light-1440x950.png) |
| 1440x950 dark | [Before](before/overview-dark-1440x950.png) · [After](after/overview-dark-1440x950.png) | [Before](before/history-dark-1440x950.png) · [After](after/history-dark-1440x950.png) | [Before](before/archived-dark-1440x950.png) · [After](after/archived-dark-1440x950.png) |
| 768x1024 light | [Before](before/overview-light-768x1024.png) · [After](after/overview-light-768x1024.png) | [Before](before/history-light-768x1024.png) · [After](after/history-light-768x1024.png) | [Before](before/archived-light-768x1024.png) · [After](after/archived-light-768x1024.png) |
| 768x1024 dark | [Before](before/overview-dark-768x1024.png) · [After](after/overview-dark-768x1024.png) | [Before](before/history-dark-768x1024.png) · [After](after/history-dark-768x1024.png) | [Before](before/archived-dark-768x1024.png) · [After](after/archived-dark-768x1024.png) |
| 390x844 light | [Before](before/overview-light-390x844.png) · [After](after/overview-light-390x844.png) | [Before](before/history-light-390x844.png) · [After](after/history-light-390x844.png) | [Before](before/archived-light-390x844.png) · [After](after/archived-light-390x844.png) |
| 390x844 dark | [Before](before/overview-dark-390x844.png) · [After](after/overview-dark-390x844.png) | [Before](before/history-dark-390x844.png) · [After](after/history-dark-390x844.png) | [Before](before/archived-dark-390x844.png) · [After](after/archived-dark-390x844.png) |

## What the checks established

[Capture and byte checks](capture.mjs) fetched both inline and attachment responses through the authenticated PDF route. Each response matched its ETag. The two documents had different hashes. Each kept its hash across the source swap and a retry on a third quotation.

| Saved reference | SHA-256 in this fixture |
| --- | --- |
| 1448H-0016 | `433a357ab72b10635ecb47fb4d610a03625d2a525b7980b5270f542e45e8d292` |
| 1448H-0016-R1 | `4c516ec8ecb9a188bcffb396ed3ccdc314b497f408c33d2ecec81f6196b5a633` |

[Browser checks](check.mjs) passed in Chromium and WebKit 27.2. Overview and History fit at 320, 390, 768 and 1440 px without horizontal document or article content overflow. Both browsers exposed the selected tab in their accessibility trees. Arrow navigation, Enter and Space on Revision Information, Escape from Sort, oldest-first order and focus return to Overview or PDF status passed. Axe found no violations of the selected WCAG A and AA rules in the current review article at 320 px in either theme after transitions settled. Native VoiceOver, physical devices, the browser's PDF controls and the full staff role matrix remain unverified.

The saved rows showed Quad at RM 7,600 and Double at RM 8,300, the transfer, discount and saved total. The [extra fixture](states.mjs) created a deleted reference, an unlinked legacy quotation and a migrated record with no items or travel snapshots. That last record kept its RM 4,800 total. Invalid IDs triggered the route error fallback on both pages. This checked the presence of Try again, not recovery from a server outage.

[Retry checks](pdf.mjs) injected pending and failed artifact states on a separate option. Retry from the review appeared in another tab's history and survived reload. Quotation, item, family and receipt rows matched the pre-retry dump. [Permission checks](permissions.mjs) delayed a browser response and changed only its PDF provenance to simulate a legacy reconstruction. Actual acceptance through the disposable inquiry handler made the chosen option accepted and its sibling closed. Neither offered Edit in review or a reloaded history tab.

Typecheck and scoped lint passed. Repository lint had 51 warnings in unchanged files and zero errors. All 837 tests and 127 complete-submission checks passed. The separate PDF regression script matched its one-page baseline raster with two embedded images. Its own Convex check is disabled. The issued byte checks above used the local Convex worker.

## Replay in an isolated checkout

1. Copy the six D2 scripts outside the checkout. Start at the base commit above with Node 24 and `pnpm install --frozen-lockfile`. Follow the [disposable guide](../../../../scripts/revision-ui/README.md) through seed. Use a fresh directory under `/private/tmp`, web port 3912 and backend port 14952 with site port 14953. Keep the exported environment for every step.
2. Run [L1 seed](../L1/seed.mjs) with `legacy`, the guide's migration, L1 seed with `options` and [L2 seed](../L2/seed.mjs) once. Copy the D2 scripts to the run directory. There install `npm install --prefix . --no-audit --no-fund --save-exact playwright@1.65.1 axe-core@4.14.1`. Use WebKit build 2388 and set `CHROMIUM_PATH` to the full Chrome for Testing binary from build 1254. The headless shell left the embedded viewer blank. The WebKit inspector uses a private Playwright interface.
3. In the run directory execute `node seed.mjs` once. This [seed](seed.mjs) appends the second revision and archives a standalone family. Start Next in the snapshot as in the guide with `--hostname 127.0.0.1`. Run `node capture.mjs before` from the run directory. Stop that web process.
4. Copy only the files listed by `git diff --name-only 8ad267c7 578b44aa -- src` from the implementation commit into the snapshot at the same paths. Preserve its environment. Run the guide's install command and restart Next. The manifest still identifies the base. Run `node states.mjs` once from the run directory. It temporarily extends the snapshot's control script with an internal mutation for the three synthetic cases and restores the script. Run the guide's install again to remove the extra control. No application query changed.
5. In the run directory run `node capture.mjs after`, `node check.mjs`, `node pdf.mjs` and finally `node permissions.mjs`. Acceptance changes eligibility. Use a fresh run to repeat the full sequence. Stop Next and run the guide's stop command. Cleanup confirmed removal of private state and all three listeners closed.
6. At the implementation commit run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission` and `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"`. Keep all logs, dumps and session files outside the checkout.
