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
    const ids = { ...JSON.parse(await readFile("ids.json")), ...JSON.parse(await readFile("cases.json")) };
    const review = (key) => "/quotations/review/" + ids[key];
    const history = (key) => "/quotations/" + ids[key] + "/history";
    const article = page.locator("article");
    const tab = (name) => page.getByRole("tab", { name });
    const overview = tab("Overview");
    const timeline = tab("Revision History");
    const link = (name) => article.getByRole("link", { name });
    const focus = async (loc) =>
      page.waitForFunction((el) => el === document.activeElement, await loc.elementHandle(), {
        timeout: 2000,
      });
    async function fit() {
      for (const [width, height] of [
        [1440, 950],
        [768, 1024],
        [390, 844],
        [320, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        assert.equal(
          await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          0,
          String(width),
        );
        const overflow = await article
          .locator("*")
          .evaluateAll((nodes) =>
            nodes
              .filter(
                (el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("iframe"),
              )
              .map((el) => [el.tagName, el.className, el.clientWidth, el.scrollWidth]),
          );
        assert.deepEqual(overflow, []);
      }
    }
    async function accessibility() {
      await page.waitForTimeout(400);
      if (!(await page.evaluate(() => !!window.axe)))
        await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
      const violations = await page.evaluate(async () =>
        (
          await window.axe.run(document.querySelector("article"), {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => [n.target, n.failureSummary])]),
      );
      assert.deepEqual(violations, []);
      const selected = page.locator("article [role=tab][aria-selected=true]");
      const name = await selected.innerText();
      if (engine === chromium) {
        const session = await page.context().newCDPSession(page);
        const { nodes } = await session.send("Accessibility.getFullAXTree");
        assert(
          nodes.some(
            (n) =>
              n.role.value === "tab" &&
              n.name.value === name &&
              n.properties.some((p) => p.name === "selected" && p.value.value),
          ),
        );
        await session.detach();
      } else {
        const session = page._connection.toImpl(page).delegate._session;
        const { root } = await session.send("DOM.getDocument");
        const { nodeId } = await session.send("DOM.querySelector", {
          nodeId: root.nodeId,
          selector: "article [role=tab][aria-selected=true]",
        });
        const { properties } = await session.send("DOM.getAccessibilityPropertiesForNode", { nodeId });
        assert.equal(properties.selected, true);
        assert.equal(properties.label, name);
        assert.equal(properties.role, "tab");
      }
    }
    for (const key of ["current", "historical", "archived"]) {
      console.log(key);
      await page.goto(review(key));
      await overview.waitFor();
      const label = key[0].toUpperCase() + key.slice(1) + " revision";
      await article.getByText(label, { exact: true }).waitFor();
      assert.equal(await link("Edit Revision").count(), key === "current" ? 1 : 0);
      if (key === "current") {
        assert.equal(await link("Edit Revision").getAttribute("href"), "/quotations/edit/" + ids.current);
        assert.match(await link("View Inquiry").getAttribute("href"), /^\/clients\/.*#inquiry-/);
      }
      if (key === "historical")
        assert.equal(await link("View current revision").getAttribute("href"), review("current"));
      if (key !== "archived") {
        await link("Download issued PDF").waitFor();
        assert.equal(
          await link("Open issued PDF").getAttribute("href"),
          "/api/quotations/" + ids[key] + "/pdf",
        );
        assert.equal(
          await article.locator("iframe").getAttribute("src"),
          "/api/quotations/" + ids[key] + "/pdf",
        );
        for (const text of [
          "Quad",
          "Double",
          "Airport transfer",
          "Group discount",
          "7,600.00",
          "8,300.00",
          "1,000.00",
          "60.00",
          "47,940.00",
          "Window seats",
        ])
          assert((await article.innerText()).includes(text), text);
      } else {
        await article.getByText(/No issued original/).waitFor();
        assert.equal(await article.locator("iframe, a[download], a[href*='/pdf']").count(), 0);
      }
      await fit();
      if (key === "current") await accessibility();
      const info = article.getByRole("button", { name: "Revision Information" });
      await info.press("Enter");
      await focus(info);
      assert.equal(await info.getAttribute("aria-expanded"), "true");
      await info.press("Space");
      await focus(info);
      await overview.press("ArrowRight");
      await focus(timeline);
      await article
        .getByText(key[0].toUpperCase() + key.slice(1), { exact: true })
        .first()
        .waitFor();
      await fit();
      if (key === "current") {
        await accessibility();
        await page.getByLabel("Toggle theme").click();
        await accessibility();
        const sort = page.getByLabel("Sort revisions");
        await sort.press("Enter");
        await page.keyboard.press("Escape");
        await focus(sort);
        await sort.press("Enter");
        await page.getByRole("option", { name: "Oldest first" }).click();
        assert.equal(
          await article.locator("li a[aria-label^='View saved']").first().getAttribute("href"),
          review("historical"),
        );
        await link(/View saved revision .*R1/).press("Enter");
        await focus(overview);
        await accessibility();
        await page.getByLabel("Toggle theme").click();
      } else if (key === "archived") {
        await link(/Check PDF status/).press("Enter");
        await focus(page.locator("#issued-pdf"));
      }
      await page.goto(history(key));
      await timeline.waitFor();
      await page.reload();
      await article.getByText(label, { exact: true }).waitFor();
      assert.equal(await timeline.getAttribute("aria-selected"), "true");
      assert.equal(await article.locator("ol a[aria-current=true]").getAttribute("href"), review(key));
    }
    for (const path of [review("missing"), history("missing")]) {
      await page.goto(path);
      await page.getByRole("heading", { name: "Saved quotation not found" }).waitFor();
      assert.equal(
        await page.getByRole("link", { name: "Back to Quotations" }).getAttribute("href"),
        "/quotations",
      );
    }
    await page.goto(review("empty"));
    for (const text of [
      "No items recorded.",
      "Package not recorded",
      "Travel dates not recorded",
      "No notes saved.",
    ])
      await article.getByText(text).first().waitFor();
    assert.match(await article.innerText(), /4,800.00/);
    await page.goto(history("legacy"));
    await page.getByText(/unavailable for this legacy/).waitFor();
    await page.getByRole("link", { name: "View saved quotation" }).click();
    await page.getByRole("heading", { name: /Legacy quotation/ }).waitFor();
    for (const path of ["/quotations/review/invalid", "/quotations/invalid/history"]) {
      await page.goto(path);
      await page.getByRole("heading", { name: /Could not load/ }).waitFor();
      await page.getByRole("button", { name: "Try again" }).waitFor();
    }
    console.log("passed", engine.name());
  } finally {
    await browser.close();
  }
}
