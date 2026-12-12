import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { ConvexHttpClient } from "./source/node_modules/convex/dist/esm/browser/index.js";

const json = async (name) => JSON.parse(await readFile(name));
const run = await json("run.json");
const fixture = await json("fixture.json");
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(fixture.backend, run.url);
assert.equal(run.sourceDir, process.cwd() + "/source");
const client = new ConvexHttpClient(run.url);
client.setAuth((await json(".session.json")).token);
const list = () => client.query("packageFlights:listAll", {});
const stage = process.argv[2];
assert(["before", "after"].includes(stage));
const packages = () => client.query("packages:listWithHotelsAndMeals", {});
const get = (id) => client.query("packages:getById", { id });
const pick = (x, keys) => Object.fromEntries(keys.split(" ").map((k) => [k, x[k]]));
async function edit(id, changes) {
  const p = await get(id);
  await client.mutation("packages:updatePackage", {
    id,
    expectedEditToken: p.editToken,
    payload: {
      ...pick(p, "name duration season transport year status inclusions exclusions"),
      hotels: p.hotels.map((h) => pick(h, "_id name enabled placeholder hotel_type meals")),
      rooms: p.rooms.map((r) => pick(r, "_id room_type price enabled")),
      flights: p.flights.map((f) =>
        pick(f, "_id month flight departure_date departure_sector return_date return_sector"),
      ),
      ...changes,
    },
  });
}
if (stage === "before" && (await packages()).length === 1) {
  await edit(fixture.packageId, { name: "MENARA JAM", season: "PS - DEC" });

  const { packageDocId: id } = await client.mutation("packages:createPackage", {
    payload: {
      name: "MAWADDAH",
      duration: "12 days",
      season: "PS - DEC",
      transport: "Bus",
      year: "2026/2027",
      status: "unpublished",
      inclusions: "",
      exclusions: "",
      hotels: [],
      flights: [],
      rooms: [{ room_type: "Quad", enabled: true, price: 1800 }],
    },
  });
  await client.mutation("packages:promotePackageToSync", { ids: [id] });
  await edit(id, { transport: "Manual transfer" });
}
if (stage === "before") {
  await client.mutation("packageFlights:setSourceManual", {});
  await client.mutation("packageFlights:promoteToSync", { ids: [(await list())[0]._id] });
}
const admin = new ConvexHttpClient(run.url);
admin.setAdminAuth(
  (await readFile("source/.env.local", "utf8")).match(/^CONVEX_SELF_HOSTED_ADMIN_KEY=(.+)$/m)[1],
);
const quotes = () => admin.query("issue59Fixture:dump", {});
const snapshot = async () => ({ packages: await packages(), flights: await list(), quotes: await quotes() });
const row = (n, cells) => Object.assign(Array(n).fill(""), cells).join(",");
const prices = [
  row(33, { 1: "FINAL", 2: "SUPER PEAK SEASON" }),
  ...["MENARA JAM", "MAWADDAH"].map((name) => row(33, { 2: name, 5: "2500", 13: "12 days" })),
].join("\n");
const flight = (alias, day) =>
  row(36, {
    1: "MH",
    8: "MH123",
    9: day + "-Jan-2027",
    11: "KUL-MED",
    14: "MH124",
    15: "12-Jan-2027",
    17: "JED-KUL",
    35: alias,
  });
const schedule = (...lines) => [...Array(10).fill(""), ...lines].join("\n");
const mff = schedule(flight("UMJ", 3), flight("UMJ P", 4), flight("UNKNOWN", 5));
const account = await json("fixture-account.json");
const baseline = await snapshot();
assert.equal(baseline.packages.find((p) => p.name === "MAWADDAH").source, "unsync");
for (const engine of stage === "before" ? [chromium] : [webkit, chromium]) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({
      baseURL: "http://localhost:3923",
      viewport: { width: 1440, height: 950 },
      timezoneId: "Asia/Kuala_Lumpur",
      locale: "en-US",
      colorScheme: "light",
    });
    const page = await context.newPage();
    let rejectWrite = false;
    if (stage === "after" && engine === chromium) {
      await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", (socket) => {
        const server = socket.connectToServer();
        socket.onMessage((message) => {
          const request = JSON.parse(message);
          if (rejectWrite && request.udfPath === "packages:syncPackageFromCsv") {
            request.args[0].expected_edit_token = "injected stale review";
            rejectWrite = false;
            setTimeout(() => server.send(JSON.stringify(request)), 600);
          } else server.send(message);
        });
      });
    }
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.locator("[type=email]").fill(account.email);
    await page.locator("[type=password]").fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    await page.goto("/packages/sync");
    const button = (name) => page.getByRole("button", { name });
    const upload = async (name, text) => {
      await (
        stage === "before"
          ? button(name).locator("input")
          : page.locator('input[type=file][aria-label="' + name + '"]')
      ).setInputFiles({ name: name + ".csv", mimeType: "text/csv", buffer: Buffer.from(text) });
      await page
        .getByText(name + ".csv", { exact: true })
        .first()
        .waitFor();
    };
    const capture = async (state) => {
      for (const theme of ["light", "dark"]) {
        if ((await page.locator("html.dark").count()) !== Number(theme === "dark"))
          await page.getByLabel("Toggle theme").click();
        for (const [width, height] of [
          [1440, 950],
          [768, 1024],
          [390, 844],
          [320, 600],
        ]) {
          await page.setViewportSize({ width, height });
          await page.mouse.move(1, 1);
          await page.evaluate(async () => {
            document.activeElement.blur();
            window.scrollTo(0, 0);
            await document.fonts.ready;
          });
          await page.waitForTimeout(300);
          if (stage === "after")
            assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          if (engine === chromium && width !== 320)
            await page.screenshot({
              path: stage + "/" + state + "-" + theme + "-" + width + "x" + height + ".png",
              animations: "disabled",
              mask: [page.getByText(account.email, { exact: true })],
              maskColor: "#778899",
              style: "nextjs-portal{display:none!important}",
            });
        }
      }
    };
    await button("Master Price List CSV").waitFor();
    if (stage === "after") {
      assert(await button("Preview changes").isDisabled());
      const field = button("Master Price List CSV");
      await field.focus();
      const chooser = page.waitForEvent("filechooser");
      await page.keyboard.press("Enter");
      await (await chooser).setFiles({ name: "empty.csv", mimeType: "text/csv", buffer: Buffer.from("") });
      await page.getByText(/Empty file/).waitFor();
      await page.evaluate(() => {
        const original = File.prototype.text;
        File.prototype.text = function () {
          if (this.name === "error.csv") return Promise.reject(new Error("Injected read failure"));
          if (this.name === "slow.csv")
            return new Promise((resolve) => (window.finishRead = () => resolve("bad")));
          return original.call(this);
        };
      });
      const inject = (name) =>
        page
          .locator("input[type=file]")
          .first()
          .setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from("bad") });
      await inject("error.csv");
      await page.getByText(/Could not read/).waitFor();
      await inject("slow.csv");
      await page.getByText("Reading file…").waitFor();
      assert(await button("Preview changes").isDisabled());
      await page.evaluate(() => window.finishRead());
      await button("Preview changes").click();
      await page.getByText(/No supported prices/).waitFor();
      await button("Back to files").click();
      await button("Remove Master").click();
    }
    await capture("files");
    await upload("Master Price List CSV", prices);
    await upload("MFF Flight Schedule CSV", mff);
    if (stage === "before") {
      for (const name of [/Parse & Continue/, /Looks correct/, /Continue to Review/])
        await button(name).click();
    } else {
      await button("Preview changes").focus();
      await page.keyboard.press("Enter");
      await page.locator("h2:focus").waitFor();
      await page.getByText(/Row 12 .*no saved/).waitFor();
      await page.getByText(/Row 13 .*UNKNOWN/).waitFor();
      await page.getByText(/Manually edited package/).waitFor();
    }
    await button(/^Apply /)
      .first()
      .waitFor();
    if (stage === "after") {
      if (engine === chromium) {
        const cdp = await context.newCDPSession(page);
        const { nodes } = await cdp.send("Accessibility.getFullAXTree");
        for (const name of [/^Skipped rows \(/, /^Protected and retained/, /^Apply 3 changes/])
          assert(
            nodes.some((n) => !n.ignored && name.test(n.name?.value)),
            String(name),
          );
      } else {
        const session = page._connection.toImpl(page).delegate._session;
        const { root } = await session.send("DOM.getDocument");
        const { nodeIds } = await session.send("DOM.querySelectorAll", {
          nodeId: root.nodeId,
          selector: "main h3,main button",
        });
        const roles = [];
        for (const nodeId of nodeIds) {
          const { properties } = await session.send("DOM.getAccessibilityPropertiesForNode", { nodeId });
          if (!properties.ignored) roles.push(properties.role);
        }
        assert(roles.includes("heading") && roles.includes("button"), roles.join(","));
      }
    }
    await capture("review");
    assert.deepEqual(await snapshot(), baseline);
    console.log(engine.name(), stage, "review unchanged");
    if (stage === "after") {
      await button("Back to files").focus();
      await page.keyboard.press("Space");
      await page.locator("h2:focus").waitFor();
      assert.deepEqual(await snapshot(), baseline);
      await button("Remove MFF").click();
      await button("Preview changes").click();
      await button("Apply 2 changes").waitFor();
      await button("Back to files").click();
      await button("Remove Master").click();
      await upload("MFF Flight Schedule CSV", schedule(flight("UMJ", 3)));
      await button("Preview changes").click();
      await button("Apply 1 change").waitFor();
      await button("Back to files").click();
      await upload("Master Price List CSV", prices);
      await page.getByLabel(/MENARA JAM · PS/).check();
      await page.getByLabel(/I confirm/).check();
      await button("Preview changes").click();

      await page.getByText(/linked to a quotation/).waitFor();
      assert.equal(await page.getByText(/^Remove flight/).count(), 0);
      assert.deepEqual(await snapshot(), baseline);
      console.log(engine.name(), "cancellation, individual files and linked departure passed");
      if (engine === chromium) {
        rejectWrite = true;
        await button("Apply 3 changes").click();
        await page.getByText("Applying changes").waitFor();
        await page.getByText("Sync finished with errors").waitFor();
        assert.equal(rejectWrite, false);
        assert.deepEqual(await snapshot(), baseline);
        await button("Review retained files").click();
        assert.equal(await page.getByLabel(/I confirm/).isChecked(), false);
        await page.getByLabel(/MENARA JAM · PS/).check();
        await page.getByLabel(/I confirm/).check();
        await button("Preview changes").click();
        await page.getByText(/linked to a quotation/).waitFor();
        console.log("rejected stale token and retained files");
        const other = await context.newPage();
        await other.goto("/packages/sync");
        await other
          .locator("input[type=file]")
          .last()
          .setInputFiles({
            name: "same.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(schedule(flight("UMJ", 3))),
          });
        await other.getByRole("button", { name: "Preview changes" }).click();
        const oldApply = other.getByRole("button", { name: "Apply 1 change" });
        await oldApply.waitFor();
        await button("Apply 3 changes").click();
        await page.getByRole("heading", { name: "Sync complete" }).waitFor();
        await page.locator("h2:focus").waitFor();
        await other.getByText(/Saved data changed/).waitFor();
        assert(await oldApply.isDisabled());
        const applied = await snapshot();
        const target = applied.packages.find((p) => p._id === fixture.packageId);
        const protectedRow = baseline.packages.find((p) => p.name === "MAWADDAH");
        assert.deepEqual(applied.quotes, baseline.quotes);
        assert.deepEqual(
          applied.packages.find((p) => p._id === protectedRow._id),
          protectedRow,
        );
        assert.deepEqual(
          applied.flights.find((f) => f._id === baseline.flights[0]._id),
          baseline.flights[0],
        );
        assert.equal(target.rooms[0].price, 2500);
        assert.equal(target.source, "sync");
        assert.equal(applied.flights.length, 2);
        assert.equal(
          applied.flights.find((f) => f.departure_date === "2027-01-03").departure_sector,
          "KUL-MED",
        );
        console.log(
          "Apply persisted, stale second review blocked, quotation and protected records identical",
        );
        await capture("result");
        for (const [id, values] of [
          [
            fixture.packageId,
            ["MENARA JAM", "2,500", "Linked flights (2)", "2027-01-01", "2027-01-03", "KUL-MED"],
          ],
          [protectedRow._id, ["MAWADDAH", "1,800", "Manually edited after sync", "Linked flights (0)"]],
        ]) {
          await other.goto("/packages/edit/" + id);
          for (const reload of [false, true]) {
            if (reload) await other.reload();
            const saved = other.getByRole("region", { name: "Saved package" });
            await saved.locator("summary").click();
            const text = await saved.innerText();
            for (const value of [...values, "PS - DEC", "2026/2027"]) assert(text.includes(value), value);
          }
        }
        await page.reload();
        await button("Master Price List CSV").waitFor();
        assert.deepEqual(await snapshot(), applied);
        console.log("second tab and reload passed");
      }
    }
  } finally {
    await browser.close();
  }
}
