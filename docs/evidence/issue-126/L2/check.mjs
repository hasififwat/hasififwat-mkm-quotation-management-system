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
    page.setDefaultTimeout(10000);
    await page.goto("/quotations");
    const directory = page.getByRole("table", { name: "Quotations" });
    const toggles = directory.locator("button[aria-expanded][aria-label*='quotation details']");
    const toggle = toggles.first();
    const panels = directory.locator("tbody tr[id]");
    await toggle.press("Enter");
    await toggles.nth(1).press("Space");
    await panels.nth(1).getByText("Group discount").waitFor();
    for (const [index, labels] of [["Triple", "47,340.00", "600.00"], ["Quad", "Double", "1,000.00", "60.00", "LongNote"]].entries()) {
      const panel = panels.nth(index);
      assert.equal(await toggles.nth(index).getAttribute("aria-controls"), await panel.getAttribute("id"));
      for (const label of [...labels, "47,940.00"]) assert((await panel.innerText()).includes(label), label);
    }
    const tab = engine === webkit ? "Alt+Tab" : "Tab";
    await toggle.focus();
    const path = await directory.locator("tbody tr:first-child :is(button,a)").all();
    path.push(toggles.nth(1));
    for (const reverse of [false, true]) {
      for (const target of (reverse ? path.toReversed() : path).slice(1)) {
        await page.keyboard.press(reverse ? "Shift+" + tab : tab);
        assert(await target.evaluate(el => {
          const rect = el.getBoundingClientRect();
          const center = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          return el.matches(":focus-visible") && el.contains(center) &&
            rect.top >= document.querySelector("header").getBoundingClientRect().bottom;
        }), await target.evaluate(el => [el.outerHTML.slice(0, 120), el.getBoundingClientRect().top, document.activeElement.tagName].join(" ")));
      }
    }
    await path[1].focus();
    await toggle.evaluate(el => window.scrollBy(0, el.getBoundingClientRect().top - 12));
    await page.keyboard.press("Shift+" + tab);
    assert(await toggle.evaluate(el => el.getBoundingClientRect().top >= document.querySelector("header").getBoundingClientRect().bottom + 4));
    const cdp = engine === chromium ? await page.context().newCDPSession(page) : null;
    for (const [width, height] of [[390, 844], [960, 844], [1152, 844], [320, 844], [768, 1024], [1440, 950]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      const overflow = await directory.locator("*").evaluateAll(nodes => nodes.filter(el =>
        el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("input")
      ).map(el => [el.tagName, el.clientWidth, el.scrollWidth]));
      assert.deepEqual(overflow, []);
      const headers = ["", "Ref No.", "Client", "Package", "Status", "Amount", ""];
      assert.deepEqual(await directory.getByRole("columnheader").allTextContents(), headers);
      assert.equal(await directory.getByRole("rowheader").count(), 10);
      assert(await directory.getByText(/LongUnbrokenFamily/).first().isVisible());
      const cellRoles = ["cell", "rowheader", "cell", "cell", "cell", "cell", "cell"];
      if (cdp) {
        const { nodes } = await cdp.send("Accessibility.getFullAXTree");
        const exposed = nodes.filter(n => !n.ignored);
        assert(exposed.some(n => n.role.value === "table" && n.name.value === "Quotations"));
        assert.deepEqual(exposed.filter(n => n.role.value === "columnheader").map(n => n.name.value), headers);
        const name = exposed.find(n => n.role.value === "rowheader" && n.name.value.includes("0017"));
        const cells = exposed.filter(n => n.parentId === name.parentId);
        assert.deepEqual(cells.map(n => n.role.value), cellRoles);
        console.log(width, cells.slice(2).map(n => n.name.value));
      } else {
        const session = page._connection.toImpl(page).delegate._session;
        const { root } = await session.send("DOM.getDocument");
        const { nodeIds } = await session.send("DOM.querySelectorAll", {
          nodeId: root.nodeId,
          selector: 'table[aria-label="Quotations"], table[aria-label="Quotations"] :is(thead tr, tbody tr:first-child, tbody tr:first-child > td > span[aria-hidden])',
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
        assert.equal(labels.length, 4);
        assert(labels.every(label => label.ignored));
        console.log(width, titles, cells.slice(2).map(cell => cell.label));
      }
    }
    assert(await toggle.evaluate(el => el === document.activeElement));
    await page.keyboard.press("Space");
    assert.equal(await panels.count(), 1);
    await panels.getByText("Double").waitFor();
    if (process.argv.includes("--capture") && engine === chromium) {
      await page.setViewportSize({ width: 390, height: 844 });
      await panels.getByText("Price breakdown").evaluate(el => el.scrollIntoView({ block: "start" }));
      await page.evaluate(() => window.scrollBy(0, -92));
      await page.screenshot({
        path: "allocation.png", animations: "disabled",
        mask: [page.getByText(account.email, { exact: true })], maskColor: "#778899",
        style: "nextjs-portal { display: none !important }",
      });
    }
  } finally {
    await browser.close();
  }
}
