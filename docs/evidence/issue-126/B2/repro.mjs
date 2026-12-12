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
    page.setDefaultTimeout(10000);

    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto("/quotations/edit/" + fixture.quotationId);
    await page.locator("#notes").waitFor();
    const form = page.locator("#quotation-form");
    assert.match(await form.ariaSnapshot(), /combobox: Revision History Fixture/);
    await page.locator("#notes").press("Enter");
    await page.waitForTimeout(500);
    assert.equal(await form.locator("h3").first().innerText(), "Package Selection");
    await page.goto("/quotations/create?client_id=" + fixture.clientId);
    await form.getByRole("combobox").press("Enter");
    await page.waitForTimeout(500);
    assert.equal(await form.locator("h3").first().innerText(), "Package Selection");
    assert.equal(await page.getByRole("dialog").count(), 0);
  } finally {
    await browser.close();
  }
}
