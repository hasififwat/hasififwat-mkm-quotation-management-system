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
    let inject = true;
    await page.setViewportSize({ width: 320, height: 640 });
    await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", (socket) => {
      const server = socket.connectToServer();
      server.onMessage((message) => setTimeout(() => socket.send(message), 450));
      socket.onMessage((message) => {
        const request = JSON.parse(message);
        for (const change of request.modifications ?? []) {
          if (inject && change.udfPath === "inquiries:destination")
            change.args = [{ client_id: "invalid" }];
        }
        server.send(JSON.stringify(request));
      });
    });
    await page.goto("/quotations/create");
    await page.locator("#notes").fill("Keep draft");
    await page.getByRole("combobox", { name: "Client Name" }).press("Enter");
    await page.getByRole("option", { name: "Revision History Fixture" }).click();
    await page.getByText(/Checking the Inquiry/).waitFor();
    await page.getByText(/Could not check the Inquiry destination/).waitFor();
    const use = page.getByRole("button", { name: "Use this destination" });
    assert.equal(await use.count(), 0);
    assert.equal(await page.locator("#notes").inputValue(), "Keep draft");
    inject = false;
    const picker = page.getByRole("combobox", { name: "Client Name" });
    const option = page.getByRole("option", { name: "Revision History Fixture" });
    await picker.press("Enter");
    await option.click();
    await page.getByLabel("Inquiry destination").waitFor({ state: "hidden" });
    await picker.press("Enter");
    await option.click();
    await use.waitFor();
    assert.equal(await page.locator("#notes").inputValue(), "Keep draft");
    console.log("Loading, failed lookup and retry kept draft");
  } finally {
    await browser.close();
  }
}
