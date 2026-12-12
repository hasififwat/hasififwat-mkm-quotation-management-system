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

for (const engine of [chromium, webkit]) {
  const browser = await engine.launch(engine === chromium ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    console.log(run.sourceCommit, engine.name(), browser.version());
    const page = await browser.newPage({
      baseURL: `http://127.0.0.1:${port}`, timezoneId: "Asia/Kuala_Lumpur", locale: "en-US",
      viewport: { width: 390, height: 844 },
    });
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    await page.goto("/clients");
    const directory = page.getByRole("region", { name: "Client directory" });
    const toggle = directory.getByRole("button", { name: /quotations for Aina Sample/ });
    await toggle.press("Enter");
    const details = directory.getByRole("region", { name: "Client quotations" });
    await details.getByText(/RM\s*3,600\.00/).waitFor();
    await details.getByText(/RM\s*2,400\.00/).waitFor();
    await details.getByText(/RM\s*4,800\.00/).waitFor();
    assert(await toggle.evaluate(el => el.matches(":focus-visible")));
    const actions = details.getByRole("link", { name: /^(Preview|Edit) quotation/ });
    assert.equal(await actions.count(), 6);
    await page.evaluate(() => document.fonts.ready);
    const tab = engine === webkit ? "Alt+Tab" : "Tab";
    const profile = directory.getByRole("link", { name: "View client and history for Aina Sample" });
    const path = [toggle, profile, ...await details.getByRole("link").all(),
      directory.getByRole("button", { name: /quotations for Idris Sample/ })];
    for (const reverse of [false, true]) {
      for (const target of (reverse ? path.toReversed() : path).slice(1)) {
        await page.keyboard.press(reverse ? "Shift+" + tab : tab);
        assert(await target.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const center = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return el.matches(":focus-visible") && el.contains(center);
        }));
      }
    }
    const cdp = engine === chromium ? await page.context().newCDPSession(page) : null;
    for (const [width, height] of [[390, 844], [320, 844], [768, 1024], [1440, 950]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      const overflow = await directory.locator("*").evaluateAll(nodes => nodes.filter(el =>
        el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("input")
      ).map(el => [el.tagName, el.clientWidth, el.scrollWidth]));
      assert.deepEqual(overflow, []);
      const headers = ["", "Name", "Phone", "Quotations", "Last Quotation", "Client Since"];
      assert.deepEqual(await directory.getByRole("columnheader").allTextContents(), headers);
      assert.equal(await directory.getByRole("rowheader").count(), 10);
      assert(await directory.getByText(/LongUnbrokenFamily/).first().isVisible());
      const cellRoles = ["cell", "rowheader", "cell", "cell", "cell", "cell"];
      if (cdp) {
        const { nodes } = await cdp.send("Accessibility.getFullAXTree");
        const exposed = nodes.filter(n => !n.ignored);
        assert(exposed.some(n => n.role.value === "table" && n.name.value === "Clients"));
        assert.deepEqual(exposed.filter(n => n.role.value === "columnheader").map(n => n.name.value), headers);
        const name = exposed.find(n => n.role.value === "rowheader" && n.name.value.includes("Aina Sample"));
        const cells = exposed.filter(n => n.parentId === name.parentId);
        assert.deepEqual(cells.map(n => n.role.value), cellRoles);
        console.log(width, cells.slice(2).map(n => n.name.value));
      } else {
        const session = page._connection.toImpl(page).delegate._session;
        const { root } = await session.send("DOM.getDocument");
        const { nodeIds } = await session.send("DOM.querySelectorAll", {
          nodeId: root.nodeId,
          selector: 'table[aria-label="Clients"], table[aria-label="Clients"] :is(thead tr, tbody tr:first-child, tbody tr:first-child > td > span[aria-hidden])',
        });
        const ax = async nodeId => (await session.send("DOM.getAccessibilityPropertiesForNode", { nodeId })).properties;
        const [table, head, row, ...labels] = await Promise.all(nodeIds.map(ax));
        assert.equal(table.role, "table");
        for (const group of [head, row]) {
          assert.equal(group.role, "row");
          assert.equal(group.parentNodeId, table.nodeId);
        }
        const columns = await Promise.all(head.childNodeIds.map(ax));
        const titles = [];
        for (const column of columns) {
          assert.equal(column.role, "columnheader");
          const nodeId = column.childNodeIds?.[0];
          titles.push(nodeId ? (await session.send("DOM.getOuterHTML", { nodeId })).outerHTML : "");
        }
        assert.deepEqual(titles, headers);
        const cells = await Promise.all(row.childNodeIds.map(ax));
        assert.deepEqual(cells.map(cell => cell.role), cellRoles);
        assert.equal(cells[3].label, "3 current quotations");
        assert.equal(labels.length, 4);
        assert(labels.every(label => label.ignored));
        console.log(width, titles, cells.slice(2).map(cell => cell.label));
      }
      if (width === 390 && process.argv.includes("--capture")) {
        const longName = directory.getByText(/LongUnbrokenFamily/).first();
        for (const [key, target] of [["bottom", actions.last()], ["long", longName]]) {
          await target.evaluate(el => el.scrollIntoView({ block: "center" }));
          await page.screenshot({
            path: engine.name() + key + ".png",
            mask: [page.getByText(account.email, { exact: true })],
            style: "nextjs-portal { display: none !important }",
          });
        }
      }
      for (const link of await actions.all()) {
        await link.scrollIntoViewIfNeeded();
        await link.click({ trial: true });
      }
    }
    await toggle.press("Space");
    await details.waitFor({ state: "detached" });
    assert(await toggle.evaluate(el => el === document.activeElement));
  } finally {
    await browser.close();
  }
}
