import { sign } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const read = async (file) => JSON.parse(await readFile(file + ".json"));
const run = await read("run");
assert.equal(run.owner, "quotation-revisions-59");
assert.equal(run.url, "http://127.0.0.1:15080");
assert.equal(run.sourceDir, process.cwd() + "/source");
const account = await read("fixture-account");
const mode = process.argv[2];
assert(["before", "after", "banner", "selection", "recover", "legacy", "confirm", "cancel"].includes(mode));
const browser = await (process.argv[3] === "webkit" ? webkit : chromium).launch();
const ctx = await browser.newContext({
  baseURL: "http://127.0.0.1:3948",
  viewport: { width: 320, height: 640 },
});
ctx.setDefaultTimeout(15000);
const update = "/api/quotations/update";
const button = (tab, name) => tab.getByRole("button", { name, exact: true });
const save = (tab) => button(tab, "Save new revision").press("Enter");
async function signIn() {
  const tab = await ctx.newPage();
  await tab.goto("/");
  await tab.locator("[type=email]").fill(account.email);
  await tab.locator("[type=password]").fill(account.password);
  await button(tab, "Login").press("Enter");
  await tab.waitForURL("**/packages");
  await tab.close();
}
async function dump() {
  execFileSync(process.execPath, [
    "source/scripts/revision-ui/control-fixture.mjs",
    "dump",
    process.cwd() + "/current.json",
  ]);
  return read("current");
}
async function pdf(id) {
  const res = await ctx.request.get("/api/quotations/" + id + "/pdf");
  assert.equal(res.status(), 200);
  const bytes = await res.body();
  assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
  return bytes;
}
async function resume(page) {
  const open = button(page, "Sign in again");
  await page.locator("[role=alert][tabindex]:focus").waitFor();
  await open.press("Enter");
  await audit(page, "[role=dialog]");
  await page.keyboard.press("Escape");
  await page.locator("button:focus").filter({ hasText: "Sign in again" }).waitFor();
  await open.press("Enter");
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await page.waitForTimeout(350);
  await dialog.locator("[type=email]").focus();
  await dialog.locator("[type=email]").fill(account.email);
  await dialog.locator("[type=password]").fill(account.password);
  assert(await dialog.locator("form").evaluate(form => form.checkValidity()));
  await button(dialog, "Login").press("Enter");
  await dialog.waitFor({ state: "hidden" });
  await page.waitForTimeout(500);
  await page.locator("#quotation-form h3:focus, [role=alert][tabindex]:focus").waitFor();
  assert.equal(await page.locator("#notes").inputValue(), "Recovered note");
}
async function post(tab, action, status) {
  const [response] = await Promise.all([tab.waitForResponse("**" + update), action()]);
  assert.equal(response.status(), status);
  return response.json();
}
async function edit(id, note) {
  const tab = await ctx.newPage();
  await tab.goto("/quotations/edit/" + id);
  await tab.locator("#notes").fill(note);
  return tab;
}
async function audit(page, selector) {
  await page.waitForTimeout(350);
  await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
  const failures = await page.evaluate(async (selector) => {
    const result = await window.axe.run(document.querySelector(selector), {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
    });
    return result.violations.map((v) => v.id);
  }, selector);
  assert.deepEqual(failures, []);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
async function recover(before, source) {
  const prior = await Promise.all(before.artifacts.map((a) => pdf(a.revision_id)));
  const stale = await edit(source._id, "Other draft");
  await button(stale, "Next").press("Enter");
  await stale.locator("#saved-price-0").fill("1350");
  await stale.locator("#saved-pax-0").fill("2");
  const page = await edit(source._id, "Recovered note");
  await page.bringToFront();
  await ctx.clearCookies();
  await post(page, () => save(page), 401);
  await page.getByText(/Your session expired/).waitFor();
  assert.equal(await page.locator("#notes").inputValue(), "Recovered note");
  assert.deepEqual(await dump(), before);
  await resume(page);
  console.log("Expired session kept draft and made no writes");
  let body, committed;
  await page.route(
    "**" + update,
    async (route) => {
      body = route.request().postData();
      const response = await route.fetch();
      assert.equal(response.status(), 200);
      committed = await response.json();
      await route.abort();
    },
    { times: 1 },
  );
  await save(page);
  const retry = button(page, "Retry this save");
  await retry.waitFor();
  assert(await page.locator("#notes").isDisabled());
  await audit(page, "[role=alert][tabindex]");
  const observer = await ctx.newPage();
  await observer.goto("/quotations/review/" + committed.id);
  await observer.getByLabel(/Download .*PDF/i).waitFor();
  const issued = await pdf(committed.id);
  const after = await dump();
  for (const key of ["quotations", "receipts", "artifacts"])
    assert.equal(after[key].length, before[key].length + 1);
  assert.equal(after.quotations.at(-1).notes, "Recovered note");
  assert.equal(after.quotations.at(-1).total_amount, source.total_amount);
  assert.equal(after.receipts.at(-1).request_key, JSON.parse(body).command.request_key);
  const wrong = await ctx.request.post(update, {
    data: { ...JSON.parse(body), expected_actor: "different-editor" },
  });
  assert.equal(wrong.status(), 409);
  assert.equal((await wrong.json()).code, "QUOTATION_ACTOR_CONFLICT");
  await page.bringToFront();
  await ctx.clearCookies();
  await post(page, () => retry.press("Enter"), 401);
  await page.getByText(/original editor, then retry/).waitFor();
  assert(await page.locator("#notes").isDisabled());
  await resume(page);
  const [request, result] = await Promise.all([
    page.waitForRequest("**" + update),
    post(page, () => retry.press("Enter"), 200),
  ]);
  assert.equal(request.postData(), body);
  assert.equal(result.id, committed.id);
  await page.waitForURL("**/review/*?saved=1");
  const rejected = await post(stale, () => save(stale), 409);
  assert.equal(rejected.code, "QUOTATION_STALE_EDITOR");
  await stale.getByText(/A newer revision exists/).waitFor();
  assert.equal(await stale.locator("#notes").inputValue(), "Other draft");
  assert.equal(await stale.locator("#saved-price-0").inputValue(), "1350");
  assert.equal(await stale.locator("#saved-pax-0").inputValue(), "2");
  await observer.reload();
  await observer.getByText("Recovered note", { exact: true }).first().waitFor();
  assert.deepEqual(await dump(), after);
  assert(issued.equals(await pdf(committed.id)));
  for (const [i, a] of before.artifacts.entries()) assert(prior[i].equals(await pdf(a.revision_id)));
  console.log(
    "Direct save, lost response, actor conflict, expired retry, identical replay, stale tab and stable PDFs passed",
  );
}
async function selection(before, source) {
  const prior = await pdf(source._id);
  const page = await edit(source._id, "Rechecked departure");
  await button(page, "Next").click();
  await button(page, "Review catalog to replace selection").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText(/2027-01-02/).waitFor();
  await button(page, "Use reviewed selection").click();
  await page.locator("#saved-price-0").fill("1350");
  await page.locator("#pax-Quad").fill("2");
  execFileSync(process.execPath, ["source/shift.mjs", "seed"]);
  const conflict = await post(page, () => save(page), 409);
  assert.equal(conflict.code, "QUOTATION_SELECTION_CONFLICT");
  await page.getByText(/catalog selection changed/).waitFor();
  assert.deepEqual(await dump(), before);
  await button(page, "Review latest package").press("Enter");
  await dialog.getByText(/2027-01-03/).waitFor();
  await button(page, "Use reviewed selection").press("Enter");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(await page.getByText(/catalog selection changed/).count(), 0);
  assert.equal(await page.locator("#notes").inputValue(), "Rechecked departure");
  assert.equal(await page.locator("#saved-price-0").inputValue(), "1350");
  assert.equal(await page.locator("#pax-Quad").inputValue(), "2");
  const saved = await post(page, () => save(page), 200);
  await page.waitForURL("**/review/*?saved=1");
  const observer = await ctx.newPage();
  await observer.goto("/quotations/review/" + saved.id);
  await observer.getByLabel(/Download .*PDF/i).waitFor();
  await observer.reload();
  await observer.getByText("Rechecked departure", { exact: true }).first().waitFor();
  const after = await dump();
  const latest = after.quotations.at(-1);
  assert.equal(latest.flight_snapshot.departure_date, "2027-01-03");
  assert.equal(latest.total_amount, 4503.25);
  assert.deepEqual(after.quotations.at(-2), source);
  assert(prior.equals(await pdf(source._id)));
  console.log("Changed flight rejected, reviewed date and quoted prices persisted");
}
async function legacy(source) {
  const page = await edit(source._id, "Snapshot draft");
  const heading = page.getByRole("heading", { name: "Review snapshot changes" });
  await button(page, "Refresh snapshot").press("Enter");
  await heading.waitFor();
  assert(await heading.evaluate((el) => el === document.activeElement));
  await page
    .getByText(/2027-01-06/)
    .first()
    .waitFor();
  await button(page, mode === "confirm" ? "Confirm refresh" : "Cancel").press("Enter");
  await heading.waitFor({ state: "hidden" });
  if (mode === "confirm") await page.getByText(/Snapshot refreshed/).waitFor();
  assert.equal(await page.locator("#notes").inputValue(), "Snapshot draft");
}
async function capture(page, state) {
  for (const theme of ["light", "dark"]) {
    if ((await page.locator("html.dark").count()) !== Number(theme === "dark"))
      await page.getByLabel("Toggle theme").click();
    for (const [width, height] of [
      [1440, 950],
      [768, 1024],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(async () => {
        await document.fonts.ready;
        document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      await page.mouse.move(0, 0);
      await page.waitForTimeout(650);
      assert.equal(await page.locator("input[type=password]").count(), 0);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.screenshot({
        path: mode + "/" + state + "-" + theme + "-" + width + "x" + height + ".png",
        animations: "disabled",
        mask: [page.getByText(account.email, { exact: true })],
        maskColor: "#778899",
        style: "nextjs-portal {display:none!important}",
      });
    }
  }
}
async function catalog(source) {
  const page = await ctx.newPage();
  let fail = true;
  await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", (socket) => {
    const server = socket.connectToServer();
    server.onMessage((message) => setTimeout(() => socket.send(message), 300));
    socket.onMessage((message) => {
      const request = JSON.parse(message);
      for (const change of request.modifications ?? []) {
        if (fail && change.udfPath === "packages:listWithRooms") change.args = [{ searchTerm: 42 }];
      }
      server.send(JSON.stringify(request));
    });
  });
  await page.goto("/quotations/edit/" + source._id);
  await page.locator("#notes").fill("Keep this draft");
  await button(page, "Next").click();
  await page.locator("#saved-price-0").fill("1100.25");
  await page.locator("#saved-pax-0").fill("2");
  const review = button(page, "Review catalog to replace selection");
  await review.press("Enter");
  await button(page, "Loading catalog...").waitFor();
  const error = page.getByText(/Could not load the latest package/);
  await error.waitFor();
  fail = false;
  const banner = mode === "banner";
  await (banner ? button(page, "Review latest package") : review).press("Enter");
  await page.getByLabel("Current catalog package").selectOption({ label: "Marwa Family" });
  await audit(page, "[role=dialog]");
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.locator(banner ? "#quotation-form h3:focus" : "button:focus").waitFor();
  if (!banner) assert(await review.evaluate((el) => el === document.activeElement));
  assert.equal(await error.count(), Number(mode === "before"));
  assert.equal(await page.locator("#notes").inputValue(), "Keep this draft");
  assert.equal(await page.locator("#saved-price-0").inputValue(), "1100.25");
  assert.equal(await page.locator("#saved-pax-0").inputValue(), "2");
  if (!banner) await capture(page, "retry");
  await page.close();
}
async function session(source) {
  const page = await edit(source._id, "Recovered note");
  await ctx.clearCookies();
  if (mode === "cancel") {
    const session = await read(".session");
    const [header, claims] = session.token.split(".");
    const payload = JSON.parse(Buffer.from(claims, "base64url"));
    payload.exp = Math.floor(Date.now() / 1000) - 600;
    const unsigned = header + "." + Buffer.from(JSON.stringify(payload)).toString("base64url");
    const key = (await readFile(".env.auth", "utf8")).match(
      /^JWT_PRIVATE_KEY=-----BEGIN PRIVATE KEY----- (.+) -----END PRIVATE KEY-----$/m,
    )[1];
    const signature = sign("RSA-SHA256", Buffer.from(unsigned), {
      key: Buffer.from(key, "base64"),
      format: "der",
      type: "pkcs8",
    }).toString("base64url");
    await page.route(
      "**" + update,
      async (route) => {
        const response = await fetch("http://127.0.0.1:3948" + update, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Cookie: "__convexAuthJWT=" + unsigned + "." + signature,
          },
          body: route.request().postData(),
        });
        await route.fulfill({
          status: response.status,
          contentType: "application/json",
          body: await response.text(),
        });
      },
      { times: 1 },
    );
  }
  await post(page, () => save(page), 401);
  await page.getByText(/Your session expired/).waitFor();
  if (mode === "cancel") {
    await resume(page);
    return;
  }
  await capture(page, "expired");
  if (mode === "before") {
    await signIn();
    await page.waitForURL("**/packages");
  }
}
try {
  await signIn();
  const before = await dump();
  const source = before.quotations.at(-1);
  if (mode === "recover") await recover(before, source);
  else if (mode === "selection") await selection(before, source);
  else if (mode === "legacy" || mode === "confirm") await legacy(source);
  else if (mode === "banner") await catalog(source);
  else {
    if (mode !== "cancel") await catalog(source);
    await session(source);
  }
  if (["before", "after", "legacy", "cancel", "banner"].includes(mode))
    assert.deepEqual(await dump(), before);
  console.log(mode, browser.version(), "passed");
} finally {
  await browser.close();
}
