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
    await page.setViewportSize({ width: 320, height: 640 });
    const picker = page.getByRole("combobox", { name: "Client Name", exact: true });
    const client = "Revision History Fixture";
    const create = "/quotations/create?client_id=" + fixture.clientId;
    const search = page.locator("[cmdk-input]");
    const add = button("Create New Client");
    const use = button("Use this destination");
    const focused = async (locator) => {
      await page.waitForFunction((el) => document.activeElement === el, await locator.elementHandle());
    };
    async function scan(selector) {
      await page.waitForTimeout(400);
      if (!(await page.evaluate(() => !!window.axe)))
        await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
      const failures = await page.evaluate(
        async (selector) =>
          (
            await window.axe.run(document.querySelector(selector), {
              runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
            })
          ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        selector,
      );
      assert.deepEqual(failures, []);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.goto("/quotations/create?client_id=invalid");
    await page.getByText(/requested client could not be selected/).waitFor();
    await button("Next").press("Enter");
    await page.getByText("Client is required").waitFor();
    await focused(picker);
    assert.equal(await picker.getAttribute("aria-describedby"), "client-error");
    await scan("#quotation-form");
    await picker.press("Enter");
    await focused(search);
    await search.fill("z".repeat(500));
    await page.getByText("No options found.").waitFor();
    await search.press("Enter");
    await focused(search);
    await search.fill("Revision");
    await page.getByRole("option", { name: client }).waitFor();
    await scan("[role=dialog]");
    await search.press("Enter");
    await focused(picker);
    assert.equal(await picker.innerText(), client);
    await use.press("Enter");
    await page.getByText("Destination reviewed").waitFor();
    await picker.press("Space");
    await focused(search);
    await search.press("Enter");
    await focused(picker);
    assert.equal(await picker.innerText(), "Select a client");
    assert.equal(await page.getByLabel("Inquiry destination").count(), 0);
    await picker.press("Enter");
    await focused(search);
    await search.press("Escape");
    await focused(picker);
    await page.goto("/clients");
    const shortcut = page.getByRole("link", { name: "Create quote for " + client });
    assert.equal(await shortcut.getAttribute("href"), create);
    await shortcut.press("Enter");
    await page.waitForURL("**" + create);
    await use.waitFor();
    assert.equal(await picker.innerText(), client);
    await page.reload();
    await use.waitFor();
    assert.equal(await picker.innerText(), client);
    await page.goto("/clients/" + fixture.clientId);
    await page.getByRole("link", { name: "Create Quotation", exact: true }).first().click();
    await use.waitFor();
    assert.equal(await picker.innerText(), client);
    await page.getByRole("button", { name: /3. Extras .*Add-ons/ }).waitFor();
    await page.getByLabel("Toggle theme").click();
    await scan("#quotation-form");
    await add.press("Enter");
    const dialog = page.getByRole("dialog");
    await dialog.waitFor();
    await scan("[role=dialog]");
    await page.keyboard.press("Escape");
    await focused(add);
    await page.route("**/api/clients/create", (route) =>
      route.fulfill({
        status: 500,
        json: { error: "Fixture client failure" },
      }),
    );
    await add.press("Enter");
    await dialog.locator("#name").fill("Test Client");
    await dialog.locator("#phone_number").fill("0100000001");
    await dialog.locator("#phone_number").press("Enter");
    await dialog.getByText("Fixture client failure").waitFor();
    await page.keyboard.press("Escape");
    await focused(add);
    assert.equal(await picker.innerText(), client);
    await page.goto("/quotations/edit/" + fixture.quotationId);
    await picker.waitFor();
    assert.equal(await picker.innerText(), client);
    for (const id of ["pic_name", "branch", "notes"]) {
      const input = page.locator("#" + id);
      await input.fill("B2 " + id);
      await input.press("Enter");
      await page.waitForTimeout(250);
      await focused(input);
      assert.equal(await input.inputValue(), "B2 " + id);
    }
    await picker.press("Enter");
    await focused(search);
    await search.press("Escape");
    await focused(picker);
    await button("Next").press("Enter");
    await button("Previous").press("Enter");
    await picker.waitFor();
    for (const id of ["pic_name", "branch", "notes"])
      assert.equal(await page.locator("#" + id).inputValue(), "B2 " + id);
    console.log("Client keyboard, lookup, validation, shortcuts and failure checks passed");
  } finally {
    await browser.close();
  }
}
