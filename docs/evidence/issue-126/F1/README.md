# F1 baseline for [#126](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/issues/126)

The [design contract](../../../../DESIGN.md) describes the Next.js workspace. These are first-viewport captures of the running application on 12 December 2026. The base and tested application commit were both [0091e415](https://github.com/hasififwat/hasififwat-mkm-quotation-management-system/commit/0091e415f3e97dba7d2a0288593c5af35af4329c). F1 adds only the contract, this record, the [capture script](capture.mjs), and PNGs.

| State | 1440×950 | 768×1024 | 390×844 |
| --- | --- | --- | --- |
| Clients closed | [light](screens/clients-collapsed-light-1440x950.png) · [dark](screens/clients-collapsed-dark-1440x950.png) | [light](screens/clients-collapsed-light-768x1024.png) · [dark](screens/clients-collapsed-dark-768x1024.png) | [light](screens/clients-collapsed-light-390x844.png) · [dark](screens/clients-collapsed-dark-390x844.png) |
| Clients open | [light](screens/clients-expanded-light-1440x950.png) · [dark](screens/clients-expanded-dark-1440x950.png) | [light](screens/clients-expanded-light-768x1024.png) · [dark](screens/clients-expanded-dark-768x1024.png) | [light](screens/clients-expanded-light-390x844.png) · [dark](screens/clients-expanded-dark-390x844.png) |
| Quotations closed | [light](screens/quotations-collapsed-light-1440x950.png) · [dark](screens/quotations-collapsed-dark-1440x950.png) | [light](screens/quotations-collapsed-light-768x1024.png) · [dark](screens/quotations-collapsed-dark-768x1024.png) | [light](screens/quotations-collapsed-light-390x844.png) · [dark](screens/quotations-collapsed-dark-390x844.png) |
| Quotations open | [light](screens/quotations-expanded-light-1440x950.png) · [dark](screens/quotations-expanded-dark-1440x950.png) | [light](screens/quotations-expanded-light-768x1024.png) · [dark](screens/quotations-expanded-dark-768x1024.png) | [light](screens/quotations-expanded-light-390x844.png) · [dark](screens/quotations-expanded-dark-390x844.png) |
| Create with client | [light](screens/builder-create-light-1440x950.png) · [dark](screens/builder-create-dark-1440x950.png) | [light](screens/builder-create-light-768x1024.png) · [dark](screens/builder-create-dark-768x1024.png) | [light](screens/builder-create-light-390x844.png) · [dark](screens/builder-create-dark-390x844.png) |
| Edit saved package | [light](screens/builder-package-light-1440x950.png) · [dark](screens/builder-package-dark-1440x950.png) | [light](screens/builder-package-light-768x1024.png) · [dark](screens/builder-package-dark-768x1024.png) | [light](screens/builder-package-light-390x844.png) · [dark](screens/builder-package-dark-390x844.png) |

## What the images show

The disposable seed produced one client, one package, and standalone draft 1448H-0001. Four Quad passengers at RM 1,200 each plus RM 400 for transfers less RM 200 discount total RM 5,000. The seed read that amount back before the local migration. The client expansion and quotation listing showed the same amount after migration and fresh navigation. The editor retained four passengers and RM 1,200. No browser save, archive, or import ran.

The supplied before images reconstruct controls. The after images show prototypes. Both HTML references were inspected, including theme switching and closing and reopening both Expanded lists. Q-1048 and Q-1042 in the concept have equal totals and different allocations. The local fixture tests one allocation. It does not exercise duplicate comparison, inquiry options, multiple rows, pagination, or different staff roles.

At narrow widths the tables scroll internally. The phone screenshots omit some right-hand columns and the lower builder actions. All 36 document widths matched the viewport. Enter opened each focused disclosure and the label changed to Collapse. The client table exposed a busy state before the record appeared. Both searches returned empty results for `absent`. An invalid client cursor produced **Unable to load clients**. Advancing without a client showed **Client is required**. These last four checks ran at 390 px in dark mode.

Inter loaded in Chromium. Relative luminance of the opaque CSS pairs gave the following contrast ratios. These exclude transparency, hover, and status combinations.

| Text or indicator against fill | Light | Dark |
| --- | ---: | ---: |
| Primary foreground on primary | 8.09:1 | 6.21:1 |
| Muted foreground on card | 6.75:1 | 7.63:1 |
| Ring on workspace | 13.82:1 | 10.59:1 |

## Repeat the capture

1. Use Node 24, the branch lockfile, and pnpm 11.20.0. Follow [the local fixture guide](../../../../scripts/revision-ui/README.md) through seed and **migrate** in a fresh external directory. Check that the manifest records the intended commit. The fixture uses a private local SQLite backend and generated signing keys. Avoid shared deployments.
2. Start the manifest's source copy in another terminal with `node node_modules/next/dist/bin/next dev --turbopack --hostname 127.0.0.1 --port "$REVISION_UI_WEB_PORT"`. Use the same exported web port in both terminals. Only use the port you own.
3. From the repository root, run the following commands. The browser dependency stays in the disposable directory. The recorded run used Playwright 1.62.1 and an installed Chromium headless shell 158.0.8127.18 via `CHROMIUM_PATH`. For a fresh Playwright browser, omit that variable and run the install line.

```sh
cp docs/evidence/issue-126/F1/capture.mjs "$REVISION_UI_RUN_DIR/"
cd "$REVISION_UI_RUN_DIR"
npm install --prefix . --no-audit --no-fund playwright@1.62.1
node_modules/.bin/playwright install chromium
node capture.mjs
```

4. Inspect only `screens/` before copying approved PNGs. Each capture starts at the page top at 1×, en-US, Asia/Kuala_Lumpur. The script masks the fixture email, hides Next.js developer chrome, and disables animations during capture. A fresh run may have different dates and references. For matched comparisons keep the fixture and use the guide's source refresh procedure. Move the first screens directory aside before replay. The script refuses to overwrite it.
5. Stop the owned web server. From the repository root run `node scripts/revision-ui/control-fixture.mjs stop` with the same run directory exported. Confirm cleanup even after a failed run. For F1 the helper confirmed removal of private state and all three ports closed.

## Checks and dependencies

- `pnpm lint` passed with 56 warnings in unchanged files. `pnpm typecheck` passed. `pnpm test` passed 837 tests. The separate `pnpm test:complete-submission` run passed 127 tests.
- `pnpm test:quotation-pdf` matched the browser raster baseline. The check reports `convexRuntimeVerified: false`. No PDF code changed.
- F2 can start after F1 merges. Check first paint against #98 and shared components against #124. F3 also covers #99. L1 must still test fast typing and filter changes against #97. R1 reviews the pilot before propagation.
- Keep #96 with B2 and #105 with D3. Verify shipped protections before changing behavior. #104 addressed #103, #106 addressed #105, and #119 addressed #118. For O1 through O3 check #11, #95, and #94 alongside #108 for #107, #115 for #113, and #117 for #116. O4 also overlaps #109. An open issue alone does not establish a gap.
