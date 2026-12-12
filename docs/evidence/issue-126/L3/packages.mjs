import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const run = JSON.parse(await readFile("run.json"));
const fixture = JSON.parse(await readFile("fixture.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
const account = JSON.parse(await readFile("fixture-account.json"));
const mode = process.argv[2];
assert(["seed", "before", "after", "check", "failure", "writes"].includes(mode));
if (mode === "seed") {
  const { ConvexHttpClient } = await import("./source/node_modules/convex/dist/esm/browser/index.js");
  const { api } = await import("./source/convex/_generated/api.js");
  const { form, normalize } = await import("./source/scripts/helpers/submission-fixtures.mjs");
  const client = new ConvexHttpClient(run.url);
  const login = await client.action(api.auth.signIn, { provider: "password", params: { ...account, flow: "signIn" } });
  client.setAuth(login.tokens.token);
  const original = await client.query(api.packages.listWithRooms, {});
  assert.deepEqual(original.map(p => p._id), [fixture.packageId]);
  const base = normalize(form());
  for (const fields of [
    { name: "Safa Family", status: "published", rooms: [
      { room_type: "Double", price: 9130, enabled: true },
      { room_type: "Triple", price: 7120.55, enabled: true },
      { room_type: "Quad", price: 100, enabled: false },
    ] },
    { name: "Amanah LongUnbrokenPackageNameForTheSchoolHolidayDepartureWithExtendedStay", season: "School holidays", flights: [], rooms: [] },
    { name: "Safa Winter", season: "School holidays", rooms: [{ room_type: "Quad", price: 0, enabled: true }] },
    { name: "Archive sample", season: "SpecialSeasonWithAnUnbrokenLabelForNarrowScreens", rooms: [{ room_type: "Quad", price: 1234, enabled: false }] },
  ]) await client.mutation(api.packages.createPackage, { payload: { ...base, ...fields } });
  assert.equal((await client.query(api.packages.listWithRooms, {})).length, 5);
  process.exit(0);
}

for (const engine of mode === "check" ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    console.log(mode, engine.name(), browser.version());
    const context = await browser.newContext({
      baseURL: `http://127.0.0.1:${port}`, timezoneId: "Asia/Kuala_Lumpur", locale: "en-US",
      viewport: { width: 390, height: 844 }, colorScheme: "light",
    });
    const page = await context.newPage();
    const button = name => page.getByRole("button", { name });
    const search = page.getByRole("searchbox", { name: "Search packages" });
    const family = page.getByRole("link", { name: "Safa Family" });
    const groups = page.locator("tbody tr:has(td[colspan])");
    let pending;
    if (mode === "failure" || mode === "check") {
      await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
        const server = socket.connectToServer();
        server.onMessage(message => {
          if (pending) pending.push(() => socket.send(message));
          else socket.send(message);
        });
        if (mode === "failure") socket.onMessage(message => {
          const request = JSON.parse(message);
          for (const change of request.modifications ?? []) {
            if (change.udfPath === "packages:listWithRooms") change.args = [{ searchTerm: 42 }];
          }
          server.send(JSON.stringify(request));
        });
      });
    }
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await button("Login").click();
    await page.waitForURL("**/packages");
    if (mode === "failure") {
      await page.getByText("Could not load packages. Reload to try again.").waitFor();
      assert.equal(await page.getByText("No packages found.").count(), 0);
      continue;
    }
    await family.waitFor();
    assert.equal(await groups.count(), 3);
    await page.addStyleTag({ content: "nextjs-portal { display: none !important }" });
    page.setDefaultTimeout(6000);
    const item = name => page.getByRole("menuitem", { name, exact: true });
    const directory = page.getByRole("region", { name: "Package directory" });
    const group = button(/^2026\/2027/);
    const row = page.getByRole("row").filter({ has: family });
    const link = name => page.getByRole("link", { name });
    const key = value => page.keyboard.press(value);
    if (mode === "check") {
      const headers = ["Package Name", "From / pax", "Status", "Sections", "Source", "Created", "Actions"];
      const roles = ["rowheader", ...Array(6).fill("cell")];
      const cdp = engine === chromium ? await page.context().newCDPSession(page) : null;
      await page.evaluate(() => document.fonts.ready);
      for (const width of [390, 320, 360, 540, 768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await page.waitForTimeout(150);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
        const overflow = await directory.locator("*").evaluateAll(nodes => nodes.filter(el =>
          el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("input")
        ).map(el => [el.tagName, el.clientWidth, el.scrollWidth, el.textContent.slice(0, 20)]));
        assert.deepEqual(overflow, []);
        assert.equal(await directory.getByRole("rowheader").count(), 5);
        assert.deepEqual((await directory.getByRole("columnheader").allTextContents()).map(text => text.trim()), headers);
        assert.match(await row.innerText(), /RM\s*7,120\.55/);
        assert.match(await directory.innerText(), /RM\s*0\.00/);
        assert.equal(await page.getByText("No enabled rooms").count(), 2);
        if (cdp) {
          const { nodes } = await cdp.send("Accessibility.getFullAXTree");
          const exposed = nodes.filter(n => !n.ignored);
          assert(exposed.some(n => n.role.value === "table" && n.name.value === "Packages"));
          assert.deepEqual(exposed.filter(n => n.role.value === "columnheader").map(n => n.name.value), headers);
          const name = exposed.find(n => n.role.value === "rowheader" && n.name.value.includes("Safa Family"));
          assert.deepEqual(exposed.filter(n => n.parentId === name.parentId).map(n => n.role.value), roles);
        } else {
          const session = page._connection.toImpl(page).delegate._session;
          const { root } = await session.send("DOM.getDocument");
          const { nodeIds } = await session.send("DOM.querySelectorAll", {
            nodeId: root.nodeId,
            selector: 'table[aria-label="Packages"], table[aria-label="Packages"] :is(thead tr, tbody tr:nth-child(3), tbody tr:nth-child(3) > td > span[aria-hidden])',
          });
          const ax = async nodeId => (await session.send("DOM.getAccessibilityPropertiesForNode", { nodeId })).properties;
          const [table, head, record, ...labels] = await Promise.all(nodeIds.map(ax));
          assert.equal(table.role, "table");
          for (const target of [head, record]) {
            assert.equal(target.role, "row");
            assert.equal(target.parentNodeId, table.nodeId);
          }
          const columns = await Promise.all(head.childNodeIds.map(ax));
          assert.deepEqual(columns.map(col => col.role), Array(7).fill("columnheader"));
          for (const [i, col] of columns.entries()) {
            const html = await session.send("DOM.getOuterHTML", { nodeId: col.childNodeIds[0] });
            assert(html.outerHTML.includes(headers[i]), headers[i]);
          }
          assert.deepEqual((await Promise.all(record.childNodeIds.map(ax))).map(cell => cell.role), roles);
          assert.equal(labels.length, 5);
          assert(labels.every(label => label.ignored));
        }
        console.log(width, "layout and accessibility tree passed");
      }
      await page.setViewportSize({ width: 320, height: 600 });
      await group.press("Enter");
      assert.equal(await group.getAttribute("aria-expanded"), "false");
      await key("Space");
      assert.equal(await group.getAttribute("aria-expanded"), "true");
      const tab = engine === webkit ? "Alt+Tab" : "Tab";
      const targets = await directory.locator("tbody :is(button,a)").all();
      for (const path of [targets, targets.toReversed()]) {
        for (const target of path.slice(1)) {
          await key(path === targets ? tab : "Shift+" + tab);
          await page.waitForTimeout(100);
          const visible = await target.evaluate(el => {
            const r = el.getBoundingClientRect();
            const top = document.querySelector("main header").getBoundingClientRect().bottom;
            return el.matches(":focus-visible") && r.top >= top && r.bottom <= innerHeight &&
              el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
          });
          assert(visible, await target.evaluate(el => el.getAttribute("aria-label") ?? el.textContent));
        }
      }
      console.log("Keyboard passed");
      await button("Jump to season").click();
      await item("School holidays").click();
      await page.waitForTimeout(350);
      assert.match(await page.locator(":focus").innerText(), /^School holidays/);
      assert(await page.locator(":focus").evaluate(el =>
        el.getBoundingClientRect().top >= document.querySelector("main header").getBoundingClientRect().bottom
      ));
      await button("Package Name").click();
      assert.equal(await page.locator("thead [aria-sort]").getAttribute("aria-sort"), "ascending");
      await button("Package Name").click();
      assert.equal(await page.locator("thead [aria-sort]").getAttribute("aria-sort"), "descending");
      await button("Created").click();
      assert.match(await page.locator("thead [aria-sort]").innerText(), /Created/);
      await button("Create Package").press("Enter");
      assert.equal(await item("Create New Package").getAttribute("href"), "/packages/create");
      assert.equal(await item("Import from flight schedule").getAttribute("href"), "/packages/create-from-schedule");
      await key("Escape");
      const editUrl = await family.getAttribute("href");
      await button("Actions for Safa Family").press("Enter");
      assert.equal(await item("Edit").getAttribute("href"), editUrl);
      await key("Escape");
      await page.setViewportSize({ width: 1440, height: 950 });
      await button("Preview and copy Safa Family").click();
      await page.getByText("Package Preview", { exact: true }).waitFor();
      await key("Escape");
      await page.getByText("Package Preview", { exact: true }).waitFor({ state: "hidden" });
      await page.setViewportSize({ width: 390, height: 844 });
      await search.pressSequentially("Safa", { delay: 18 });
      await page.waitForURL(url => url.searchParams.get("q") === "Safa");
      await family.waitFor();
      await link("Safa Winter").waitFor();
      await button(/^Status/).click();
      const select = name => page.getByRole("switch", { name, exact: true }).press("Space");
      await select("Published");
      assert.equal(await directory.getByRole("rowheader").count(), 1);
      await select("Unpublished");
      assert.equal(await directory.getByRole("rowheader").count(), 2);
      await select("Unpublished");
      await key("Escape");
      await page.getByRole("dialog", { name: "Status" }).waitFor({ state: "hidden" });
      assert(await button(/^Status/).evaluate(el => el === document.activeElement));
      await button(/^Season/).click();
      await select("School holidays");
      await page.getByText("No packages found.").waitFor();
      await select("2026/2027");
      await family.waitFor();
      await page.getByRole("dialog", { name: "Season" }).getByRole("button", { name: "Clear filter" }).click();
      await key("Escape");
      await page.reload();
      await link("Safa Winter").waitFor();
      assert.equal(await search.inputValue(), "Safa");
      pending = [];
      await search.fill("no matching package");
      await page.locator('table[aria-busy="true"]').waitFor();
      await directory.getByText("Loading packages…").waitFor({ state: "attached" });
      for (const send of pending) send();
      pending = undefined;
      await page.getByText("No packages found.").waitFor();
      console.log("Menus, preview, sort, search and filter checks passed");
    }
    if (mode === "writes") {
      const second = await page.context().newPage();
      await second.goto("/packages");
      const expectStatus = async (view, name) => {
        const record = view.getByRole("row").filter({ has: view.getByRole("link", { name: "Safa Family" }) });
        await record.getByRole("button", { name, exact: true }).waitFor();
      };
      const change = async (view, from, action) => {
        const record = view.getByRole("row").filter({ has: view.getByRole("link", { name: "Safa Family" }) });
        await record.getByRole("button", { name: from, exact: true }).click();
        await view.getByRole("menuitem", { name: action, exact: true }).click();
      };
      await expectStatus(second, "Published");
      await change(page, "Published", "Unpublish");
      await expectStatus(second, "Unpublished");
      await second.reload();
      await expectStatus(second, "Unpublished");
      await change(second, "Unpublished", "Publish");
      await expectStatus(page, "Published");
      await page.reload();
      await expectStatus(page, "Published");
      const archive = async accept => {
        await button("Actions for Archive sample").click();
        page.once("dialog", dialog => accept ? dialog.accept() : dialog.dismiss());
        await item("Archive").click();
      };
      await archive(false);
      await link("Archive sample").waitFor();
      const other = second.getByRole("link", { name: "Archive sample" });
      await other.waitFor();
      await archive(true);
      await other.waitFor({ state: "detached" });
      await second.reload();
      await expectStatus(second, "Published");
      assert.equal(await other.count(), 0);
      assert.equal(await second.getByRole("rowheader").count(), 4);
      console.log("Publish, unpublish, cancelled and confirmed archive passed");
    }
    if (mode === "before" || mode === "after") {
      for (const theme of ["light", "dark"]) {
        if (theme === "dark") await page.getByLabel("Toggle theme").click();
        for (const [width, height] of [[1440, 950], [768, 1024], [390, 844]]) {
          await page.setViewportSize({ width, height });
          await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
          await page.evaluate(() => document.fonts.ready);
          for (const state of ["expanded", "collapsed"]) {
            if (state === "collapsed") for (const row of await groups.all()) await row.evaluate(el => (el.querySelector("button") ?? el).click());
            assert.equal(await page.locator("tbody a").count(), state === "collapsed" ? 0 : 5);
            await search.focus();
            await page.keyboard.press("Home");
            await page.evaluate(() => { window.scrollTo(0, 0); for (const el of document.querySelectorAll("*")) el.scrollTop = el.scrollLeft = 0; });
            await page.mouse.move(0, 0);
            await page.waitForTimeout(400);
            await page.screenshot({
              path: `${mode}/${state}-${theme}-${width}x${height}.png`,
              mask: [page.getByText(account.email, { exact: true })], maskColor: "#778899",
              style: "nextjs-portal { display: none !important }",
            });
          }
          for (const row of await groups.all()) await row.evaluate(el => (el.querySelector("button") ?? el).click());
        }
      }
    }
  } finally {
    await browser.close();
  }
}
