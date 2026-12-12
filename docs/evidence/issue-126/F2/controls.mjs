import assert from "node:assert/strict";
import { chromium } from "playwright";

const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const colorScheme of ["light", "dark"]) {
    const page = await browser.newPage({ colorScheme, viewport: { width: 480, height: 560 } });
    const errors = [];
    page.on("console", msg => {
      if (msg.type() === "error" && /hydrat/i.test(msg.text())) errors.push(msg.text());
    });
    await page.goto("http://127.0.0.1:" + port + "/f2");
    await page.locator("#client").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const capture = state => page.screenshot({
      path: process.argv[2] + "/" + state + "-" + colorScheme + ".png",
      animations: "disabled",
      style: "nextjs-portal { display: none !important }",
    });
    await page.getByRole("combobox").press("Shift+Tab");
    assert(await page.locator("#client:focus-visible").count());
    await capture("validation");
    const archive = page.getByRole("button", { name: "Archive" });
    await archive.hover();
    await capture("hover");
    for (const type of ["sheet", "drawer"]) {
      const trigger = page.getByRole("button", { name: "Open " + type });
      await trigger.press("Enter");
      const dialog = page.getByRole("dialog");
      await dialog.waitFor({ timeout: 5000 });
      await page.waitForTimeout(550);
      await capture(type);
      console.log(colorScheme, type, await dialog.evaluate(el => getComputedStyle(el).backgroundColor));
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden", timeout: 5000 });
      assert(await trigger.evaluate(el => el === document.activeElement), type);
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
