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
  async function verify(note, pic, branch) {
    await page.waitForURL("**/review/*?saved=1");
    const url = new URL(page.url());
    url.search = "";
    await observer.goto(url.href);
    for (const reload of [false, true]) {
      if (reload) await observer.reload();
      for (const text of [note, pic, branch, client])
        await observer.getByText(text, { exact: true }).first().waitFor();
    }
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
  const client = "B2 Inline Sample";
  const phone = "0100001262";
  const add = button("Create New Client");
  const picker = page.getByRole("combobox", { name: "Client Name" });
  const use = button("Use this destination");
  await use.press("Enter");
  await page.getByText("Destination reviewed").waitFor();
  await page.locator("#pic_name").fill("B2 Agent");
  await page.locator("#branch").fill("B2 Branch");
  await page.locator("#notes").fill("B2 creation");
  async function inline() {
    await add.press("Enter");
    await page.locator("#name").fill(client);
    await page.locator("#phone_number").fill(phone);
    await page.locator("#phone_number").press("Enter");
  }
  await inline();
  await page.getByText("Start an Inquiry for " + client + ".").waitFor();
  assert.equal(await picker.innerText(), client);
  await use.waitFor();
  await observer.goto("/clients");
  const link = observer.getByRole("link", { name: "Create quote for " + client });
  await link.waitFor();
  const href = await link.getAttribute("href");
  await observer.reload();
  assert.equal(await link.getAttribute("href"), href);
  assert.equal(await link.count(), 1);
  await inline();
  await button("Use existing client").press("Enter");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await use.press("Enter");
  await page.getByText("Destination reviewed").waitFor();
  assert.equal(await page.locator("#notes").inputValue(), "B2 creation");
  await button("Next").click();
  await form.getByRole("combobox").click();
  await page.getByRole("option").first().click();
  await page.locator("#flight_id").click();
  await page.getByRole("option").first().click();
  await page.locator("#room-Quad").click();
  await button("Next").click();
  await save.press("Enter");
  const first = await verify("B2 creation", "B2 Agent", "B2 Branch");
  const issued = await pdf(first);
  console.log("create persisted and PDF available");
  await page.goto("/quotations/edit/" + first);
  const locked = page.getByRole("textbox", { name: "Client Name" });
  assert.equal(await locked.inputValue(), client);
  assert(await locked.evaluate((el) => el.readOnly));
  assert.equal(await add.count(), 0);
  assert.equal(await picker.count(), 0);
  await locked.press("Enter");
  await page.locator("#pic_name").fill("B2 Revised Agent");
  await page.locator("#branch").fill("B2 Revised Branch");
  await page.locator("#notes").fill("B2 early edit");
  await page.locator("#notes").press("Enter");
  await page.waitForTimeout(400);
  await save.waitFor();
  await save.press("Space");
  const second = await verify("B2 early edit", "B2 Revised Agent", "B2 Revised Branch");
  assert.notEqual(first, second);
  assert(issued.equals(await pdf(first)));
  await observer.goto("/quotations/review/" + first);
  await observer.getByText("B2 creation", { exact: true }).waitFor();
  await observer.goto(href);
  await observer.getByText("Join the open Inquiry for " + client + ".").waitFor();
  await observer.reload();
  await observer.getByText("Join the open Inquiry for " + client + ".").waitFor();
  console.log("edit persisted, old note and issued PDF unchanged");
} finally {
  await browser.close();
}
