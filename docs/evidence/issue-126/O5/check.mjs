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
    await page.goto("/dashboard");
    await page.waitForURL((url) => url.pathname === "/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    page.setDefaultTimeout(12000);
    const main = page.locator(".workspace-page");
    const link = (path) => main.locator(`a[href="${path}"]`);
    const refs = main.locator("li a[href^='/quotations/review/']");
    const home = async () => {
      await page.goto("/dashboard");
      await refs.nth(2).waitFor();
      await link("/flights/audit").getByText("2").waitFor();
      await link("/quotations/duplicates").getByText("0").waitFor();
      await link("/quotations").getByText("3").waitFor();
    };
    await home();
    for (const theme of ["light", "dark"]) {
      if ((await page.locator("html.dark").count()) !== Number(theme === "dark"))
        await page.getByLabel("Toggle theme").click();
      await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a instanceof CSSTransition)
            .map((a) => a.finished),
        ),
      );
      for (const width of [1440, 768, 390, 320]) {
        await page.setViewportSize({ width, height: 844 });
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
        assert.deepEqual(
          await main
            .locator("*")
            .evaluateAll((nodes) =>
              nodes
                .filter((n) => n.clientWidth > 1 && n.scrollWidth > n.clientWidth + 1)
                .map((n) => n.tagName),
            ),
          [],
        );
        if (width !== 320 && width !== 1440) continue;
        if (!(await page.evaluate(() => !!window.axe)))
          await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
        const issues = await main.evaluate(async (el) =>
          (
            await window.axe.run(el, {
              runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
            })
          ).violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
        );
        assert.deepEqual(issues, []);
        assert.match(await main.ariaSnapshot(), /link "View saved drafts"/);
        await link("/quotations/create").focus();
        for (const a of (await main.locator("a").all()).slice(1)) {
          await page.keyboard.press(engine === webkit ? "Alt+Tab" : "Tab");
          assert(
            await a.evaluate(
              (el) =>
                el === document.activeElement &&
                el.matches(":focus-visible") &&
                getComputedStyle(el).outlineStyle !== "none",
            ),
            await a.innerText(),
          );
        }
      }
      console.log(theme, "keyboard, layout and axe passed");
    }
    const references = await refs.allTextContents();
    const targets = await refs.evaluateAll((nodes) => nodes.map((n) => n.href));
    for (const path of ["/quotations", "/quotations?status=draft"]) {
      await link(path).press("Enter");
      await page.waitForURL((url) => url.pathname + url.search === path);
      const rows = page.locator("tbody th a").filter({ hasText: /^\d+H-/ });
      await rows.nth(2).waitFor();
      assert.deepEqual(await rows.allTextContents(), references);
      assert.deepEqual(await rows.evaluateAll((nodes) => nodes.map((n) => n.href)), targets);
      if (path.includes("?"))
        assert.equal(await page.getByLabel("Status", { exact: true }).inputValue(), "draft");
      await home();
    }
    await link("/quotations/duplicates").click();
    await page.getByText("No duplicates found!").waitFor();
    await home();
    await link("/flights/audit").click();
    await page.getByRole("button", { name: /All flights\s*2/ }).waitFor();
    await home();
    for (const target of [
      refs.first(),
      main.locator("li a[href^='/clients/']").first(),
      link("/clients/create"),
      link("/quotations/create"),
    ]) {
      const path = await target.getAttribute("href");
      await target.click();
      await page.waitForURL((url) => url.pathname === path);
      await page.getByRole("heading").first().waitFor();
      await home();
    }
    console.log("List counts, references and destinations passed");
    let fault;
    let hold;
    await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", (socket) => {
      const server = socket.connectToServer();
      socket.onMessage((message) => {
        const request = JSON.parse(message);
        for (const change of request.modifications ?? []) {
          if (fault && change.udfPath === fault) change.args = [{ invalid: true }];
        }
        const send = () => server.send(JSON.stringify(request));
        if (
          hold &&
          (hold.length ||
            request.modifications?.some((change) => change.udfPath === "quotations:listPaginated"))
        )
          hold.push(send);
        else send();
      });
    });
    hold = [];
    await page.goto("/dashboard");
    await main.getByText("Loading recent quotations…").waitFor();
    assert.equal(await refs.count(), 0);
    for (const send of hold) send();
    hold = undefined;
    await refs.nth(2).waitFor();
    for (fault of ["quotations:listPaginated", "quotations:countDuplicateGroups", "packageFlights:count"]) {
      await page.reload();
      await main.getByText("Unavailable", { exact: true }).waitFor();
      if (fault === "quotations:listPaginated") await main.getByRole("alert").waitFor();
      else await refs.nth(2).waitFor();
      if (fault !== "packageFlights:count") await link("/flights/audit").getByText("2").waitFor();
      if (fault !== "quotations:countDuplicateGroups")
        await link("/quotations/duplicates").getByText("0").waitFor();
    }
    fault = undefined;
    await home();
    console.log("Loading and isolated failures passed");
  } finally {
    await browser.close();
  }
}
