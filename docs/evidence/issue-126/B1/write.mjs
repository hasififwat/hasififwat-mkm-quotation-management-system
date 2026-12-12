import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const run = JSON.parse(await readFile("run.json"));
const fixture = JSON.parse(await readFile("fixture.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
const account = JSON.parse(await readFile("fixture-account.json"));

assert.deepEqual(JSON.parse(await readFile("nav.json")), JSON.parse(await readFile("start.json")));
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    baseURL: `http://127.0.0.1:${port}`,
    timezoneId: "Asia/Kuala_Lumpur",
    locale: "en-US",
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  page.setDefaultTimeout(10000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const form = page.locator("#quotation-form");
  const observer = await page.context().newPage();
  const save = button("Save new revision");
  async function verify(note) {
    await page.waitForURL("**/review/*?saved=1");
    const url = new URL(page.url());
    url.search = "";
    await observer.goto(url.href);
    await observer.getByText(note, { exact: true }).waitFor();
    await observer.reload();
    await observer.getByText(note, { exact: true }).waitFor();
    await observer.getByLabel("Download issued PDF").waitFor();
    return url.pathname.split("/").at(-1);
  }
  async function pdf(id) {
    const response = await observer.request.get("/api/quotations/" + id + "/pdf");
    assert.equal(response.status(), 200);
    const bytes = await response.body();
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    return bytes;
  }
  await page.goto("/quotations/create?client_id=" + fixture.clientId);
  await button("Use this destination").click();
  await page.locator("#pic_name").fill("Fixture");
  await page.locator("#branch").fill("Test");
  await page.locator("#notes").fill("B1 creation");
  await button("Next").click();
  await form.getByRole("combobox").click();
  await page.getByRole("option").first().click();
  await page.locator("#flight_id").click();
  await page.getByRole("option").first().click();
  await page.locator("#room-Quad").click();
  await button("Next").click();
  await save.press("Enter");
  const first = await verify("B1 creation");
  const issued = await pdf(first);
  console.log("create persisted and PDF available");
  await page.goto("/quotations/edit/" + first);
  await page.locator("#notes").fill("B1 early edit");
  await save.press("Space");
  const second = await verify("B1 early edit");
  assert.notEqual(first, second);
  assert(issued.equals(await pdf(first)));
  await observer.goto("/quotations/review/" + first);
  await observer.getByText("B1 creation", { exact: true }).waitFor();
  console.log("edit persisted, old note and issued PDF unchanged");
} finally {
  await browser.close();
}
