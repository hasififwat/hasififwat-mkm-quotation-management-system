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
const mode = process.argv[2];
assert(["seed", "before", "after", "check", "failure", "writes"].includes(mode));
if (mode === "seed") {
  const { ConvexHttpClient } = await import("./source/node_modules/convex/dist/esm/browser/index.js");
  const { api } = await import("./source/convex/_generated/api.js");
  const { form, normalize } = await import("./source/scripts/helpers/submission-fixtures.mjs");
  const client = new ConvexHttpClient(run.url);
  const login = await client.action(api.auth.signIn, { provider: "password", params: { ...account, flow: "signIn" } });
  client.setAuth(login.tokens.token);
  const original = await client.query(api.packages.listWithRooms, {});
  assert.deepEqual(original.map(p => p._id), [fixture.packageId]);
  const base = normalize(form());
  const { packageDocId } = await client.mutation(api.packages.createPackage, { payload: {
    ...base, name: "Safa Family", season: "School holidays", status: "published",
    rooms: [
      { room_type: "Double", price: 7120.55, enabled: true },
      { room_type: "Triple", price: 0, enabled: true },
      { room_type: "Quad", price: 100, enabled: false },
    ],
  } });
  await client.mutation(api.packageFlights.addFlight, {
    package_id: packageDocId, source: "sync", month: "FEB", dep_flight: "SAUDIA", ret_flight: "SV 42",
    departure_date: "2027-02-01", departure_sector: "KUL-JED",
    return_date: "2027-02-12", return_sector: "MED-KUL",
  });
  await client.mutation(api.packages.createPackage, { payload: {
    ...base, name: "Empty sample", flights: [], rooms: [],
  } });
  process.exit(0);
}

for (const engine of mode === "check" ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    console.log(mode, engine.name(), browser.version());
    const context = await browser.newContext({
      baseURL: `http://127.0.0.1:${port}`, timezoneId: "Asia/Kuala_Lumpur", locale: "en-US",
      viewport: { width: 1440, height: 950 }, colorScheme: "light",
    });
    const page = await context.newPage();
    const button = name => page.getByRole("button", { name });
    const link = name => page.getByRole("link", { name });
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await button("Login").click();
    await page.waitForURL("**/packages");
    const family = link("Safa Family");
    const path = await family.getAttribute("href");
    await family.click();
    const name = page.locator("#name");
    await name.waitFor();
    assert.equal(await name.inputValue(), "Safa Family");
    await page.addStyleTag({ content: "nextjs-portal { display: none !important }" });
    await page.evaluate(() => document.fonts.ready);
    page.setDefaultTimeout(10000);
    const region = page.getByRole("region", { name: "Saved package" });
    const summary = region.locator("summary");
    if (mode === "failure") {
      let release;
      const hold = new Promise(resolve => { release = resolve; });
      await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
        const server = socket.connectToServer();
        server.onMessage(async message => {
          await hold;
          socket.send(message);
        });
      });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.getByRole("status").filter({ hasText: "Loading package editor" }).waitFor();
      release();
      await region.waitFor();
      await page.goto("/packages/edit/invalid-fixture-id");
      await page.getByText("Could not load this package. Reload to try again.").waitFor();
      assert.equal(await name.count(), 0);
    }
    if (mode === "check") {
      const saved = await region.innerText();
      for (const label of ["School holidays", "2026/2027", "Disabled", "Linked flights (2)", "Manual", "Synced", "SV 42", "MED-KUL"]) assert(saved.includes(label), label);
      assert.match(saved, /RM\s*7,120\.55/);
      assert.match(saved, /RM\s*0\.00/);
      assert.doesNotMatch(saved, /100\.00/);
      for (const width of [1440,768,390,320]) {
        await page.setViewportSize({ width, height: 844 });
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
        assert.deepEqual(await region.locator("*").evaluateAll(nodes => nodes.filter(el =>
          el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1).map(el => el.tagName)), []);
        const tree = await region.ariaSnapshot();
        for (const label of ["Room rates per person", "Linked flights", "View quotations", "Flight audit", "opens in a new tab", "Disabled"]) assert(tree.includes(label), label);
      }
      if (engine === chromium) {
        const cdp = await context.newCDPSession(page);
        const { nodes } = await cdp.send("Accessibility.getFullAXTree");
        for (const label of ["View quotations", "Flight audit"]) assert(nodes.some(n => !n.ignored && n.role.value === "link" && n.name.value.includes(label)));
      } else {
        const session = page._connection.toImpl(page).delegate._session;
        const { root } = await session.send("DOM.getDocument");
        const { nodeIds } = await session.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector: "details a" });
        assert.equal(nodeIds.length, 2);
        for (const nodeId of nodeIds) {
          const { properties } = await session.send("DOM.getAccessibilityPropertiesForNode", { nodeId });
          assert.equal(properties.role, "link");
          assert(!properties.ignored);
        }
      }
      await name.fill("Unsaved family");
      await summary.press("Enter");
      assert(!await region.locator("dl").isVisible());
      await page.keyboard.press("Space");
      assert(await region.locator("dl").isVisible());
      assert(await summary.evaluate(el => el === document.activeElement));
      for (const [label, route] of [["View quotations", "/quotations"], ["Flight audit", "/flights/audit"]]) {
        await page.keyboard.press(engine === webkit ? "Alt+Tab" : "Tab");
        assert(await region.getByRole("link", { name: new RegExp(label) }).evaluate(el => {
          const rect = el.getBoundingClientRect();
          return el === document.activeElement && el.matches(":focus-visible") && getComputedStyle(el).outlineStyle !== "none"
            && el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
        }), label);
        const [other] = await Promise.all([context.waitForEvent("page"), page.keyboard.press("Enter")]);
        await other.waitForURL(`**${route}?package_id=${path.split("/").pop()}`);
        if (route === "/quotations") {
          await other.getByText("No quotations found.").waitFor();
        } else {
          await other.getByText("Showing 2 of 2 flights").waitFor();
          await other.reload();
          await other.getByText("Showing 2 of 2 flights").waitFor();
          await other.getByRole("link", { name: "Show all packages" }).click();
          await other.getByText("Showing 3 of 3 flights").waitFor();
        }
        await other.close();
        assert.equal(await name.inputValue(), "Unsaved family");
      }
      await page.goto("/packages");
      await link("Empty sample").click();
      await region.getByText("No rooms recorded.").waitFor();
      await region.getByText("No linked flights.").waitFor();
      await region.getByText("unpublished", { exact: true }).waitFor();
      await page.goto(`/packages/edit/${fixture.packageId}`);
      const [quotes] = await Promise.all([context.waitForEvent("page"), region.getByRole("link", { name: /View quotations/ }).click()]);
      await quotes.getByText(fixture.reference, { exact: true }).first().waitFor();
      await quotes.close();
    }
    if (mode === "writes") {
      await name.fill("X");
      await button("Next").click();
      await page.getByText("Package name must be at least 3 characters").waitFor();
      assert(await name.evaluate(el => el === document.activeElement));
      await name.fill("Safa Revised");
      await button("Pricing").click();
      await page.getByLabel("Double price").fill("7450.25");
      assert.match(await region.innerText(), /7,120\.55/);
      await button("Preview").click();
      await button("Save Package").click();
      await page.getByText("Package saved successfully.").waitFor();
      assert.equal(await region.count(), 0);
      const second = await context.newPage();
      await second.goto(path);
      for (const target of [second, page]) {
        if (target === page) await page.reload();
        const details = target.getByRole("region", { name: "Saved package" });
        await details.getByText("Safa Revised").waitFor();
        const text = await details.innerText();
        for (const value of ["7,450.25", "0.00", "Disabled", "School holidays", "Synced", "Manual", "SV 42"]) assert(text.includes(value), value);
      }
    }
    if (mode === "before" || mode === "after") {
      for (const theme of ["light", "dark"]) {
        if (theme === "dark") await page.getByLabel("Toggle theme").click();
        await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
        for (const [width, height] of [[1440,950],[768,1024],[390,844]]) {
          await page.setViewportSize({ width, height });
          await name.focus();
          await page.evaluate(() => window.scrollTo(0,0));
          await page.waitForTimeout(300);
          await page.screenshot({
            path: `${mode}/details-${theme}-${width}x${height}.png`,
            animations: "disabled", mask: [page.getByText(account.email, { exact: true })], maskColor: "#778899",
          });
        }
      }
    }
  } finally { await browser.close(); }
}
