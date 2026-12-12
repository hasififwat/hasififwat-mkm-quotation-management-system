# Clients pilot for #126 L1

Staff can read saved totals, dates and status on a phone without scrolling sideways. The first client has two active options for RM 3,600 and RM 2,400, followed by a standalone draft for RM 4,800. Narrow screens fit fewer clients at once. The 390 px capture shows the first option. Scroll down to see the rest.

The base was `53e1079806ccd72cc863a7db6b6c53509276daa8` on `migration/nextjs-upgrade`, including F4 #131. The browser replay isolated [#97](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/97) at `647aa8a3afa305bb2194aa3e064188daa247547e`. The tested application was `0b50bd7dae4214cedd3174181b2ba600619d024d`. The final commit adds evidence only.

## Matched views for R1

[Before](before) and [after](after) use the same SQLite data, theme, first viewport and keyboard focus on Aina Sample's disclosure. Chromium ran at 1× with en-US and Asia/Kuala_Lumpur. The script hides the Next development indicator and masks the account email. Both interactive HTML references and the supplied desktop and phone comparisons informed the layout. These captures show the actual app.

| View | Light | Dark |
| --- | --- | --- |
| 1440x950 collapsed | [Before](before/clients-collapsed-light-1440x950.png) · [After](after/clients-collapsed-light-1440x950.png) | [Before](before/clients-collapsed-dark-1440x950.png) · [After](after/clients-collapsed-dark-1440x950.png) |
| 1440x950 expanded | [Before](before/clients-expanded-light-1440x950.png) · [After](after/clients-expanded-light-1440x950.png) | [Before](before/clients-expanded-dark-1440x950.png) · [After](after/clients-expanded-dark-1440x950.png) |
| 768x1024 collapsed | [Before](before/clients-collapsed-light-768x1024.png) · [After](after/clients-collapsed-light-768x1024.png) | [Before](before/clients-collapsed-dark-768x1024.png) · [After](after/clients-collapsed-dark-768x1024.png) |
| 768x1024 expanded | [Before](before/clients-expanded-light-768x1024.png) · [After](after/clients-expanded-light-768x1024.png) | [Before](before/clients-expanded-dark-768x1024.png) · [After](after/clients-expanded-dark-768x1024.png) |
| 390x844 collapsed | [Before](before/clients-collapsed-light-390x844.png) · [After](after/clients-collapsed-light-390x844.png) | [Before](before/clients-collapsed-dark-390x844.png) · [After](after/clients-collapsed-dark-390x844.png) |
| 390x844 expanded | [Before](before/clients-expanded-light-390x844.png) · [After](after/clients-expanded-light-390x844.png) | [Before](before/clients-expanded-dark-390x844.png) · [After](after/clients-expanded-dark-390x844.png) |

[ClientsListingPage](../../../../src/features/clients/ClientsListingPage.tsx) keeps a single table and one disclosure per client. At 42 rem of directory width it shows six columns. Below that, each row forms a card with visible labels. The tablet rail leaves room for four fields across and the phone has two. Keeping the same elements across sizes preserves focus and avoids duplicate inquiry requests and IDs. [ClientInquiryPreview](../../../../src/features/clients/InquiryComparison.tsx) labels the standalone group. [ClientExpandedQuotations](../../../../src/features/clients/ClientExpandedQuotations.tsx) reflows the existing saved fields and actions. No changes to the profile, other listings, data access, permissions or W1 shortcuts.

## What the replay showed

On the base, rapid typing followed by Agent A kept the filter. Adding Agent B and reloading kept both filters and the search term Sample. Typing Idris and immediately going Back removed Agent B, then the pending timer pushed Idris over Sample. The committed search term had stayed the same across the two history entries, so the draft survived. Back across different search terms already worked.

The fix restores the draft from the destination URL on browser history traversal. A listener tied to the timer failed in a first trial because the router removed it as the query changed. The mounted listener passed both Back cases. Selecting an agent while typing still preserves the draft. Phone search found just Idris.

- The unfiltered cursor returned four clients on page two. Previous returned to the first ten. Filtering by Sample returned 13 clients. Next used offset 10 and Previous removed it.
- Enter and Space toggled the focused disclosure. Opening Idris closed Aina. Nur showed the empty history action. A filter change closed the panel. Escape returned focus to Agent. The profile, saved review and authorized editor opened. All three preview and edit destinations matched their record IDs. No browser saves ran.
- At widths 320, 360, 390, 480, 640, 704, 768, 900, 1024 and 1280, the expanded directory had six column headers, ten row headers and unique IDs. The replay checked document and directory overflow, including the long unbroken name and phone. The paired captures also checked widths up to 1440. The opaque profile link, muted label and focus ring against the expanded row gave light contrast ratios of 6.84, 5.71 and 12.24 to one. Dark ratios were 7.85, 5.82 and 7.21 to one. These use relative luminance from the CSS tokens and exclude translucent states.
- Holding local WebSocket responses exposed the busy table. Releasing them showed zero matches. An invalid cursor gave a read alert and an unavailable total. A separate run injected an invalid client ID only into the outgoing inquiry subscription. The actual query failed and the standalone preview and amount remained.
- `pnpm lint` passed with 56 warnings in unchanged files. `pnpm typecheck`, `pnpm test` (837 tests) and `node --test scripts/client-inquiry-preview.test.mjs` (16 tests) passed. The latter covers closed and read-only options. The browser used one synthetic staff account. No screen reader, second browser, physical phone, production build or full role matrix ran. R1 owns visual acceptance.

## Replay

1. Keep [seed.mjs](seed.mjs) and [clients.mjs](clients.mjs) available outside the base checkout. Use Node 24 and `pnpm install --frozen-lockfile`. Follow the [local guide](../../../../scripts/revision-ui/README.md) through seed on the base, before migration. Use fresh loopback ports. This run used 14891, 14892 and web 3891.
2. Run `node /path/to/seed.mjs legacy`, then `node scripts/revision-ui/control-fixture.mjs migrate`, then `node /path/to/seed.mjs options`. The scripts use public handlers on the owned snapshot. They add 13 clients to the initial record, two agents, 12 standalone quotes and two options. Use a fresh fixture for each new pair of runs.
3. Start Next in the snapshot and follow [F1 browser setup](../F1/README.md) with Playwright 1.62.1. This run used Chromium 159.0.8154.6 via CHROMIUM_PATH. Copy clients.mjs into the run directory. Run `node clients.mjs before` there. The base logs the stale draft without failing the capture.
4. Stop Next. Copy the three application files linked above from the tested commit into the same snapshot at their original paths. Compare the copies with the checkout, reinstall the fixture controls and restart Next. The manifest retains the base SHA. No fixture-only application or backend edits are required.
5. In the run directory execute `node clients.mjs after` and `node clients.mjs failure`. Use `node clients.mjs check` for interaction checks without screenshots. Capture mode requires a fresh output folder. Inspect the PNGs before copying them.
6. Stop the owned Next process and run `node scripts/revision-ui/control-fixture.mjs stop` from the checkout. Cleanup confirmed removal of private state and all three listeners closed.
