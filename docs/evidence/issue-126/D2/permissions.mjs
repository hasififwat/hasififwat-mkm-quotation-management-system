import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

const dir = process.env.REVISION_UI_RUN_DIR;
const read = async (name) => JSON.parse(await readFile(join(dir, name)));
const run = await read("run.json");
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(run.url, (await read("fixture.json")).backend);
const { ConvexHttpClient } = createRequire(join(run.sourceDir, "package.json"))("convex/browser");
const client = new ConvexHttpClient(run.url);
client.setAuth((await read(".session.json")).token);
import { chromium } from "playwright";
const ids = await read("ids.json");
const account = await read("fixture-account.json");
assert.equal(run.url, "http://127.0.0.1:14952");
assert.equal(process.cwd(), dir);
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3912",
    viewport: { width: 320, height: 844 },
  });
  const page = await context.newPage();
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  const mock = await context.newPage();

  await mock.routeWebSocket(run.url.replace("http:", "ws:") + "/**", (socket) => {
    const server = socket.connectToServer();
    const pending = [];
    let paused = false;
    server.onMessage((message) => {
      const response = JSON.parse(message);
      const change = response.modifications?.find(
        (m) => m.value?.kind === "ready" && m.value.revision_id === ids.current,
      );
      if (change) change.value.provenance = "legacy_reconstruction";
      if (paused) return pending.push(JSON.stringify(response));
      if (!change) return socket.send(message);
      paused = true;
      setTimeout(() => {
        socket.send(JSON.stringify(response));
        for (const next of pending.splice(0)) socket.send(next);
        paused = false;
      }, 500);
    });
  });
  const path = "/quotations/review/" + ids.current;
  await mock.goto(path);
  await mock.getByText(/Checking PDF status/).waitFor({ state: "attached" });

  await mock.getByLabel("Download reconstructed PDF").waitFor();
  await mock.getByText(/created from legacy data/i).waitFor();
  await mock.close();
  console.log("Held status and simulated reconstruction passed");
  const details = await client.query("quotations:getQuotationFullDetails", {
    target_quotation_id: ids.current,
  });
  const { inquiry, family_id } = details.revision_context;
  const { inquiries } = await client.query("inquiries:forClient", { client_id: inquiry.client_id });
  if (inquiry.status === "active")
    await client.mutation("inquiries:act", {
      inquiry_id: inquiry.inquiry_id,
      expected_cycle: inquiries[0].cycle,
      request_key: crypto.randomUUID(),
      command: { type: "accept", family_id, expected_revision_id: ids.current },
    });
  for (const [key, label] of [
    ["current", "Accepted"],
    ["other", "Closed"],
  ]) {
    await page.goto("/quotations/review/" + ids[key]);
    await page.locator("article header").getByText(label, { exact: true }).waitFor();
    const second = await context.newPage();
    await second.goto("/quotations/" + ids[key] + "/history");
    await second.reload();
    await second.locator("article header").getByText(label, { exact: true }).waitFor();
    for (const view of [page, second])
      assert.equal(await view.locator('article a[href*="/edit/"]').count(), 0);
    await second.close();
  }
  console.log("Accepted and closed options read-only across views and reload");
} finally {
  await browser.close();
}
