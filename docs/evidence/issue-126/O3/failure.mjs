import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const run = JSON.parse(await readFile("run.json"));
assert.equal(run.url, "http://127.0.0.1:15052");
assert.equal(run.sourceDir, process.cwd() + "/source");
const account = JSON.parse(await readFile("fixture-account.json"));
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    baseURL: "http://localhost:3923",
    viewport: { width: 320, height: 600 },
  });
  let inject = true;
  await page.routeWebSocket("ws://127.0.0.1:15052/**", (socket) => {
    const server = socket.connectToServer();
    socket.onMessage((message) => {
      const request = JSON.parse(message);
      for (const change of request.modifications ?? []) {
        if (inject && change.udfPath === "packages:listWithHotelsAndMeals") {
          change.args = [{ invalid: true }];
        }
      }
      server.send(JSON.stringify(request));
    });
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.locator("[type=email]").fill(account.email);
  await page.locator("[type=password]").fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  await page.goto("/packages/sync");
  await page.getByText("Package sync unavailable").waitFor({ state: "attached", timeout: 8000 });
  assert.equal(await page.getByRole("button", { name: /^Apply/ }).count(), 0);
  inject = false;
  await page.reload();
  const field = page.getByRole("button", { name: "Master Price List CSV" });
  await field.waitFor();
  await field.focus();
  await page.keyboard.press("Tab");
  assert(
    await page.getByRole("button", { name: "MFF Flight Schedule CSV" }).evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        document.activeElement === el &&
        r.top >= 56 &&
        r.bottom <= innerHeight &&
        getComputedStyle(el).outlineWidth !== "0px"
      );
    }),
  );
  console.log("Read failure blocked Apply, reload restored files, Tab focus visible");
} finally {
  await browser.close();
}
