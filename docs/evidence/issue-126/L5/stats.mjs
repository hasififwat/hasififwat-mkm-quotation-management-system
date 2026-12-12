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
assert(["before", "after", "check"].includes(mode));
for (const engine of mode === "check" ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({
      baseURL: `http://127.0.0.1:${port}`, timezoneId: "Asia/Kuala_Lumpur", locale: "en-US", colorScheme: "light",
    });
    const page = await context.newPage();
    console.log(mode, browser.version());
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    await page.goto("/packages/stats");
    const first = page.getByRole("link", { name: "Safa Winter", exact: true });
    await first.waitFor();
    if (mode !== "check") {
      for (const theme of ["light", "dark"]) {
        if (theme === "dark") await page.getByLabel("Toggle theme").click();
        for (const [width, height] of [[1440, 950], [768, 1024], [390, 844]]) {
          await page.setViewportSize({ width, height });
          await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
          await page.evaluate(() => document.fonts.ready);
          await first.focus();
          await page.keyboard.press("Shift+Tab");
          await page.keyboard.press("Tab");
          await page.evaluate(() => { for (const el of document.querySelectorAll("*")) el.scrollTop = el.scrollLeft = 0; });
          await page.mouse.move(0, 0);
          await page.waitForTimeout(400);
          await page.screenshot({
            path: `${mode}/${theme}-${width}x${height}.png`,
            mask: [page.getByText(account.email, { exact: true })], maskColor: "#778899",
            style: "nextjs-portal { display: none !important }",
          });
        }
      }
      continue;
    }
    page.setDefaultTimeout(9000);
    for (const failure of [false, true]) {
      const probe = await context.newPage();
      probe.setDefaultTimeout(10000);
      const pending = [];
      let released = false;
      await probe.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
        const server = socket.connectToServer();
        socket.onMessage(message => {
          const request = JSON.parse(message);
          for (const change of request.modifications ?? []) {
            if (change.udfPath !== "packages:listWithQuotationCounts") continue;
            if (failure) change.args = [{ invalid: true }];
          }
          server.send(JSON.stringify(request));
        });
        server.onMessage(message => {
          const response = JSON.parse(message);
          const stats = response.modifications?.find(change => change.value?.[0]?.historical_total !== undefined);
          if (failure || (!stats && !pending.length)) return socket.send(message);
          if (stats) stats.value = [];
          if (released) return socket.send(JSON.stringify(response));
          pending.push(() => socket.send(JSON.stringify(response)));
        });
      });
      await probe.goto("/packages/stats");
      if (failure) {
        await probe.getByText("Could not load package usage. Reload to try again.").waitFor();
        assert.equal(await probe.getByText("No packages found.").count(), 0);
        assert.equal(await probe.getByText("0", { exact: true }).count(), 0);
      } else {
        await probe.getByText("Loading package usage…").waitFor({ state: "attached" });
        await probe.locator('table[aria-busy="true"]').waitFor();
        assert.equal(await probe.getByText("0", { exact: true }).count(), 0);
        for (let i = 0; !pending.length && i < 100; i++) await probe.waitForTimeout(50);
        assert(pending.length);
        released = true;
        for (const send of pending) send();
        await probe.getByText("No packages found.").waitFor();
        assert.equal(await probe.getByText("0", { exact: true }).count(), 4);
      }
      await probe.close();
    }
    console.log("Loading, empty and failed reads passed");
    await page.addStyleTag({ content: "nextjs-portal { display: none !important }" });
    const directory = page.getByRole("table", { name: "Package usage" });
    const headers = ["Package", "Current", "History", "Current status"];
    const roles = ["rowheader", "cell", "cell", "cell"];

    const cdp = engine === chromium ? await context.newCDPSession(page) : null;
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1440, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(150);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      const overflow = await directory.locator("*").evaluateAll(nodes => nodes.filter(el =>
        el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("input")
      ).map(el => [el.tagName, el.clientWidth, el.scrollWidth, el.textContent.slice(0, 20)]));
      assert.deepEqual(overflow, []);
      assert.equal(await directory.getByRole("rowheader").count(), 3);
      assert.deepEqual((await directory.getByRole("columnheader").allTextContents()).map(text => text.trim()), headers);
      if (cdp) {
        const { nodes } = await cdp.send("Accessibility.getFullAXTree");
        const exposed = nodes.filter(n => !n.ignored);
        assert(exposed.some(n => n.role.value === "table" && n.name.value === "Package usage"));
        assert.deepEqual(exposed.filter(n => n.role.value === "columnheader").map(n => n.name.value), headers);
        const name = exposed.find(n => n.role.value === "rowheader" && n.name.value.includes("Safa Winter"));
        assert.deepEqual(exposed.filter(n => n.parentId === name.parentId).map(n => n.role.value), roles);
      } else {
        const session = page._connection.toImpl(page).delegate._session;
        const { root } = await session.send("DOM.getDocument");
        const { nodeIds } = await session.send("DOM.querySelectorAll", {
          nodeId: root.nodeId,
          selector: 'table[aria-label="Package usage"], table[aria-label="Package usage"] :is(thead tr, tbody tr:nth-child(3), tbody tr:nth-child(3) > td > span[aria-hidden])',
        });
        const ax = async nodeId => (await session.send("DOM.getAccessibilityPropertiesForNode", { nodeId })).properties;
        const [table, head, record, ...labels] = await Promise.all(nodeIds.map(ax));
        assert.equal(table.role, "table");
        for (const target of [head, record]) {
          assert.equal(target.role, "row");
          assert.equal(target.parentNodeId, table.nodeId);
        }
        const columns = await Promise.all(head.childNodeIds.map(ax));
        assert.deepEqual(columns.map(col => col.role), Array(4).fill("columnheader"));
        for (const [i, col] of columns.entries()) {
          const html = await session.send("DOM.getOuterHTML", { nodeId: col.childNodeIds[0] });
          assert(html.outerHTML.includes(headers[i]), headers[i]);
        }
        assert.deepEqual((await Promise.all(record.childNodeIds.map(ax))).map(cell => cell.role), roles);
        assert.equal(labels.length, 3);
        assert(labels.every(label => label.exists === false || label.ignored));
      }
    }
    await first.focus();
    const key = value => page.keyboard.press(value);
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
    const { ConvexHttpClient } = await import("./source/node_modules/convex/dist/esm/browser/index.js");
    const client = new ConvexHttpClient(run.url);
    client.setAuth(JSON.parse(await readFile(".session.json")).token);
    const stats = await client.query("packages:listWithQuotationCounts", {});
    const active = fixture.reference.replace(/0001$/, "0002");
    const cases = [
      ["Safa Winter", [active + "-R1"], [active], []],
      ["Revision verification package", [], [fixture.reference], [fixture.reference]],
      ["Amanah", [], [], []],
    ];
    const verifyReport = async () => {
      await first.waitFor();
      await page.getByText("1 of 3 packages with current quotations").waitFor();
      for (const [name, current, history] of cases) {
        const record = directory.locator("tbody tr").filter({ hasText: name });
        const cells = record.getByRole("cell");
        assert.equal(await cells.nth(0).getByRole("link").innerText(), String(current.length));
        assert.equal(await cells.nth(1).getByRole("link").first().innerText(), String(history.length));
        assert((await cells.nth(2).innerText()).includes(current.length ? "1 Active" :
          history.length ? "No current quotations" : "No quotations yet"));
      }
    };
    await verifyReport();
    await page.reload();
    await verifyReport();
    for (const [name, current, history, archived] of cases) {
      const pkg = stats.find(p => p.name.startsWith(name));
      if (archived.length) assert.equal(pkg.id, fixture.packageId);
      const links = directory.locator("tbody tr").filter({ hasText: name }).getByRole("link");
      const views = [["", current], ["", current], ["history", history]];
      if (history.length) views.push(["archived", archived]);
      for (const [index, [view, expected]] of views.entries()) {
        const url = `/quotations?package_id=${pkg.id}` + (view ? "&visibility=" + view : "");
        assert.equal(await links.nth(index).getAttribute("href"), url);
        await links.nth(index).press("Enter");
        const verify = async () => {
          await page.waitForURL(u => u.pathname + u.search === url);
          const nav = page.getByRole("navigation", { name: "Quotation views" });
          assert.equal(await nav.locator('[aria-current="page"]').innerText(),
            { "": "Current families", archived: "Archived families", history: "History" }[view]);
          const table = page.getByRole("table", { name: "Quotations" });
          if (expected.length) await table.getByText(expected[0], { exact: true }).first().waitFor();
          else await page.getByText("No quotations found.").waitFor();
          assert.deepEqual(await table.locator("tbody th a").filter({ hasText: /^\d+H-/ }).allTextContents(), expected);
        };
        await verify();
        await page.reload();
        await verify();
        console.log(name, index, view || "current", expected);
        await page.goBack();
        await first.waitFor();
      }
    }
  } finally {
    await browser.close();
  }
}
