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
await mkdir("screens");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  console.log(run.sourceCommit, browser.version());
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
          path: `screens/${name}.png`,
          animations: "disabled",
          mask: [page.getByText(account.email, { exact: true })],
          maskColor: "#778899",
          style: "nextjs-portal { display: none !important }",
        });
      };
      for (const [list, label, detail] of [
        ["clients", "Expand quotations for Revision History Fixture", fixture.reference],
        ["quotations", "Expand quotation details", "Group discount"],
      ]) {
        await page.goto("/" + list);
        const toggle = page.getByRole("button", { name: label, exact: true });
        await toggle.waitFor();
        assert.equal(await toggle.getAttribute("aria-expanded"), "false");
        await capture(list + "-collapsed");
        await toggle.focus();
        await page.keyboard.press("Enter");
        await page.getByText(detail, { exact: true }).first().waitFor();
        await page.getByRole("button", { name: label.replace("Expand", "Collapse") }).waitFor();
        await capture(list + "-expanded");
      }
      await page.goto("/quotations/create?client_id=" + fixture.clientId);
      await page.getByText("Start an Inquiry for Revision History Fixture.").waitFor();
      await capture("builder-create");
      await page.goto("/quotations/edit/" + fixture.quotationId);
      await page.getByRole("button", { name: "Next", exact: true }).click();
      await page.getByText("Retained saved selection").waitFor();
      assert.equal(await page.getByLabel("Passengers").inputValue(), "4");
      assert.equal(await page.getByRole("spinbutton", { name: "Price (RM)" }).inputValue(), "1200");
      await capture("builder-package");
    }
  }
  for (const [url, message] of [
    ["/clients?q=absent", "No clients match the current filters."],
    ["/quotations?q=absent", "No quotations found."],
    ["/clients?cursor=invalid", "Unable to load clients."],
    ["/quotations/create", "Client is required"],
  ]) {
    await page.goto(url);
    if (url === "/quotations/create") {
      await page.getByRole("button", { name: "Next", exact: true }).click();
    }
    await page.getByText(message, { exact: true }).waitFor();
    console.log(message);
  }
} finally {
  await browser.close();
}
