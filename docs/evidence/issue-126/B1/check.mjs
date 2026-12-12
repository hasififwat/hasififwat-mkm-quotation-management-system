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
    const button = (name) => page.getByRole("button", { name, exact: true });
    const nav = page.getByRole("navigation", { name: "Quotation steps" });
    const form = page.locator("#quotation-form");
    const summary = page.getByRole("complementary", { name: "Quotation summary" });
    const save = button("Save new revision");
    const next = button("Next");
    const notes = page.locator("#notes");
    async function step(label) {
      await form.getByRole("heading", { name: label }).waitFor();
      assert.match(await nav.ariaSnapshot(), new RegExp(label));
      assert.match(
        await nav.locator("[aria-current=step]").getAttribute("aria-label"),
        new RegExp(label),
      );
      assert.equal(await page.locator(":focus").textContent(), label);
    }
    async function fit() {
      for (const [width, height] of [
        [1440, 950],
        [768, 1024],
        [390, 844],
        [320, 640],
      ]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.fonts.ready);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        const box = await summary.boundingBox();
        assert(box.y >= 0 && box.y + box.height <= height + 1);
      }
      const controls = form.locator(
        "input:visible:not([aria-hidden=true]),button:visible:enabled,a:visible",
      );
      for (const control of await controls.all()) {
        await control.focus();
        const visible = await control.evaluate((el) => {
          const { x, y, width, height } = el.getBoundingClientRect();
          return [y + 2, y + height - 2].every((top) =>
            el.contains(document.elementFromPoint(x + width / 2, top)),
          );
        });
        assert(visible, await control.evaluate((el) => el.id || el.textContent));
      }
    }
    async function axe() {
      await page.waitForTimeout(500);
      if (!(await page.evaluate(() => !!window.axe)))
        await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
      const failures = await page.evaluate(async () =>
        (
          await window.axe.run(document.querySelector("#quotation-form").closest(".workspace-page"), {
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
          })
        ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
      );
      for (const [rule, targets] of failures) {
        assert.equal(rule, "button-name");
        for (const target of targets) assert.match(target.join(" "), /popover-trigger|text-destructive/);
      }
      console.log("Known unnamed controls", failures.flatMap(([, targets]) => targets).length);
    }
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (
          document.querySelector("main [role=status]")?.textContent.includes("Loading quotation editor")
        )
          window.sawEditorLoading = true;
      }).observe(document, { subtree: true, childList: true });
    });
    await page.goto("/quotations/create");
    await next.click();
    await page.getByText("Client is required").waitFor();
    assert.equal(await save.count(), 0);
    await fit();
    await axe();
    await page.goto("/quotations/create?client_id=" + fixture.clientId);
    await notes.fill("Preserved create note");
    await next.focus();
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.locator(":focus").getAttribute("id"), "notes");
    await page.keyboard.press(engine === webkit ? "Alt+Tab" : "Tab");
    assert(await next.evaluate((el) => document.activeElement === el));
    await page.keyboard.press("Enter");
    await step("Package Selection");
    await next.click();
    await page.getByText("Package id required").waitFor();
    await button("Previous").press("Space");
    await step("Client Details");
    assert.equal(await notes.inputValue(), "Preserved create note");
    await next.click();
    await form.getByRole("combobox").click();
    await page.getByRole("option").first().click();
    await page.locator("#flight_id").click();
    await page.getByRole("option").first().click();
    await page.locator("#room-Quad").click();
    await fit();
    assert.equal(await save.count(), 0);
    await next.click();
    await step("Add-ons & Discounts");
    await page.getByText("No add-ons added yet").waitFor();
    await page.getByText("No discounts added yet").waitFor();
    await save.waitFor();
    await fit();
    await page.goto("/quotations/edit/" + fixture.quotationId);
    await notes.fill("Preserved edit note");
    await save.waitFor();
    await fit();
    await axe();
    await next.press("Enter");
    await step("Package Selection");
    await page.locator("#saved-pax-0").fill("5");
    await fit();
    await axe();
    await next.press("Space");
    await step("Add-ons & Discounts");
    await fit();
    await axe();
    await page.getByLabel("Toggle theme").click();
    await axe();
    await nav.getByRole("button", { name: /Client/ }).press("Enter");
    await step("Client Details");
    assert.equal(await notes.inputValue(), "Preserved edit note");
    await nav.getByRole("button", { name: /Add-ons/ }).press("Space");
    await step("Add-ons & Discounts");
    await button("Previous").press("Enter");
    await step("Package Selection");
    assert.equal(await page.locator("#saved-pax-0").inputValue(), "5");
    assert.match(await summary.innerText(), /5,000.00/);
    await page.getByRole("link", { name: "Cancel" }).click();
    await page.waitForURL("**/review/" + fixture.quotationId);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/quotations/edit/" + fixture.quotationId);
    await next.waitFor();
    await page.waitForTimeout(550);
    await next.evaluate((el) => window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 62));
    const box = await next.boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await step("Package Selection");
    await page.goto("/quotations/edit/invalid");
    await page.getByText("A server error occurred. Reload to try again.").waitFor();
    assert.equal(await form.count(), 0);
    assert(await page.evaluate(() => window.sawEditorLoading));
    console.log("passed", engine.name());
  } finally {
    await browser.close();
  }
}
