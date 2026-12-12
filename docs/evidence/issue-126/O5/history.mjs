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

import { createRequire } from "node:module";
import { join } from "node:path";

const { ConvexHttpClient } = createRequire(join(run.sourceDir, "package.json"))("convex/browser");
const client = new ConvexHttpClient(run.url);
const args = { paginationOpts: { cursor: null, numItems: 5 } };
for (const [name, params] of [
  ["quotations:listPaginated", args],
  ["quotations:countDuplicateGroups", {}],
  ["packageFlights:count", {}],
])
  await assert.rejects(client.query(name, params), /Not authenticated/);
client.setAuth(JSON.parse(await readFile(".session.json")).token);
const list = (visibility, status) =>
  client.query("quotations:listPaginated", {
    ...args,
    visibility,
    ...(status && { status }),
  });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ baseURL: `http://127.0.0.1:${port}` });
  const page = await context.newPage();
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  await page.getByRole("link", { name: "Overview" }).click();
  await page.waitForURL("**/dashboard");
  const count = page.locator('.workspace-page a[href="/quotations"] p');
  const recent = page.locator("li a[href^='/quotations/review/']");
  const other = await page.context().newPage();
  const compare = async (expected) => {
    await page.waitForFunction(
      ([el, n]) => el.textContent === String(n),
      [await count.elementHandle(), expected],
    );
    const current = await list("current");
    assert.equal(current.total, expected);
    assert.deepEqual(
      await recent.allTextContents(),
      current.page.map((row) => row.quotation_number),
    );
    assert.equal((await list("current", "draft")).total, expected);
    if (!expected) await page.getByText("No current quotations.").waitFor();
  };
  if (process.argv.includes("--append")) {
    await compare(3);
    const row = (await list("current")).page.find((q) => q.id === fixture.quotationId);
    assert.equal(row.quotation_number, fixture.reference);
    await client.mutation("quotationRevisionSaves:save", {
      command: {
        operation: "append",
        request_key: crypto.randomUUID(),
        family_id: row.family_id,
        source_revision_id: row.id,
        expected_current_id: row.id,
        pic_name: "Agent A",
        branch: "Sample branch",
        notes: "Overview verification",
        client: { mode: "retain" },
        selection: { mode: "retain" },
        extras: { mode: "retain" },
      },
    });
    await page.getByText(fixture.reference + "-R1", { exact: true }).waitFor();
    await compare(3);
    assert.equal((await list("history")).page[0].id, row.id);
  }
  for (let n = (await list("current")).total; n > 0; n--) {
    await other.goto("/quotations");
    await other
      .getByRole("button", { name: /Open menu for/ })
      .first()
      .click();
    other.once("dialog", (dialog) => dialog.accept());
    await other.getByRole("menuitem", { name: "Archive family" }).click();
    await compare(n - 1);
    await page.reload();
    await compare(n - 1);
    for (const visibility of ["archived", "history"]) {
      const expected = await list(visibility);
      assert.equal(expected.total, (visibility === "history" ? 5 : 4) - n);
      await other.goto("/quotations?visibility=" + visibility);
      const refs = other.locator("tbody th a").filter({ hasText: /^\d+H-/ });
      await refs.nth(expected.total - 1).waitFor();
      assert.deepEqual(
        await refs.allTextContents(),
        expected.page.map((row) => row.quotation_number),
      );
    }
    console.log(n - 1, "current, archive and history agree live and after reload");
  }
} finally {
  await browser.close();
}
