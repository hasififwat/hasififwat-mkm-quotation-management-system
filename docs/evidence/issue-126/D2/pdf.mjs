import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const run = JSON.parse(await readFile("run.json"));
const fixture = JSON.parse(await readFile("fixture.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
const account = JSON.parse(await readFile("fixture-account.json"));

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
const ids = JSON.parse(await readFile("ids.json"));
const hashes = JSON.parse(await readFile("hashes.json"));
assert.equal(run.url, "http://127.0.0.1:14952");
assert.equal(run.sourceDir, process.cwd() + "/source");
assert.equal(process.cwd(), process.env.REVISION_UI_RUN_DIR);
assert.equal(port, 3912);
function control(...args) {
  execFileSync(process.execPath, ["source/scripts/revision-ui/control-fixture.mjs", ...args]);
}
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:" + port,
    viewport: { width: 320, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  const other = await page.context().newPage();
  const url = "/quotations/review/" + ids.other;
  const history = "/quotations/" + ids.other + "/history";
  const dump = async () => {
    control("dump");
    return JSON.parse(await readFile("dump.json"));
  };
  const before = await dump();
  control("pdf-state", ids.other, "pending");
  await page.goto(url);
  await page.getByText(/PDF is being prepared/).waitFor();
  await page.getByText("Airport transfer").waitFor();
  assert.equal(await page.locator("article iframe").count(), 0);
  await other.goto(history);
  await other.getByLabel(/Check PDF status/).waitFor();
  control("pdf-state", ids.other, "failed");
  const retry = page.getByRole("button", { name: "Retry PDF" });
  await retry.waitFor();
  await retry.press("Enter");
  const ready = other.getByLabel(/Open PDF for/);
  await ready.waitFor();
  await other.reload();
  await ready.waitFor();
  const pdf = "/api/quotations/" + ids.other + "/pdf";
  assert.equal(await ready.getAttribute("href"), pdf);
  await page.reload();
  await page.getByLabel("Download issued PDF").waitFor();
  assert.equal((await page.request.get(pdf)).status(), 200);
  const after = await dump();
  for (const key of ["quotations", "items", "families", "receipts"])
    assert.deepEqual(after[key], before[key]);
  for (const key of ["current", "historical"]) {
    const response = await page.request.get("/api/quotations/" + ids[key] + "/pdf");
    assert.equal(
      createHash("sha256")
        .update(await response.body())
        .digest("hex"),
      hashes[key],
    );
  }
  console.log("Pending, failure, retry, second view, reload, unchanged records and issued PDFs passed.");
} finally {
  await browser.close();
}
