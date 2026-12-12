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
      viewport: { width: 320, height: 844 },
    });
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    page.setDefaultTimeout(10000);
    const view = page.getByRole("navigation", { name: "Quotation views" });
    const url = "/quotations?q=" + fixture.reference;
    await page.goto(url);
    await page.getByText("No quotations found.").waitFor();
    for (const [name, value] of [["Archived families", "archived"], ["History", "history"]]) {
      await view.getByText(name).click();
      await page.waitForURL(u=>u.searchParams.get("visibility")===value && u.searchParams.get("q")===fixture.reference);
      await page.getByText(fixture.reference, {exact:true}).waitFor();
      for (const reload of [false, true]) {
        if (reload) await page.reload();
        await page.getByText(fixture.reference, {exact:true}).waitFor();
        const trigger = page.getByRole("button",{name:/Open menu/}).first();
        if (reload) await trigger.press("Enter");
        else await trigger.click();
        const menu = page.getByRole("menu");
        await menu.getByText("Family history").waitFor();
        assert.doesNotMatch(await menu.innerText(), /Archive|Edit current/);
        await page.keyboard.press("Escape");
        await menu.waitFor({ state: "hidden" });
      }
      console.log(name, "retained search and read-only actions after reload");
    }
  } finally {
    await browser.close();
  }
}
