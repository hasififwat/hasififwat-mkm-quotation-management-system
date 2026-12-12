import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  console.log("Fixture base", run.sourceCommit, browser.version());
  const context = await browser.newContext({
    baseURL: `http://127.0.0.1:${port}`,
    timezoneId: "Asia/Kuala_Lumpur",
    locale: "en-US",
    colorScheme: "light",
  });
  const page = await context.newPage();
  let pending;
  let failure = false;
  let missing = false;
  await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
    const server = socket.connectToServer();
    socket.onMessage(message => {
      const request = JSON.parse(message);
      for (const change of request.modifications ?? []) {
        if (failure && change.udfPath === "quotations:getItemsByQuotationId") change.args = [{}];
      }
      server.send(JSON.stringify(request));
    });
    server.onMessage(message => {
      const response = JSON.parse(message);
      for (const change of response.modifications ?? []) {
        if (!missing) continue;
        const row = change.value?.page?.[0];
        if (row?.quotation_number) Object.assign(row, {
          is_stale: true, flight_snapshot: null, package_provenance: "live_catalog",
          branch: "", pic_name: "", total_amount: null, status: "closed",
        });
        if (Array.isArray(change.value) && change.value[0]?.item_type) change.value = [];
      }
      const send = () => socket.send(JSON.stringify(response));
      if (pending) pending.push(send);
      else send();
    });
  });
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  page.setDefaultTimeout(10000);
  await page.setViewportSize({ width: 320, height: 844 });
  const table = page.getByRole("table", { name: "Quotations" });
  const button = name => page.getByRole("button", { name });
  const refs = table.locator("tbody th a:first-child").filter({ hasText: /^\d+H-/ });
  const toggle = button(/quotation details for/).first();
  const go = async (query = "") => {
    await page.goto("/quotations" + query);
    await toggle.waitFor();
  };
  await go();
  const first = table.locator("tbody tr").first();
  const href = await refs.first().getAttribute("href");
  assert.equal(await first.getByText("Preview").getAttribute("href"), href);
  assert.match(await first.getByText("Aina Sample").getAttribute("href"), /^\/clients\//);
  await button(/Open menu/).first().press("Enter");
  const menu = page.getByRole("menu");
  await menu.getByText("Family history").waitFor();
  assert.match(await menu.innerText(), /Edit current/);
  assert.doesNotMatch(await menu.innerText(), /Archive/);
  await page.keyboard.press("Escape");
  await toggle.press("Enter");
  const panel = table.locator("tr[id] td");
  await panel.getByText("Triple").waitFor();
  const fields = button(/^Fields/);
  await fields.press("Enter");
  await page.getByRole("switch", { name: "Package" }).press("Space");
  assert.equal(await panel.getAttribute("colspan"), "6");
  await button("Hide All").click();
  assert.equal(await panel.getAttribute("colspan"), "2");
  assert.equal(await first.locator("td").count(), 2);
  await button("Show All").click();
  assert.equal(await panel.getAttribute("colspan"), "7");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.textContent.includes("Fields"));
  console.log("Fields and inquiry actions passed");
  const original = await refs.allTextContents();
  assert.equal(original.length, 10);
  await button(/^Next$/).click();
  await page.waitForURL(url => url.searchParams.has("cursor"));
  await table.getByText(fixture.reference, { exact: true }).waitFor();
  assert.equal(await refs.count(), 7);
  assert((await refs.allTextContents()).every(ref => !original.includes(ref)));
  await button("Previous").click();
  await page.waitForURL("**/quotations");
  await toggle.waitFor();
  assert.deepEqual(await refs.allTextContents(), original);
  await go("?sort=created_at&dir=asc&package_id=" + fixture.packageId);
  assert.equal(await refs.first().innerText(), fixture.reference);
  await button(/^Next$/).click();
  await page.waitForURL(url => url.searchParams.has("cursor"));
  await toggle.waitFor();
  assert.equal(await refs.count(), 5);
  const search = page.getByRole("searchbox");
  await search.fill("idris");
  await table.getByText("Idris Sample").waitFor();
  await page.waitForURL(url => url.searchParams.get("q") === "idris" && !url.searchParams.has("cursor"));
  assert.equal(new URL(page.url()).searchParams.get("package_id"), fixture.packageId);
  pending = [];
  await search.fill("absent");
  await table.locator('tbody[aria-busy="true"]').waitFor();
  for (const send of pending) send();
  pending = undefined;
  await table.getByText("No quotations found.").waitFor();
  await page.goto("/quotations?cursor=invalid");
  await page.getByText(/Could not load quotations/).waitFor();
  console.log("Paging, filter, loading, empty and invalid cursor passed");
  failure = true;
  await go();
  await toggle.press("Enter");
  await panel.getByText(/Could not load rooms/).waitFor();
  await panel.getByText(/47,940/).waitFor();
  failure = false;
  missing = true;
  await go();
  await first.getByText(/Some saved details may be missing/).waitFor();
  await toggle.press("Enter");
  await panel.getByText("No rooms recorded").waitFor();
  assert.doesNotMatch(await panel.innerText(), /KUL-JED|AIRLINES/);
  assert.equal(await table.evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  assert.match(await panel.innerText(), /Unavailable/);
  assert.doesNotMatch(await first.innerText(), /Edit current|winter itinerary/);
  missing = false;
  console.log("Injected item failure and missing snapshot passed");
  await go("?q=winter");
  assert.equal(await refs.count(), 2);
  await refs.first().click();
  await page.getByRole("heading", { name: original[0], exact: true }).waitFor();
  await go();
  await first.getByText("Aina Sample").click();
  await page.getByRole("heading", { name: "Aina Sample", exact: true }).waitFor();
  await go();
  await first.getByText("Edit current").click();
  await page.getByRole("heading", { name: "Edit Quotation", exact: true }).first().waitFor();
  console.log("Package search, review, profile and edit opened");
  if (process.argv.includes("--archive")) {
    await go("?q=" + fixture.reference);
    assert.equal(await refs.count(), 1);
    const second = await page.context().newPage();
    await second.goto("/quotations?visibility=archived");
    await second.getByText("No quotations found.").waitFor();
    for (const confirm of [false, true]) {
      await button(/Open menu/).first().click();
      page.once("dialog", dialog => confirm ? dialog.accept() : dialog.dismiss());
      await menu.getByText("Archive family").click();
      if (!confirm) await refs.first().waitFor();
    }
    await table.getByText("No quotations found.").waitFor();
    await second.getByText(fixture.reference, { exact: true }).waitFor();
    await second.reload();
    await second.getByText(fixture.reference, { exact: true }).waitFor();
    for (const view of ["Archived families", "History"]) {
      await page.getByRole("navigation", { name: "Quotation views" }).getByText(view).click();
      await table.getByText(fixture.reference, { exact: true }).waitFor();
      await button(/Open menu/).first().click();
      await menu.getByText("Family history").waitFor();
      assert.doesNotMatch(await menu.innerText(), /Archive|Edit current/);
      await page.keyboard.press("Escape");
    }
    console.log("Archive persisted across tabs, reload and history");
  }
} finally {
  await browser.close();
}
