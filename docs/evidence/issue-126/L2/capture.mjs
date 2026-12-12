import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";

const run = JSON.parse(await readFile("run.json"));
const fixture = JSON.parse(await readFile("fixture.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
const account = JSON.parse(await readFile("fixture-account.json"));
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
const output = process.argv[2];
assert(["before", "after"].includes(output));
await mkdir(output);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  console.log("Fixture base", run.sourceCommit, output, browser.version());
  const page = await browser.newPage({
    baseURL: `http://127.0.0.1:${port}`,
    timezoneId: "Asia/Kuala_Lumpur",
    locale: "en-US",
    colorScheme: "light",
  });
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await page.getByLabel("Toggle theme").click();
    for (const [width, height] of [[1440, 950], [768, 1024], [390, 844]]) {
      await page.setViewportSize({ width, height });
      const capture = async (state) => {
        await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
        await page.evaluate(async () => {
          await document.fonts.ready;
          window.scrollTo(0, 0);
        });
        await page.mouse.move(0, 0);
        assert.equal(await page.locator('input[type="password"]').count(), 0);
        const name = `${state}-${theme}-${width}x${height}`;
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name);
        console.log(name);
        await page.screenshot({
          path: `${output}/${name}.png`,
          animations: "disabled",
          mask: [page.getByText(account.email, { exact: true })],
          maskColor: "#778899",
          style: "nextjs-portal { display: none !important }",
        });
      };
      await page.goto("/quotations");
      const toggle = page.locator("tbody button[aria-expanded]").first();
      await toggle.waitFor();
      await toggle.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      assert(await toggle.evaluate(el => el.matches(":focus-visible")));
      await capture("collapsed");
      await page.keyboard.press("Enter");
      await page.getByText("Airport transfer", { exact: true }).waitFor();
      assert(await toggle.evaluate(el => el.matches(":focus-visible")));
      await capture("expanded");
    }
  }
} finally {
  await browser.close();
}
