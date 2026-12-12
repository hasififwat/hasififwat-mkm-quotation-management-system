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
  let pending;
  await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
    const server = socket.connectToServer();
    server.onMessage(message => {
      if (pending) pending.push(() => socket.send(message));
      else socket.send(message);
    });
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
        const open = page.getByRole("button", { name: label.replace("Expand", "Collapse") });
        await open.waitFor();
        assert(await open.evaluate(el => el === document.activeElement));
        assert.equal(await open.getAttribute("aria-expanded"), "true");
        if (output === "after") {
          assert(await open.evaluate(el => !!document.getElementById(el.getAttribute("aria-controls"))));
        }
        await capture(list + "-expanded");
        await page.keyboard.press("Space");
        await toggle.waitFor();
        assert(await toggle.evaluate(el => el === document.activeElement));
        const clients = list === "clients";
        const trigger = page.getByRole("button", { name: clients ? "Agent" : "Fields" });
        await trigger.press("Enter");
        const menu = page.getByRole("dialog");
        const input = menu.getByRole("textbox");
        await input.waitFor();
        await page.waitForFunction(() => document.activeElement?.closest('[role="dialog"]'));
        await input.press("Tab");
        const choice = menu.getByRole("switch").first();
        assert(await choice.evaluate(el => el === document.activeElement));
        await capture(list + "-options");
        await page.keyboard.press("Space");
        if (clients) {
          await page.waitForURL(url => url.searchParams.has("pic"));
          await menu.getByText("Clear filter").click();
          await page.waitForURL("**/clients");
        } else {
          await page.getByRole("columnheader", { name: "Ref No." }).waitFor({ state: "hidden" });
          await menu.getByText("Hide All").click();
          assert.equal(await page.getByRole("columnheader").count(), 2);
          await menu.getByText("Show All").click();
          await page.getByRole("columnheader", { name: "Ref No." }).waitFor();
        }
        await page.keyboard.press("Escape");
        await menu.waitFor({ state: "hidden" });
        assert(await trigger.evaluate(el => el === document.activeElement));
        pending = [];
        await page.getByRole("searchbox").fill("absent");
        await page.waitForURL(url => url.searchParams.get("q") === "absent");
        await page.locator('table[aria-busy="true"], tbody[aria-busy="true"]').waitFor();
        await capture(list + "-loading");
        for (const send of pending) send();
        pending = undefined;
        await page.getByText(clients ? "No clients match the current filters." : "No quotations found.").waitFor();
        if (output === "after") {
          assert.equal(await page.getByRole("table").getByRole("status").count(), 1);
        }
        await capture(list + "-empty");
      }
      await page.goto("/clients?cursor=invalid");
      await page.getByText("Unable to load clients.").waitFor();
      await capture("clients-failed");
    }
  }
  if (output === "after") {
    await page.goto("/clients?q=revision&offset=0");
    await page.getByRole("link", { name: "View client and history" }).waitFor();
    const agent = page.getByRole("button", { name: "Agent" });
    await agent.press("Enter");
    const search = page.getByRole("dialog").getByRole("textbox");
    await search.fill("VERIF");
    await page.getByRole("switch", { name: "Filter by Revision Verification" }).press("Enter");
    await page.waitForURL(url => url.searchParams.get("pic") === "Revision Verification");
    const params = new URL(page.url()).searchParams;
    assert.equal(params.get("q"), "revision");
    assert(!params.has("offset"));
    await page.keyboard.press("Escape");
    await agent.press("Enter");
    assert.equal(await search.inputValue(), "VERIF");
    await page.keyboard.press("Escape");
    await page.reload();
    await page.getByRole("link", { name: "View client and history" }).waitFor();
    await page.goto("/quotations?sort=created_at&dir=asc");
    await page.getByRole("link", { name: fixture.reference }).waitFor();
    await page.getByRole("button", { name: "Fields" }).press("Enter");
    await search.fill("AMO");
    assert.equal(await page.getByRole("switch").count(), 1);
    await page.getByRole("switch", { name: "Amount" }).press("Space");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Expand quotation details" }).press("Space");
    await page.getByText("Group discount").waitFor();
    assert.equal(await page.locator("tr[id] > td[colspan]").getAttribute("colspan"), "6");
    assert.equal(new URL(page.url()).search, "?sort=created_at&dir=asc");
    await page.getByRole("button", { name: "Open menu" }).press("Enter");
    const menu = page.getByRole("menu");
    for (const name of ["Preview", "Family history", "Edit current", "Archive family"]) {
      await menu.getByText(name, { exact: true }).waitFor();
    }
    await page.keyboard.press("Escape");
    await page.getByRole("link", { name: "Archived families" }).click();
    await page.waitForURL("**/quotations?visibility=archived");
    await page.getByText("No quotations found.").waitFor();
    await page.goBack();
    await page.getByRole("link", { name: fixture.reference }).waitFor();
    assert.equal(new URL(page.url()).search, "?sort=created_at&dir=asc");
    console.log("Filter persistence, visible columns, current actions, archived tab and Back passed.");
  }
} finally {
  await browser.close();
}
