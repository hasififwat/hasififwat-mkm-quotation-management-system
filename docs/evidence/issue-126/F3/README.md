# F3 workspace shell

Staff can see which section they are in when the rail is hidden. On phones, opening the drawer focuses the current destination. Escape returns focus to the toggle. The previous drawer focused Sign Out on entry and lost focus on dismissal.

[Issue #126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) follows the inset workspace from #124. The five destinations, 15 rem rail, page widths, actions and existing detail breadcrumbs stay in place. The header labels the workspace without linking to the sample dashboard. For #99, the sidebar now takes the profile query result directly and keeps its User fallback.

## Matched views

The [before](before) and [after](after) directories contain 44 pairs. The base was `fe1cdf03556eb48c4c6aea2a212e25d14b084a2f`. The tested application was `88a459ffb2a593cb1012724f438c94cd9d406b71`. The next commit adds evidence only.

| View | Before | After |
| --- | --- | --- |
| Desktop Clients | [Light](before/clients-collapsed-light-1440x950.png) | [Light](after/clients-collapsed-light-1440x950.png) |
| Tablet Quotations | [Dark](before/quotations-expanded-dark-768x1024.png) | [Dark](after/quotations-expanded-dark-768x1024.png) |
| Phone package breadcrumb | [Light](before/package-create-light-390x844.png) | [Light](after/package-create-light-390x844.png) |
| Phone drawer | [Light](before/drawer-light-390x844.png) / [Dark](before/drawer-dark-390x844.png) | [Light](after/drawer-light-390x844.png) / [Dark](after/drawer-dark-390x844.png) |

Both themes cover 1440×950, 768×1024 and 390×844 at 1×. Each includes Clients and Quotations collapsed and expanded, quotation creation and editing, and package creation. The two additional pairs show the phone drawer. The synthetic profile email is masked. No document overflow occurred. Tables still scroll internally.

A Pillow RGB comparison excluded the first 240 columns and 74 rows on desktop and tablet, and the first 56 rows on phones. Of 42 closed-drawer pairs, 41 matched exactly in this region. The dark expanded tablet quotation differed by one level in two channels at one pixel. The drawer pairs show the new close control and focus target.

## Verification and replay

1. Follow [F1 replay](../F1/README.md) through migration on the base. Use one [disposable backend](../../../../scripts/revision-ui/README.md) for both passes. This run used Node 24, Next dev on loopback port 3863, SQLite on 14863 and 14864, Playwright 1.62.1 and Chromium 158.0.8127.18.
2. Copy [shell.mjs](shell.mjs) and [capture.mjs](../F1/capture.mjs) to the run directory. Run `node capture.mjs && mv screens before && node shell.mjs before` there. The original drawer had zero visible close buttons and failed focus return in both themes.
3. Stop Next. Refresh the snapshot with the application commit's four changed files. Compare each file with the checkout, reinstall fixture controls and restart Next. The manifest keeps the base SHA. No additional fixture routes or backend changes were needed.
4. Run `node capture.mjs && mv screens after && node shell.mjs after && node shell.mjs verify`. The shell capture waits for the package form before taking the screenshot. The checks passed for the profile, five destinations, nested routes, the Sync Packages highlight, breadcrumb links, both list create actions, desktop collapse and keyboard reopen. Drawer checks covered initial focus, Shift+Tab wrapping, Escape, Close, outside click, same and different destinations, focus return and resizing across 768 px. Sidebar sign-out led to login. Fresh requests for protected routes in all five route families redirected to login.
5. Stop Next and run the fixture stop command. Cleanup removed private state and all three listeners stopped.

Lint passed with 56 existing warnings. Typecheck and all 837 tests passed. The F1 empty searches, invalid cursor and missing client checks also passed. This run used a populated synthetic profile. It did not simulate a missing profile, test other browsers or generate PDFs. No business records changed during browser verification. F4 depends on F3 merging.
