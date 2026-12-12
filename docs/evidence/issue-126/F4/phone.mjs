import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
await mkdir("phone");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const colorScheme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme });
    await page.goto(`http://127.0.0.1:${port}/f4`);
    const toggle = page.locator("li button[aria-expanded]");
    await toggle.waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator("html").evaluate(el => el.classList.contains("dark")), colorScheme === "dark");
    await page.keyboard.press("Tab");
    for (const state of ["collapsed", "expanded"]) {
      assert(await toggle.evaluate(el => document.activeElement === el));
      assert.equal(await toggle.getAttribute("aria-expanded"), String(state === "expanded"));
      assert.equal(await page.locator("#details").count(), Number(state === "expanded"));
      assert(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll("h3, dd, li")]
        .every(el => el.scrollWidth <= el.clientWidth)));
      await page.screenshot({
        path: `phone/${state}-${colorScheme}-390x844.png`,
        animations: "disabled",
        style: "nextjs-portal { display: none !important }",
      });
      await page.keyboard.press(state === "expanded" ? "Space" : "Enter");
    }
    const previous = page.getByRole("button", { name: "Previous" });
    const next = page.getByRole("button", { name: "Next", exact: true });
    assert(await previous.isDisabled());
    await next.press("Enter");
    await page.getByText("Second fixture").waitFor();
    assert(await next.isDisabled());
    await previous.press("Space");
    await page.getByText("1 of 2").waitFor();
    await page.close();
  }
} finally {
  await browser.close();
}
