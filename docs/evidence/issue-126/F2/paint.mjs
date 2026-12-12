import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
try {
  for (const system of ["light", "dark"]) {
    const opposite = system === "dark" ? "light" : "dark";
    for (const saved of [null, opposite, "invalid"]) {
      const page = await browser.newPage({ colorScheme: system });
      await page.addInitScript(value => {
        if (value) localStorage.setItem("theme", value);
      }, saved);
      await page.route("**/*.js*", route => route.abort());
      await page.goto("http://127.0.0.1:" + port);
      await page.waitForFunction(() => performance.getEntriesByType("paint").length > 0);
      const scheme = await page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
      const visible = await page.getByRole("button", { name: "Login" }).isVisible();
      console.log({ system, saved, scheme, visible });
      assert.equal(scheme, saved === opposite ? opposite : system);
      assert(visible);
      assert(await page.locator(scheme === "dark" ? ".lucide-sun" : ".lucide-moon").isVisible());
      await page.close();
    }

    const page = await browser.newPage({ colorScheme: system });
    const errors = [];
    page.on("console", message => {
      if (message.type() === "error" && /hydrat/i.test(message.text())) errors.push(message.text());
    });
    await page.goto("http://127.0.0.1:" + port);
    await page.getByLabel("Toggle theme").click();
    await page.waitForFunction(expected => localStorage.getItem("theme") === expected, opposite);
    await page.reload();
    await page.getByLabel("Toggle theme").click();
    await page.waitForFunction(expected => localStorage.getItem("theme") === expected, system);
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
