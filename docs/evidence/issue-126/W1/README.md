# W1 listing workflows

Staff can start a quotation for a client from a collapsed row. The builder opens with that client selected. Duplicates opens the existing review route. Neither shortcut saves or archives a record.

The [#126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) base is `8ad267c7b3964f0206990135e616cc9a10286449` on `migration/nextjs-upgrade`, including L1 #132 and L2 #136. I compared all eight changed app and Convex files in the running snapshot with tested commit `3a8bb359af1a6990f557ff1134e72057b0a4356e`. L3 #137 reached the target during verification and changed separate Package files.

## What changed

Opening a shared page-two link from Packages and choosing Previous used to reopen Packages on both lists. The queries now return the cursor immediately before the preceding page, using the same sorted rows as Next. A null cursor means page one. Filtered Clients still use offsets. First page removes the position even when a malformed cursor prevents the list from loading. Live records can move between reads.

Quotations filters before pagination. A linked option can show Active even when its saved quotation says Draft. The query uses the same inquiry state for filtering and display. This costs extra family and inquiry reads when staff filter by status. Package choices reuse the catalog read and include the year. Current, Archived and History retain search, status, package_id and sort. The existing package statistics URLs still work.

During a #97 replay, a pending search overwrote an agent selection while the route was changing. The two listings now update filters synchronously through browser history. The timer reads the latest URL. Back restores the previous draft. A wider toolbar breakpoint keeps search usable when the rail and First page compete for space.

## Matched views

[Before](before) and [after](after) contain 24 PNG pairs at 1× in Chromium 159.0.8154.6. Each pair uses the same disposable data, viewport, theme, top scroll position and keyboard focus on the first disclosure. Account emails are masked. All 24 dimensions matched. The phone toolbar takes more vertical space. The first status and amount remain visible.

| View | Clients closed | Clients open | Quotations closed | Quotations open |
| --- | --- | --- | --- | --- |
| 1440x950 light | [Before](before/clients-collapsed-light-1440x950.png) · [After](after/clients-collapsed-light-1440x950.png) | [Before](before/clients-expanded-light-1440x950.png) · [After](after/clients-expanded-light-1440x950.png) | [Before](before/collapsed-light-1440x950.png) · [After](after/collapsed-light-1440x950.png) | [Before](before/expanded-light-1440x950.png) · [After](after/expanded-light-1440x950.png) |
| 1440x950 dark | [Before](before/clients-collapsed-dark-1440x950.png) · [After](after/clients-collapsed-dark-1440x950.png) | [Before](before/clients-expanded-dark-1440x950.png) · [After](after/clients-expanded-dark-1440x950.png) | [Before](before/collapsed-dark-1440x950.png) · [After](after/collapsed-dark-1440x950.png) | [Before](before/expanded-dark-1440x950.png) · [After](after/expanded-dark-1440x950.png) |
| 768x1024 light | [Before](before/clients-collapsed-light-768x1024.png) · [After](after/clients-collapsed-light-768x1024.png) | [Before](before/clients-expanded-light-768x1024.png) · [After](after/clients-expanded-light-768x1024.png) | [Before](before/collapsed-light-768x1024.png) · [After](after/collapsed-light-768x1024.png) | [Before](before/expanded-light-768x1024.png) · [After](after/expanded-light-768x1024.png) |
| 768x1024 dark | [Before](before/clients-collapsed-dark-768x1024.png) · [After](after/clients-collapsed-dark-768x1024.png) | [Before](before/clients-expanded-dark-768x1024.png) · [After](after/clients-expanded-dark-768x1024.png) | [Before](before/collapsed-dark-768x1024.png) · [After](after/collapsed-dark-768x1024.png) | [Before](before/expanded-dark-768x1024.png) · [After](after/expanded-dark-768x1024.png) |
| 390x844 light | [Before](before/clients-collapsed-light-390x844.png) · [After](after/clients-collapsed-light-390x844.png) | [Before](before/clients-expanded-light-390x844.png) · [After](after/clients-expanded-light-390x844.png) | [Before](before/collapsed-light-390x844.png) · [After](after/collapsed-light-390x844.png) | [Before](before/expanded-light-390x844.png) · [After](after/expanded-light-390x844.png) |
| 390x844 dark | [Before](before/clients-collapsed-dark-390x844.png) · [After](after/clients-collapsed-dark-390x844.png) | [Before](before/clients-expanded-dark-390x844.png) · [After](after/clients-expanded-dark-390x844.png) | [Before](before/collapsed-dark-390x844.png) · [After](after/collapsed-dark-390x844.png) | [Before](before/expanded-dark-390x844.png) · [After](after/expanded-dark-390x844.png) |

## Verification

[Workflow checks](workflows.mjs) passed in Chromium and WebKit 27.2. Socket responses were held for the 320 px initial skeleton. Direct links, reload, Previous, Back, First page and invalid cursor recovery stayed within the list. A package with 13 drafts returned ten then three. Switching tabs removed the cursor. Filtering for Active returned two options in that package. Clearing the package during search returned all four active options for Aina. Search stayed at least 180 px wide at the intermediate widths in the replay.

The [L1 checks](../L1/clients.mjs) covered rapid agent changes, phone search, filtered offsets, focus return, failed inquiries and standalone history. The [R1](../R1/review.mjs) and [L2](../L2/check.mjs) inspectors verified table roles, headings, keyboard traversal and expansion in both engines. Chromium used Tab and WebKit used Option+Tab. Native VoiceOver announcements and physical devices remain unverified.

Anonymous calls to both paginated queries and duplicate lookup failed authentication on the disposable backend. The [L2 flow](../L2/flow.mjs) checked linked actions, fields, stale and missing values, and read failures. The failure and missing-data cases used browser message edits only. Cancel kept a standalone family current. Confirmation moved it to Archived in a second tab and the record survived reload. The original replay timed out reading a menu after the write. The [follow-up](archived.mjs) waited for the destination URL and checked both menus before and after reload in both engines. Archived and History retained the reference filter and offered family history without Edit or Archive. No builder save or duplicate cleanup ran. Browser coverage used one signed-in staff profile.

All 838 tests and 127 complete-submission checks passed. Typecheck passed. Lint returned zero errors and 51 warnings. The PDF browser raster matched with one page and two embedded images. The PDF script did not run the Convex worker.

## Replay

1. Keep this evidence directory and its sibling scripts available outside the checkout. With Node 24 on the base commit, run `pnpm install --frozen-lockfile`. Follow the [disposable runtime guide](../../../../scripts/revision-ui/README.md) through seed. Use a fresh external run directory and free ports. This run used 3931 for Next and 14962 and 14963 for Convex.
2. Run [L1 seed](../L1/seed.mjs) with `legacy`, run the guide's migrate command, run L1 seed with `options`, then [L2 seed](../L2/seed.mjs) once. This creates 14 clients and 17 quotations. Start Next in the snapshot with the guide's command and `--hostname 127.0.0.1`.
3. Copy L1 clients.mjs, R1 review.mjs, L2 capture.mjs, check.mjs and flow.mjs, and W1 workflows.mjs, archived.mjs and fixture.patch into the run directory. From there run `patch -p0 < fixture.patch`. This adapts the L1 and R1 counts and keyboard order to the combined fixture. Install `npm install --prefix . --no-audit --no-fund playwright@1.65.1` and its matching Chromium and WebKit builds. The WebKit inspector uses Playwright's private session API.
4. Run `node capture.mjs before` then `node clients.mjs before`. Stop the owned Next process. Copy the files listed by `git diff --name-only 8ad267c7 3a8bb359 -- src convex` from the tested commit into the snapshot at their original paths. Run the guide's install command and restart Next. The manifest still names the base. Only the guide's fixture controls were installed.
5. Run `node capture.mjs after`, `node clients.mjs after`, `node clients.mjs failure`, `node review.mjs`, `node check.mjs` and `node workflows.mjs`. Run `node flow.mjs --archive` last, then `node archived.mjs` on the archived fixture. Another write replay requires a fresh fixture.
6. Stop Next and run the guide's stop command. Cleanup removed the private fixture and all three ports closed. In the tested checkout run `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:complete-submission` and `pnpm test:quotation-pdf "$REVISION_UI_RUN_DIR/pdf"`.
