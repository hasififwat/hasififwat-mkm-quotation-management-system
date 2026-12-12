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
assert(["before", "after", "check", "failure"].includes(output));
if (["before", "after"].includes(output)) await mkdir(output);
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
    if (output === "failure") {
      socket.onMessage(message => {
        const request = JSON.parse(message);
        for (const change of request.modifications ?? []) {
          if (change.udfPath === "inquiries:forClient") change.args = [{ client_id: "invalid" }];
        }
        server.send(JSON.stringify(request));
      });
    }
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
  page.setDefaultTimeout(8000);
  const search = page.getByRole("searchbox", { name: "Search clients" });
  const button = name => page.getByRole("button", { name });
  const expand = button("Expand quotations for Aina Sample");
  const open = button("Collapse quotations for Aina Sample");
  const go = async () => {
    await page.goto("/clients");
    await expand.waitFor();
  };
  const params = () => new URL(page.url()).searchParams;
  const agent = button(/^Agent/);
  const select = name => page.getByRole("switch", { name: "Filter by " + name }).click();
  const checkSearch = async () => {
    await go();
    await search.pressSequentially("Sample", { delay: 12 });
    await agent.click();
    await select("Agent A");
    await page.waitForURL(url => url.searchParams.has("pic"));
    assert.equal(params().get("q"), null);
    await page.waitForURL(url => url.searchParams.get("q") === "Sample");
    assert.deepEqual(params().getAll("pic"), ["Agent A"]);
    await select("Agent B");
    await page.waitForURL(url => url.searchParams.getAll("pic").length === 2);
    await page.keyboard.press("Escape");
    await page.reload();
    await expand.waitFor();
    assert.deepEqual(params().getAll("pic"), ["Agent A", "Agent B"]);
    assert.equal(await search.inputValue(), "Sample");
    await search.fill("Idris");
    await page.goBack();
    await page.waitForTimeout(850);
    console.log("Back across agent change", params().get("q"), params().getAll("pic"), await search.inputValue());
    if (output !== "before") {
      assert.equal(params().get("q"), "Sample");
      assert.equal(await search.inputValue(), "Sample");
      assert.deepEqual(params().getAll("pic"), ["Agent A"]);
    }
    await go();
    await search.fill("000-000-0001");
    await page.getByText("Showing 1–1 of 1").waitFor();
    await button("Expand quotations for Idris Sample").waitFor();
    await search.fill("Sample");
    await page.goBack();
    await page.waitForTimeout(850);
    assert.equal(await search.inputValue(), "");
    assert.equal(params().toString(), "");
    console.log("Search, filters, reload and Back across search change passed");
  };
  if (output !== "failure") await checkSearch();
  const details = page.getByRole("region", { name: "Client quotations" });
  const directory = page.getByRole("region", { name: "Client directory" });
  const checkWidth = async () => {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    if (output === "before") return;
    const overflow = await directory.locator("*").evaluateAll(nodes => nodes.filter(el =>
      el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("input")
    ).map(el => [el.tagName, el.className, el.clientWidth, el.scrollWidth]));
    assert.deepEqual(overflow, []);
  };
  if (["before", "after"].includes(output)) {
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await page.getByLabel("Toggle theme").click();
      for (const [width, height] of [[1440, 950], [768, 1024], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await go();
        await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
        await page.keyboard.press("Tab");
        await expand.focus();
        for (const state of ["collapsed", "expanded"]) {
          if (state === "expanded") {
            await page.keyboard.press("Enter");
            await details.getByText("Open Inquiry").waitFor();
            await details.getByRole("link", { name: /^Preview quotation/ }).nth(2).waitFor();
            assert(await open.evaluate(el => document.getElementById(el.getAttribute("aria-controls"))?.contains(document.querySelector('[aria-label="Client quotations"]'))));
          }
          assert(await (state === "expanded" ? open : expand).evaluate(el => el.matches(":focus-visible")));
          await page.evaluate(async () => {
            await document.fonts.ready;
            window.scrollTo(0, 0);
          });
          await page.mouse.move(0, 0);
          await checkWidth();
          const name = `clients-${state}-${theme}-${width}x${height}`;
          console.log(name);
          await page.screenshot({
            path: `${output}/${name}.png`, animations: "disabled",
            mask: [page.getByText(account.email, { exact: true })], maskColor: "#778899",
            style: "nextjs-portal { display: none !important }",
          });
        }
        await page.keyboard.press("Space");
        await expand.waitFor();
        assert(await expand.evaluate(el => el === document.activeElement));
      }
    }
  }
  if (output === "failure") {
    await go();
    await expand.press("Enter");
    assert.equal(await details.getByRole("alert").innerText(), "Unable to load Inquiries.");
    assert.equal(await details.getByRole("link", { name: /^Preview quotation/ }).count(), 1);
    await details.getByText("RM 4,800.00").waitFor();
    console.log("Standalone history survived inquiry failure");
  }
  if (output === "after" || output === "check") {
    await go();
    const next = button(/^Next$/);
    const previous = button(/^Previous$/);
    await next.click();
    await page.waitForURL(url => url.searchParams.has("cursor"));
    await button(/Expand quotations for Revision History Fixture/).waitFor();
    assert.equal(await button(/^Expand quotations/).count(), 4);
    await previous.click();
    await expand.waitFor();
    assert.equal(params().toString(), "");
    await search.fill("Sample");
    await page.getByText("Showing 1–10 of 13").waitFor();
    await next.click();
    await page.getByText("Showing 11–13 of 13").waitFor();
    assert.equal(params().get("offset"), "10");
    assert.equal(await button(/^Expand quotations/).count(), 3);
    await previous.click();
    await page.getByText("Showing 1–10 of 13").waitFor();
    assert(!params().has("offset"));
    await expand.press("Enter");
    await details.getByText("Standalone quotations").waitFor();
    for (const amount of ["RM 3,600.00", "RM 2,400.00", "RM 4,800.00"]) await details.getByText(amount).waitFor();
    const previews = details.getByRole("link", { name: /^Preview quotation/ });
    assert.equal(await previews.count(), 3);
    for (const preview of await previews.all()) {
      const ref = (await preview.getAttribute("aria-label")).slice("Preview quotation ".length);
      const href = await preview.getAttribute("href");
      assert.match(href, /^\/quotations\/review\/.+/);
      assert.equal(await details.getByText(ref, { exact: true }).getAttribute("href"), href);
      assert.equal(await details.getByLabel("Edit quotation " + ref).getAttribute("href"), href.replace("/review/", "/edit/"));
    }
    await page.keyboard.press("Tab");
    const profile = page.getByRole("link", { name: "View client and history for Aina Sample" });
    assert(await profile.evaluate(el => el.matches(":focus-visible")));
    assert.match(await profile.getAttribute("href"), /^\/clients\/.+/);
    for (const width of [320, 360, 390, 480, 640, 704, 768, 900, 1024, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      await checkWidth();
      assert.equal(await directory.getByRole("columnheader").count(), 6);
      assert.equal(await directory.getByRole("rowheader").count(), 10);
      assert(await directory.evaluate(el => {
        const ids = [...el.querySelectorAll("[id]")].map(node => node.id);
        return ids.length === new Set(ids).size;
      }));
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await button("Expand quotations for Idris Sample").press("Space");
    await expand.waitFor();
    assert.equal(await details.count(), 1);
    await details.getByText("Agent B").waitFor();
    await button("Expand quotations for Nur Sample").press("Enter");
    await details.getByText("No current quotations for this client.").waitFor();
    assert.match(await details.getByRole("link", { name: "Create quotation" }).getAttribute("href"), /create\?client_id=.+/);
    await agent.press("Enter");
    await page.getByRole("switch", { name: "Filter by Agent A" }).press("Space");
    await page.waitForURL(url => url.searchParams.has("pic"));
    await details.waitFor({ state: "hidden" });
    await page.getByText("Clear filter").click();
    await page.waitForURL(url => !url.searchParams.has("pic"));
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert(await agent.evaluate(el => el === document.activeElement));
    await go();
    pending = [];
    await search.fill("absent");
    await page.locator('table[aria-busy="true"]').waitFor();
    await directory.getByText("Loading clients…").waitFor({ state: "attached" });
    for (const send of pending) send();
    pending = undefined;
    await page.getByText("No clients match the current filters.").waitFor();
    await page.goto("/clients?cursor=invalid");
    await directory.getByRole("alert").waitFor();
    await directory.getByText("Unavailable").waitFor();
    await go();
    await profile.click();
    await page.getByRole("heading", { name: "Aina Sample", exact: true }).waitFor();
    await go();
    await expand.press("Enter");
    const ref = (await previews.first().getAttribute("aria-label")).slice("Preview quotation ".length);
    await previews.first().click();
    await page.getByRole("heading", { name: ref, exact: true }).waitFor();
    await go();
    await expand.press("Enter");
    await details.getByLabel("Edit quotation " + ref).click();
    await page.getByRole("heading", { name: "Edit Quotation", exact: true }).first().waitFor();
    console.log("Profile, saved preview and edit opened");
    console.log("Paging, records, controls, layout, loading, empty and error passed");
  }
} finally {
  await browser.close();
}
