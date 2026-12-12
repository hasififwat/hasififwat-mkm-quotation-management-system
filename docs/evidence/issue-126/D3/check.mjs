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
  const browser = await engine.launch(
    engine === chromium ? { executablePath: process.env.CHROMIUM_PATH } : {},
  );
  try {
    console.log(run.sourceCommit, engine.name(), browser.version());
    const page = await browser.newPage({
      baseURL: `http://127.0.0.1:${port}`,
      timezoneId: "Asia/Kuala_Lumpur",
      locale: "en-US",
      viewport: { width: 390, height: 844 },
    });
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    page.setDefaultTimeout(6000);
    await page.goto("/quotations/duplicates");
    const cards = page.locator("article");
    const first = page.getByRole("article", { name: "1448H-0002" });
    const second = page.getByRole("article", { name: "1448H-0003" });
    await first.waitFor();
    assert.match(
      await first.innerText(),
      /Quad[\s\S]*Double[\s\S]*1,000.00[\s\S]*−RM\s*60.00[\s\S]*47,940.00/,
    );
    assert.match(await second.innerText(), /Triple[\s\S]*600.00[\s\S]*None[\s\S]*47,940.00/);
    const trigger = second.getByRole("button", { name: "Archive 1448H-0003" });
    const dialog = page.getByRole("dialog", { name: "Archive 1448H-0003?" });
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    async function focus(locator) {
      await page.waitForFunction((el) => el === document.activeElement, await locator.elementHandle(), {
        timeout: 2500,
      });
    }
    for (const theme of ["light", "dark"]) {
      if ((await page.locator("html.dark").count()) !== Number(theme === "dark"))
        await page.getByLabel("Toggle theme").click();
      for (const width of [1440, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
        const overflow = await cards
          .locator("*")
          .evaluateAll((nodes) =>
            nodes
              .filter((n) => n.clientWidth > 1 && n.scrollWidth > n.clientWidth + 1)
              .map((n) => [n.tagName, n.className, n.clientWidth, n.scrollWidth]),
          );
        assert.deepEqual(overflow, []);
        const [left, right] = await cards.evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect()));
        assert.equal(left.y, right.y);
        assert(left.right <= right.left);
      }
      if (!(await page.evaluate(() => !!window.axe)))
        await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
      async function scan(selector) {
        await page.waitForTimeout(400);
        const issues = await page.evaluate(
          async (selector) =>
            (
              await window.axe.run(document.querySelector(selector), {
                runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
              })
            ).violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
          selector,
        );
        assert.deepEqual(issues, []);
      }
      await scan(".workspace-page");
      assert.match(await second.ariaSnapshot(), /button "Archive 1448H-0003"/);
      await second.getByRole("link").focus();
      await page.keyboard.press(engine === webkit ? "Alt+Tab" : "Tab");
      await focus(trigger);
      await page.keyboard.press("Enter");
      await dialog.waitFor();
      await focus(cancel);
      await scan("[role=dialog]");
      await page.keyboard.press(theme === "light" ? "Escape" : "Space");
      await dialog.waitFor({ state: "hidden" });
      await focus(trigger);
      assert.equal(await cards.count(), 2);
      console.log(theme, "layout, axe, focus and cancellation passed");
    }
  } finally {
    await browser.close();
  }
}
