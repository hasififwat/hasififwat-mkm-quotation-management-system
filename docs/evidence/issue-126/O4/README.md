# O4 authentication and fallback

Staff can sign in beside a sample quotation. On phones the form comes before the demo. The sign-up form now explains who can create accounts. A missing page links home. The logout route shows a brief return message while the existing redirect runs.

[Before](before) uses F2 at `fe1cdf03556eb48c4c6aea2a212e25d14b084a2f`. [After](after) uses `ba04b686fd6e1439b62bc0cc2a9f7eb8432f3426`. The nine changed source files matched the refreshed snapshot byte for byte.

## Overlap

[PR #110](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/pull/110) was open and conflicted at `d1460442498f01617bfd5d3d216e4af9c7fb7b7c`. O4 takes its page layout and fictional demo directly from that commit, adapts the CSS to F2 and retains the current handlers, disabled controls and Login label. The sample stays separate from real quotations. O4 supersedes the visual work for #109 if merged. A separate merge of #110 would reintroduce conflicting form changes. Its verification skill edits and alternative submit state are outside O4. No change was made to that PR or checkout.

## Paired captures

Each directory has 32 PNGs. Match by file name for login, registration, logout and 404 in light and dark at 1440×950, 768×1024, 390×844 and 320×568. All pairs have matching dimensions. Captures start at the top with no focused input and reduced motion. The Next dev indicator is hidden. Logout alone blocks external JavaScript to hold the pre-redirect state. The normal redirect ran separately with JavaScript enabled.

| State | Before | After |
| --- | --- | --- |
| Desktop login | [Light](before/login-light-1440.png) | [Light](after/login-light-1440.png) |
| Short phone login | [Dark](before/login-dark-320.png) | [Dark](after/login-dark-320.png) |
| Phone registration | [Dark](before/registration-dark-390.png) | [Dark](after/registration-dark-390.png) |
| Tablet fallback | [Light](before/404-light-768.png) | [Light](after/404-light-768.png) |
| Redirect | [Dark](before/logout-dark-390.png) | [Dark](after/logout-dark-390.png) |

## Replay and results

Use Node 24, Playwright 1.62.1 and Chromium 159.0.8154.6. Follow the [isolated fixture instructions](../../../../scripts/revision-ui/README.md) through seed. Use ports 14874 and 14875 with web port 3874. Run Next dev from the snapshot and use localhost for the browser. Next dev blocked HMR on the numeric loopback host. Copy the scripts here to the external run directory with Playwright available. Set CHROMIUM_PATH if needed.

1. Run `node capture.mjs before` and `node auth.mjs`. Stop the owned web server. Refresh changed source files, reinstall the fixture controls and restart. Run `node capture.mjs after`, `node auth.mjs` and `node demo.mjs`. Both passes used the same synthetic account and SQLite database. No horizontal document overflow occurred. The full Login button fit at 320×568. Keyboard step selection, autoplay, pause and reduced motion passed.
2. Both passes verified keyboard focus, empty and malformed email, invalid credentials, successful login to Packages, reload, sidebar sign-out and subsequent protected redirect. Visiting logout directly preserved the session. Anonymous logout and the 404 home link returned to login. A separate 320 px check in both themes observed the disabled pending button during the real auth request and the invalid credentials message without horizontal overflow.
3. Both passes rejected missing name, short password, mismatch, anonymous creation and non-admin creation. After these checks only, the seeded user's ID was set as MKM_ACCOUNT_ADMIN_USER_IDS on the disposable backend. The administrator created a second synthetic agent with no unit. The form reset and the new agent reached Packages in a fresh context and after reload. This final write check is separate from auth.mjs.
4. For #98, replay [F2 paint](../F2/paint.mjs) with localhost substituted for the numeric host. With external scripts blocked, login and the correct icon appeared for each system theme with missing, opposite and invalid saved preferences. Toggle and reload passed without hydration errors.
5. Stop the owned web server and run fixture cleanup. The helper confirmed private state removal. All three listeners stopped.

Typecheck and 837 tests passed. Lint reported zero errors and the same 56 warnings as F2. Browser checks used Chromium dev mode only. No pricing, PDF, protected layout, access policy or shared theme code changed.
