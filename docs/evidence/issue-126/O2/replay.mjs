import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";
import { ConvexHttpClient } from "./source/node_modules/convex/dist/esm/browser/index.js";

const json = async name => JSON.parse(await readFile(name));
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
if (stage === "before" && (await list()).length === 1) {
  await client.mutation("packageFlights:addFlight", {
    package_id: fixture.packageId, source: "sync", month: "FEB",
    dep_flight: "SampleAirlinesWithAnUnbrokenName", ret_flight: "Return Air",
    departure_date: "2027-02-12", return_date: "2027-02-24",
    departure_sector: "KUL-MED", return_sector: "JED-KUL",
  });
}
if (stage === "after") {
  const id = fixture.packageId;
  const pkg = await client.query("packages:getById", { id });
  const pick = (record, keys) => Object.fromEntries(keys.split(" ").map(k => [k, record[k]]));
  const flights = pkg.flights.map(f => pick(f, "_id month flight departure_date departure_sector return_date return_sector"));
  const manual = flights.find(f => f.departure_date === "2027-01-01");
  if (manual.departure_sector !== "MANUAL-EDIT") {
    manual.departure_sector = "MANUAL-EDIT";
    await client.mutation("packages:updatePackage", {
      id, expectedEditToken: pkg.editToken,
      payload: {
        ...pick(pkg, "name duration season transport year status inclusions exclusions"),
        hotels: pkg.hotels.map(h => pick(h, "_id name enabled placeholder hotel_type meals")),
        rooms: pkg.rooms.map(r => pick(r, "_id room_type price enabled")),
        flights,
      },
    });
  }
}
const saved = await list();
assert.deepEqual(saved.map(f => f.source).sort(), ["manual", "sync"]);
const csv = [
  ...Array(5).fill("Schedule"),
  "MONTH,CODE,DEPARTURE,,,,,SECTOR,RETURN,,,,,SECTOR,PAKEJ",
  "MAR,CSV-ONLY,2027-03-01,,,,,PEN-MED,2027-03-12,,,,,JED-PEN,MT / UMJ P",
  "MAR,SKIP,2027-03-01,,,,,PEN-MED,2027-03-12,,,,,JED-PEN,JUALAN AGENT",
  "APR,,2027-04-01,,,,,KUL-MED,2027-04-12,,,,,,MT",
].join("\n");
const account = await json("fixture-account.json");
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port < 65536);
for (const engine of stage === "after" ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    console.log(engine.name(), browser.version());
    const context = await browser.newContext({ baseURL: "http://localhost:" + port,
      viewport: { width: 390, height: 844 }, colorScheme: "light", timezoneId: "Asia/Kuala_Lumpur" });
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.locator('[type=email]').fill(account.email);
    await page.locator('[type=password]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    const upload = text => page.locator('[type=file]').setInputFiles({
      name: "sample.csv", mimeType: "text/csv", buffer: Buffer.from(text),
    });
    const capture = async state => {
      if (engine !== chromium || !process.argv.includes("--capture")) return;
      for (const theme of ["light", "dark"]) {
        if (await page.locator("html.dark").count() !== Number(theme === "dark"))
          await page.getByLabel("Toggle theme").click();
        for (const [width, height] of [[1440,950],[768,1024],[390,844]]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(async () => {
            document.activeElement.blur();
            window.scrollTo(0, 0);
            await document.fonts.ready;
          });
          await page.waitForTimeout(350);
          assert.equal(await page.locator("html.dark").count(), Number(theme === "dark"));
          if (stage === "after" && state === "preview") {
            const ratios = await page.evaluate(() => {
              const luminance = color => color.match(/\d+/g).slice(0,3).reduce((sum, channel, i) => {
                const v = Number(channel) / 255;
                return sum + [0.2126,0.7152,0.0722][i] * (v < 0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4);
              }, 0);
              return [...document.querySelectorAll('[data-slot=card] [role=status], [data-slot=card] li')].map(el => {
                let bg = el;
                while (getComputedStyle(bg).backgroundColor === "rgba(0, 0, 0, 0)") bg = bg.parentElement;
                const a = luminance(getComputedStyle(el).color);
                const b = luminance(getComputedStyle(bg).backgroundColor);
                return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
              });
            });
            assert.equal(ratios.length, 3);
            assert(Math.min(...ratios) >= 4.5);
          }
          await page.screenshot({ path: stage + "/" + state + "-" + theme + "-" + width + "x" + height + ".png",
            animations: "disabled", mask: [page.getByText(account.email, { exact: true })],
            maskColor: "#778899", style: "nextjs-portal {display:none!important}" });
        }
      }
    };
    await page.goto("/flights");
    await page.locator("[type=file]").waitFor({ state: "attached" });
    await capture("empty");
    if (stage === "after") {
      const action = page.getByRole("button", { name: "Preview CSV" });
      const chooser = page.waitForEvent("filechooser");
      await action.press("Enter");
      await (await chooser).setFiles({ name: "preview.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    } else {
      await upload(csv);
    }
    await page.getByText(/CSV-ONLY/).first().waitFor();
    await capture("preview");
    if (stage === "after") {
      await page.getByText("1 row accepted · 2 skipped · 2 flights · Unsaved").waitFor();
      assert.equal(await page.getByText(/^Row 7 ·/).count(), 2);
      assert.deepEqual(await page.locator("details li").allTextContents(), [
        "Row 8 · JUALAN AGENT is excluded from flight previews.",
        "Row 9 · Missing code, return sector.",
      ]);
      await inspect(page, engine);
      const action = page.getByRole("button", { name: "Preview CSV" });
      const toggle = page.locator("summary");
      const tab = engine === webkit ? "Alt+Tab" : "Tab";
      const focused = async target => {
        await page.waitForTimeout(150);
        assert(await target.evaluate(el => {
          const r = el.getBoundingClientRect();
          return el.matches(":focus-visible") && r.top >= document.querySelector("header").getBoundingClientRect().bottom
            && el.contains(document.elementFromPoint(r.x + r.width/2, r.y + r.height/2));
        }));
      };
      await action.focus();
      await page.keyboard.press(tab);
      await focused(toggle);
      await page.keyboard.press("Space");
      await page.locator("details li").first().waitFor({state:"hidden"});
      await page.keyboard.press("Enter");
      await page.locator("details li").first().waitFor();
      await page.keyboard.press("Shift+" + tab);
      await focused(action);
    }
    await upload("bad\n".repeat(6) + "wrong,columns");
    if (stage === "before") {
      await page.getByText(/No flights found/).waitFor();
      assert.equal(await page.getByRole("table").count(), 0);
    } else {
      const error = page.getByRole("alert").filter({hasText:"previous preview"});
      await error.filter({hasText:"columns H and N"}).waitFor();
      assert.equal(await page.getByText("JED-PEN").count(), 2);
      await upload(csv + '\n"broken');
      await error.filter({hasText:"quotation marks"}).waitFor();
      const file = "correct-me.csv";
      const choose = async contents => {
        await writeFile(file, contents);
        const chooser = page.waitForEvent("filechooser");
        await page.getByRole("button", { name:"Preview CSV" }).press("Enter");
        await (await chooser).setFiles(file);
      };
      await choose("short,file");
      await error.filter({hasText:"headings on row 6"}).waitFor();
      assert.equal(await page.getByText("JED-PEN").count(), 2);
      assert.equal(await page.locator("[type=file]").inputValue(), "");
      await choose(csv.replace("CSV-ONLY","CORRECTED"));
      await page.getByText(/CORRECTED/).first().waitFor();
      assert.equal(await error.count(), 0);
      await page.evaluate(() => {
        const read = File.prototype.text;
        File.prototype.text = function () {
          if (this.name === "failed.csv") return Promise.reject(new Error("Test read failure"));
          if (this.name === "slow.csv") return new Promise(resolve => {
            window.finishRead = () => resolve(read.call(this));
          });
          return read.call(this);
        };
      });
      const inject = name => page.locator("[type=file]").setInputFiles({
        name, mimeType:"text/csv", buffer:Buffer.from(csv),
      });
      await inject("failed.csv");
      await error.filter({hasText:"Could not read"}).waitFor();
      assert.equal(await page.getByText(/CORRECTED/).count(), 2);
      await inject("slow.csv");
      await page.getByText("Reading CSV…").waitFor();
      await upload(csv.replace("CSV-ONLY", "NEWER"));
      await page.getByText(/NEWER/).first().waitFor();
      await page.evaluate(() => window.finishRead());
      await page.waitForTimeout(200);
      assert.equal(await page.getByText(/NEWER/).count(), 2);
      const headings = csv.split("\n").slice(0,6).join("\n");
      await upload(headings);
      await page.getByText(/No schedule rows/).waitFor();
      await upload(headings + "\nMAR,");
      await page.getByText(/No rows accepted/).waitFor();
      await upload(csv);
      await page.getByText(/CSV-ONLY/).first().waitFor();
      const other = await page.context().newPage();
      await other.goto("/flights/audit");
      for (const reload of [false, true]) {
        if (reload) await other.reload();
        await other.getByText("Showing 2 of 2 flights").waitFor();
        await other.getByText("MANUAL-EDIT").waitFor();
        await other.getByText("KUL-MED").waitFor();
        await other.getByText("2027-02-24").waitFor();
        await other.getByText("2027-01-12").waitFor();
        assert(!await other.getByText(/CSV-ONLY/).count());
      }
      await page.reload();
      await page.getByText(/Choose a CSV/).waitFor();
      assert.equal(await page.getByRole("table").count(), 0);
    }
    assert.deepEqual(await list(), saved);
    console.log(engine.name(), stage, "passed, saved flights unchanged");
  } finally {
    await browser.close();
  }
}
async function inspect(page, engine) {
  const headers = ["Package", "Departure", "Return", "Code","Month"];
  const roles = ["rowheader","cell","cell","cell","cell"];
  const table = page.getByRole("table", { name: "CSV preview" });
  assert.deepEqual(await table.getByRole("columnheader").allTextContents(), headers);
  assert.equal(await table.getByRole("rowheader").count(), 2);
  const cdp = engine === chromium ? await page.context().newCDPSession(page) : null;
  for (const width of [320,360,390,640,720,767,768,960,1024,1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    assert.deepEqual(await page.locator("main *").evaluateAll(nodes => nodes.filter(el =>
      el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("input,select")
    ).map(el => [el.tagName,el.clientWidth,el.scrollWidth])), [], "overflow " + width);
    if (![320,390,768,1440].includes(width)) continue;
    if (cdp) {
      const { nodes } = await cdp.send("Accessibility.getFullAXTree");
      const exposed = nodes.filter(n => !n.ignored);
      assert.deepEqual(exposed.filter(n => n.role.value === "columnheader").map(n => n.name.value), headers);
      assert(exposed.some(n => n.name?.value === "Skipped rows"));
      assert(exposed.some(n => n.name?.value?.includes("Missing code, return sector.")));
      const name = exposed.find(n => n.role.value === "rowheader");
      assert.deepEqual(exposed.filter(n => n.parentId === name.parentId).map(n => n.role.value), roles);
    } else {
      const session = page._connection.toImpl(page).delegate._session;
      const { root } = await session.send("DOM.getDocument");
      const { nodeIds } = await session.send("DOM.querySelectorAll", {
        nodeId: root.nodeId, selector: "table, thead tr, tbody tr:first-child, tbody tr:first-child > td > span[aria-hidden]",
      });
      const ax = async nodeId => (await session.send("DOM.getAccessibilityPropertiesForNode", { nodeId })).properties;
      const { nodeIds: review } = await session.send("DOM.querySelectorAll", {
        nodeId: root.nodeId, selector: "details summary, details li",
      });
      assert.equal(review.length, 3);
      for (const id of review) assert(!(await ax(id)).ignored);
      const [grid, head, row, ...labels] = await Promise.all(nodeIds.map(ax));
      assert.equal(grid.role, "table");
      assert.equal(row.role, "row");
      const columns = await Promise.all(head.childNodeIds.map(ax));
      const titles = [];
      for (const column of columns) {
        assert.equal(column.role, "columnheader");
        const nodeId = column.childNodeIds[0];
        titles.push((await session.send("DOM.getOuterHTML", { nodeId })).outerHTML);
      }
      assert.deepEqual(titles, headers);
      assert.deepEqual((await Promise.all(row.childNodeIds.map(ax))).map(c => c.role), roles);
      assert.equal(labels.length, 4);
      assert(labels.every(label => label.ignored));
    }
    console.log(headers[3], width, "AX passed");
  }
  await cdp?.detach();
  await page.setViewportSize({width:320,height:510});
}
