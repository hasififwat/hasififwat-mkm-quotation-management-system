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
      viewport: { width: 390, height: 844 },
    });
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    page.setDefaultTimeout(10000);
    await page.setViewportSize({width:320,height:844});
    let pending;
    await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
      const server = socket.connectToServer();
      server.onMessage(message => {
        if (pending) pending.push(() => socket.send(message));
        else socket.send(message);
      });
    });
    const params = () => new URL(page.url()).searchParams;
    const link = name => page.getByRole("link", {name,exact:true});
    const button = name => page.getByRole("button", {name,exact:true});
    const rows = page.locator("tbody th[scope=row]");
    const loaded = async () => {
      await rows.first().waitFor();
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
    };
    for (const path of ["/clients","/quotations"]) {
      pending = [];
      await page.goto(path);
      await page.getByText("Loading " + path.slice(1) + "…").first().waitFor({state:"attached"});
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth),320);
      for (const send of pending) send();
      pending = undefined;
      await loaded();
      const original = await rows.allTextContents();
      assert.equal(original.length,10);
      await button("Next").click();
      await page.waitForURL(url => url.searchParams.has("cursor"));
      const direct = page.url();
      await page.goto("/packages");
      await page.goto(direct);
      await loaded();
      await page.reload();
      await loaded();
      await button("Previous").click();
      await page.waitForURL("**" + path);
      await rows.nth(9).waitFor();
      await loaded();
      assert.deepEqual(await rows.allTextContents(), original);
      await page.goBack();
      await page.waitForURL(direct);
      await loaded();
      await link("First page").click();
      await page.waitForURL("**" + path);
      await rows.nth(9).waitFor();
      await loaded();
      await page.goto(path + "?cursor=invalid");
      await page.getByRole("alert").filter({hasText:/load/i}).first().waitFor();
      await link("First page").click();
      await loaded();
      console.log(path,"loading, direct, reload, previous, Back, first and error recovery passed");
    }
    await page.goto("/clients");
    const create = link("Create quote for Aina Sample");
    const id = (await link("View client and history for Aina Sample").getAttribute("href")).split("/").pop();
    assert.equal(await create.getAttribute("href"),"/quotations/create?client_id=" + id);
    await create.press("Enter");
    await page.waitForURL("**/quotations/create?client_id=" + id);
    await page.getByText("Aina Sample",{exact:true}).first().waitFor();
    await page.goto("/quotations");
    await link("Duplicates").press("Enter");
    await page.waitForURL("**/quotations/duplicates");
    await page.getByText("No duplicates found!").waitFor();
    console.log("Prefill and duplicate links passed");
    await page.goto("/quotations?sort=created_at&dir=asc");
    await loaded();
    const status = page.getByRole("combobox",{name:"Status"});
    const pkg = page.getByRole("combobox",{name:"Package"});
    const search = page.getByRole("searchbox");
    await status.focus();
    await page.keyboard.press(engine === webkit ? "Alt+Tab" : "Tab");
    assert(await pkg.evaluate(el=>el.matches(":focus-visible")));
    await pkg.selectOption(fixture.packageId);
    await page.waitForURL(url=>url.searchParams.has("package_id"));
    await status.selectOption("draft");
    await page.waitForURL(url=>url.searchParams.has("status"));
    await loaded();
    assert.equal(await page.locator("tbody").getByText("Draft",{exact:true}).count(),10);
    await button("Next").click();
    await page.waitForURL(url=>url.searchParams.has("cursor"));
    await loaded();
    assert.equal(await rows.count(),3);
    for (const width of [552, 600, 825, 850, 900, 950, 1024]) {
      await page.setViewportSize({ width, height:844 });
      assert(await search.evaluate(el => el.clientWidth >= 180 && el.getBoundingClientRect().right <= innerWidth));
    }
    await page.setViewportSize({width:320,height:844});
    await page.reload();
    await loaded();
    assert.equal(await rows.count(),3);
    await link("Archived families").click();
    await page.getByText("No quotations found.").waitFor();
    assert(!params().has("cursor"));
    assert.equal(params().get("status"),"draft");
    assert.equal(params().get("package_id"),fixture.packageId);
    assert.equal(params().get("sort"),"created_at");
    assert.equal(params().get("dir"),"asc");
    await page.goBack();
    await loaded();
    assert.equal(await rows.count(),3);
    await status.selectOption("active");
    await page.waitForURL(url=>url.searchParams.get("status")==="active");
    await loaded();
    assert(!params().has("cursor"));
    assert.equal(await rows.count(),2);
    await search.pressSequentially("Aina",{delay:10});
    await pkg.selectOption("");
    await page.waitForURL(url=>url.searchParams.get("q")==="Aina");
    assert(!params().has("package_id"));
    await loaded();
    assert.equal(await rows.count(),4);
    await link("History").click();
    await page.waitForURL(url=>url.searchParams.get("visibility")==="history");
    assert.equal(params().get("q"),"Aina");
    await search.fill("pending");
    await page.goBack();
    await page.waitForTimeout(800);
    assert.equal(await search.inputValue(),"Aina");
    assert(!params().has("visibility"));
    console.log("Combined filters, paging, tab reset and pending search passed");
  } finally {
    await browser.close();
  }
}
