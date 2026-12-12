# MKM quotation workspace

Staff need to recognize a saved quotation, inspect its allocation, and know whether an action creates a revision. Two quotes can have the same total and different rooms. Keep the reference, client, status, and saved amount together. Keep preview separate from edit and require confirmation for archive.

This is the F1 contract for [#126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126) on `migration/nextjs-upgrade`. The [baseline and replay instructions](docs/evidence/issue-126/F1/README.md) show what shipped. Later proposals have ticket IDs below.

## Color and depth

[globals.css](src/app/globals.css) owns both palettes. Use the semantic utilities and their paired foregrounds. The rail shares the canvas. A single inset workspace holds the content. In light mode, cards and overlays share a fill, so their shadows distinguish them.

| Level and role | CSS token | Light | Dark | Shadow |
| --- | --- | --- | --- | --- |
| L0 canvas and rail | `--background`, `--sidebar` | #edf2f5 | #0d141b | None |
| L1 workspace | `--surface` | #f8fafb | #131d26 | `--shadow-workspace` on desktop |
| L2 panels and tables | `--card` | #ffffff | #1a2733 | `--shadow-card` |
| L3 controls and rows | `--surface-raised`, `--surface-hover` | #f2f6f8, #e8eff4 | #21313f, #283a4a | `--shadow-raised` where needed |
| L4 dialogs and menus | `--popover` | #ffffff | #243544 | `--shadow-popover` |

| Role | Light | Dark |
| --- | --- | --- |
| Cobalt primary fill and text on fill | #253ad0, #ffffff | #7396ff, #0e183b |
| Foreground and muted foreground | #17252e, #4b5e6b | #e8eff3, #aabac5 |
| Border and input boundary | #d8e1e7, #7a8c99 | #2a3c4a, #687f8e |
| Destructive fill or error text, and text on fill | #b4232c, #ffffff | #ffaaa9, #380d14 |
| Focus ring | #131d73 | #b5ccff |
| Active accent and text | #e8ebff, #253ad0 | #26385e, #c4d4ff |

Reserve primary for the main action. Use accent for the active destination. The warm secondary fill is an ordinary control color. Use destructive for errors and destructive actions. Name each status in text. A colored dot alone cannot distinguish an accepted option from a closed one.

The [root layout](src/app/layout.tsx) applies the saved light or dark theme before paint. Missing, invalid, or inaccessible storage falls back to the system preference. [ThemeProvider](src/features/theme/provider/ThemeProvider.tsx) reads the root class and renders children immediately. The toggle and notifications follow the same theme. See [F2 verification](docs/evidence/issue-126/F2/README.md).

## Type, spacing, and focus

- [Root layout](src/app/layout.tsx) loads Latin Inter through `next/font` and `--font-inter` with a system fallback. Page titles use bold, tight 20 px text at small widths and 24 px from `md`. Descriptions move from 12 to 14 px. Tables and buttons use 14 px. Inputs start at 16 px and use 14 px from `md`. Use tabular figures for comparable counts and amounts.
- Use the 4 px spacing scale. Allow 8 to 12 px between controls, 16 px inside toolbars, and 16 to 24 px between list sections. Default buttons and inputs are 36 px high. Keep long labels and actions reachable when they wrap.
- At a 16 px root, `--radius` is 10 px. Small, medium, large, XL, and 2XL radii are 6, 8, 10, 14, and 18 px. Controls use medium, cards and dialogs XL, and the desktop workspace 2XL.
- The default keyboard outline is 2 px with a 2 px offset. Shared inputs use a 3 px focus ring at 75% opacity. Invalid fields keep their destructive border inside the ring. Preserve visible focus inside scroll containers. Give icon buttons accessible names. Expansion buttons expose `aria-expanded` and keep focus when details open. Check Enter and Space, dismissal, and focus return for overlays.
- Reuse [shared controls](src/components/ui) for buttons, fields, inputs, selects, badges, cards, dialogs, popovers, menus, sheets, and skeletons. Keep loading, zero results, validation, and read failure distinct. An unavailable total must never display as zero.

## Responsive layout

[SidebarLayout](src/layout/SidebarLayout.tsx) uses a 15 rem rail and selects the longest matching path segment. At 768 px and above, [SidebarInset](src/components/ui/sidebar.tsx) has a 10 px outer inset on the top, right, and bottom. Below that width the rail becomes a drawer. The sticky header grows from 56 to 64 px at 768 px. The [protected layout](src/app/(protected)/layout.tsx) mirrors the shell while authentication resolves.

| Current layout | Width and behavior |
| --- | --- |
| Clients | [ListPageLayout](src/components/ui/list-page-layout.tsx) uses 8 px side margins, 16 px from 640 px, then centered 740 px at 1024 px and 1000 px at 1280 px. |
| Quotations and packages | Both listings pair `workspace-page` with `max-w-7xl` for an 80 rem cap. Horizontal padding grows from 16 to 24 to 32 px at 640 and 1024 px. Vertical padding grows from 24 to 32 px at 1024 px. |
| Both lists | Page actions stack below 768 px. [TableToolbar](src/components/ui/table-toolbar.tsx) switches to a row at 32 rem of **container** width. Narrow tables scroll inside their own wrapper. Some columns sit outside the first phone viewport. |
| Builder | Maximum width is 56 rem. Step labels appear at 1024 px. Catalog room cards use one column, two from 640 px, and three from 768 px. |

## Routes and actions on the base branch

[Page routes](src/app) and [access checks](src/proxy.ts) determine what staff can open. The sidebar links to Packages, Quotations, Clients, Sync Packages, and Flight Audit. The sidebar shows the profile and sign-out action. The sticky header contains the theme toggle. The shell supplies package editor breadcrumbs. Detail pages also own local navigation.

| Route | Actions and conditions to preserve |
| --- | --- |
| `/`, `/sign-up`, `/logout`, unmatched paths | Login leads to Packages. Account creation requires an administrator even though the form is reachable. Sidebar sign-out clears auth. The logout route only redirects. The 404 links home. |
| `/dashboard` | Sample metrics remain outside the menu until O5. |
| `/clients` | Search by name or phone, filter by multiple agents, inspect counts and dates, expand history, preview, edit eligible quotes, open a profile, or create a client. |
| `/clients/create`, `/clients/[cid]` | Create a client, inspect the timeline, compare options, accept a specific saved option, close an option or inquiry, undo where eligible, inspect history, or start a quote. |
| `/quotations` | Current and Archived tabs, history via `visibility=history`, reference, client or package search, `package_id`, sort, field chooser, cursor paging, expansion, stale warnings, profile, preview, history, create, eligible edit and confirmed archive. |
| `/quotations/create`, `/quotations/edit/[qid]` | Optional `client_id` on create, inline client creation, PIC, branch, notes, inquiry destination, package, flight, rooms, add-ons, discounts, previous, next, cancel, and save. Preserve locked clients and revision eligibility. |
| `/quotations/review/[qid]`, `/quotations/[qid]/history` | Review saved items, total, issued PDF, inquiry, and revisions. Family history opens the history tab. Legacy records retain their saved review path. |
| `/quotations/duplicates` | Inspect eligible candidates and explicitly confirm or cancel cleanup. Never archive automatically. |
| `/packages`, `/packages/create`, `/packages/edit/[pid]` | Search, sort, group by season, publish, unpublish, archive, and edit availability, rooms, rates, and flights. The editor is the detail surface. |
| `/packages/create-from-schedule`, `/packages/sync`, `/packages/stats` | Create from a schedule, review price and flight imports before apply, or follow package counts to filtered current and historical quotes. |
| `/flights`, `/flights/audit` | Flights currently says **Travel Packages** and previews CSV locally. Audit searches persisted schedules by season and source. L4 owns the heading. |

### Data and interaction boundaries

[Clients](src/features/clients/ClientsListingPage.tsx) debounces `q` for 400 ms and accepts repeated `pic` values. Filtered pages use offsets. Unfiltered pages use cursors. A query change closes the single expanded client. The inquiry comparison work in #111 keeps inquiry options separate from [standalone quotations](src/features/clients/ClientExpandedQuotations.tsx). An inquiry error must leave available history visible.

[Quotations](src/app/(protected)/quotations/page.tsx) resets filters on tab links. Cursor Previous relies on browser history. The [table](src/features/quotation/components/QuotationTable/data-table.tsx) allows multiple open rows. [Details](src/features/quotation/components/QuotationTable/QuotationExpandedRow.tsx) prefer the saved flight snapshot and load adjustments separately. Rooms and a repeated total are L2 work. Current standalone quotes can be archived after confirmation. Editing an inquiry option depends on its active state and revision permissions.

[QuotationBuilder](src/features/quotation/QuotationBuilder.tsx) uses three steps. Creation saves on the final step. Editing can save earlier. In revision mode each intentional save creates a draft revision. Keep saved prices, notes, historical PDFs, review gates, and uncertain-save recovery intact. The ordinary package selector clears rooms and flight on selection. B3 must test same-ID selection and cancellation separately. [SavedRevisionReview](src/features/quotation/components/SavedRevisionReview.tsx) reads saved values. Prototype calculations must stay out of this path.

## Review order and evidence

[The earlier review](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/101) landed in #102. The [elevation work](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/124) landed in #125 and supersedes the earlier floating shell. #120, #121, and #122 already cover expansion layout and client recovery. Keep these implementations as the starting point.

F2 follows merged F1. F3 follows F2, then F4, L1, and R1 in order. O4 also becomes eligible after F2. R1 records accepted patterns here before reuse. The Expanded prototype proposes phone cards and one open row per list. The earlier Workspace prototype proposes Overview and a live builder summary. These are design references. Keep workflow changes such as W1 separate from visual work.

For each change, pair before and after PNGs by route, state, fixture, theme, viewport, scroll position, and keyboard focus. Use 1440×950, 768×1024, and 390×844 at 1× in light and dark. Include both expansion states. Record the tested commit, browser, data setup, exceptions, and relevant checks. Mask account details before capture. Exclude customer data, credentials, and session files. Verify writes in a second view and after reload.
