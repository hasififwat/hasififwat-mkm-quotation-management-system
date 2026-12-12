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
assert.equal(run.url, "http://127.0.0.1:15012");
assert.equal(port, 3913);
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3913",
    viewport: { width: 390, height: 844 },
  });
  context.setDefaultTimeout(10000);
  const page = await context.newPage();
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  const path = "/quotations/duplicates";
  const mock = await context.newPage();
  let release;
  await mock.routeWebSocket("ws://127.0.0.1:15012/**", (socket) => {
    const server = socket.connectToServer();
    const pending = [];
    let paused = false;
    socket.onMessage((message) => {
      const request = JSON.parse(message);
      for (const change of request.modifications ?? []) {
        if (change.udfPath === "quotations:findDuplicates") {
          change.args = [{ unexpected: true }];
          paused = true;
          release = () => {
            paused = false;
            for (const next of pending.splice(0)) server.send(next);
          };
        }
      }
      if (paused) pending.push(JSON.stringify(request));
      else server.send(JSON.stringify(request));
    });
  });
  await mock.goto(path);
  await mock.getByText(/Loading duplicate quotations/).waitFor({ state: "attached" });
  for (let i = 0; !release && i < 80; i++) await mock.waitForTimeout(100);
  assert(release);
  release();
  await mock.getByText(/Unable to load duplicate quotations/).waitFor();
  assert.equal(await mock.getByRole("button", { name: /Archive/ }).count(), 0);
  await mock.close();
  console.log("Held read and injected query failure passed");
  await page.goto(path);
  const older = "1448H-0002",
    newer = "1448H-0003";
  const button = (tab, ref) => tab.getByRole("button", { name: "Archive " + ref });
  const confirm = (tab) => tab.getByRole("dialog").getByRole("button", { name: "Archive", exact: true });
  await button(page, newer).waitFor();
  const links = await page
    .locator("article a")
    .evaluateAll((nodes) => Object.fromEntries(nodes.map((n) => [n.innerText, n.pathname])));
  if (process.argv[2] === "archive") {
    const other = await context.newPage();
    await other.goto(path);
    await button(other, older).click();
    await button(page, newer).click();
    await confirm(page).click();
    const status = page.getByText("Archived " + newer + ".");
    await status.waitFor();
    await page.waitForFunction((el) => el === document.activeElement, await status.elementHandle(), {
      timeout: 3000,
    });
    await other.getByText(/The comparison changed/).waitFor();
    assert(await confirm(other).isDisabled());
    await other.keyboard.press("Escape");
    for (const tab of [page, other]) {
      await tab.reload();
      await tab.getByText("No duplicates found!").waitFor();
      assert.equal(await tab.locator("article").count(), 0);
    }
    for (const [url, ref, absent] of [
      ["/quotations", older, newer],
      ["/quotations?visibility=archived", newer, older],
    ]) {
      await other.goto(url);
      for (let pass = 0; pass < 2; pass++) {
        if (pass) await other.reload();
        const link = other.getByRole("link", { name: ref, exact: true });
        await link.waitFor();
        assert.equal(await link.getAttribute("href"), links[ref]);
        assert.equal(await other.getByText(absent, { exact: true }).count(), 0);
      }
      await other.goto(links[ref]);
      await other.getByText(new RegExp(ref)).first().waitFor();
      await other.reload();
      await other.getByText(new RegExp(ref)).first().waitFor();
    }
    console.log("Archived newer record, stale peer disabled, lists and reopened records passed after reload");
  }
} finally {
  await browser.close();
}
