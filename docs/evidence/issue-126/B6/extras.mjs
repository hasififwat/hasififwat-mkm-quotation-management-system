import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const read = async name => JSON.parse(await readFile(name + ".json"));
const run = await read("run");
const fixture = await read("fixture");
assert.equal(run.owner, "quotation-revisions-59");
assert.equal(run.url, "http://127.0.0.1:15076");
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
assert.equal(process.env.REVISION_UI_WEB_PORT, "3946");
const account = await read("fixture-account");
const mode = process.argv[2];
assert(["check", "write", "compare"].includes(mode));
const mixed = [["Transfer", 3, 12.35], ["Meals", 2, 10], ["Group", 2, -5.19], ["Child", 1, -3]];
const edited = [["Lunch", 2, 13.25], ["Family", 3, -1.25]];
const revisions = [
  ["Multiple extras", mixed, "4,843.67"],
  ["Edited extras", edited, "4,822.75"],
  ["Skipped extras", edited, "4,822.75"],
];

if (mode !== "check") assert.deepEqual(await read("start"), await read("nav"));
if (mode === "compare") {
  const start = await read("start");
  const end = await read("end");
  const items = id => end.items.filter(item => item.quotation_id === id);
  const [source, ...saved] = end.quotations;
  assert.deepEqual(source, start.quotations[0]);
  assert.deepEqual(items(source._id), start.items);
  assert.equal(saved.length, revisions.length);
  assert.equal(end.receipts.length, 3);
  assert.equal(end.artifacts.length, 3);
  assert(end.artifacts.every(row => row.state.kind === "ready"));
  for (const [i, row] of saved.entries()) {
    const [note, lines, amount] = revisions[i];
    assert.equal(row.notes, note);
    assert.equal(row.total_amount, Number(amount.replace(",", "")));
    for (const key of ["family_id", "client_id", "pic_name", "branch", "flight_snapshot", "package_snapshot", "hotels_snapshot"])
      assert.deepEqual(row[key], source[key], key);
    assert.deepEqual(items(row._id).map(x => [x.description, x.quantity, x.unit_price]), [["Quad", 4, 1200], ...lines]);
  }
  console.log("No cancellation writes. Original, snapshots, signed lines and three ready artifacts verified.");
  process.exit(0);
}

for (const engine of mode === "check" ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    const context = await browser.newContext({ baseURL: "http://127.0.0.1:3946", viewport: { width: 320, height: 640 } });
    const page = await context.newPage();
    const button = name => page.getByRole("button", { name, exact: true });
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await button("Login").click();
    await page.waitForURL("**/packages");
    page.setDefaultTimeout(8000);
    const save = button("Save new revision");
    const total = page.getByRole("complementary", { name: "Quotation summary" }).getByRole("status");
    const input = (kind, key, i = 0) => page.locator("#" + kind + "-" + key + "-" + i);
    async function focus(locator) {
      await page.waitForTimeout(300);
      assert(await locator.evaluate(el => {
        const rect = el.getBoundingClientRect();
        return el === document.activeElement && el.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
      }), String(locator));
    }
    async function audit() {
      await page.addScriptTag({path: "node_modules/axe-core/axe.min.js"});
      assert.deepEqual(await page.evaluate(async () => (await window.axe.run(document.querySelector("#quotation-form"), {
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21aa"] },
      })).violations.map(v => v.id)), []);
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    async function edit(id, note, skip = false) {
      await page.goto("/quotations/edit/" + id);
      await page.locator("#notes").fill(note);
      if (!skip) {
        await button("Next").click();
        await button("Next").click();
      }
    }
    async function fill(kind, index, [name, pax, price]) {
      await input(kind, "name", index).fill(name);
      await input(kind, "price", index).fill(String(Math.abs(price)));
      await input(kind, "pax", index).fill(String(pax));
    }
    const sections = [["addon", "Add Item", "Remove add-on 1"], ["discount", "Add Discount", "Remove discount 1"]];
    await edit(fixture.quotationId, revisions[0][0]);
    for (const [i, [kind, add, remove]] of sections.entries()) {
      const pax = input(kind, "pax");
      if (mode === "check") {
        await button(remove).press("Enter");
        await focus(button(add));
        await page.getByText(i ? "No discounts added yet" : "No add-ons added yet").waitFor();
        await audit();
        await button(add).press("Space");
        await focus(input(kind, "name"));
        await input(kind, "name").fill("   ");
        await page.getByText("Enter a description.").waitFor();
        await input(kind, "name").fill("Temporary");
        for (const value of ["", "0", "-1", "1.5"]) {
          await pax.fill(value);
          await page.locator("#" + kind + "-pax-0-error").waitFor();
          assert.equal(await pax.inputValue(), value);
          assert.equal(await pax.getAttribute("aria-invalid"), "true");
          assert.equal(await pax.getAttribute("aria-describedby"), kind + "-pax-0-error");
          assert.match(await total.innerText(), /Check prices and quantities/);
          await button("Previous").click();
          await save.press("Enter");
          await focus(pax);
        }
        await audit();
      }
      await fill(kind, 0, mixed[i * 2]);
      await button(add).press("Enter");
      await focus(input(kind, "name", 1));
      await fill(kind, 1, mixed[i * 2 + 1]);
    }
    await audit();
    assert.match(await total.innerText(), /4,843.67/);
    if (mode === "check") {
      await page.getByRole("link", {name: "Cancel"}).click();
      await page.waitForURL("**/review/*");
      console.log(browser.version(), "empty, invalid, focus, multiple items, axe and cancellation passed");
      continue;
    }
    const observer = await context.newPage();
    const issued = new Map();
    async function pdf(id) {
      const response = await observer.request.get("/api/quotations/" + id + "/pdf");
      assert.equal(response.status(), 200);
      return response.body();
    }
    let id;
    for (const [i, [note, lines, amount]] of revisions.entries()) {
      if (i > 0) await edit(id, note, i === 2);
      if (i === 1) {
        for (const [j, [kind, add, remove]] of sections.entries()) {
          const survivor = await input(kind, "name", 1).elementHandle();
          await button(remove).press("Space");
          await focus(button(add));
          assert(await input(kind, "name").evaluate((el, old) => el === old, survivor));
          const [name, pax, price] = mixed[j * 2 + 1];
          assert.equal(await input(kind, "name").inputValue(), name);
          assert.equal(await input(kind, "pax").inputValue(), String(pax));
          assert.equal(await input(kind, "price").inputValue(), String(Math.abs(price)));
          await fill(kind, 0, edited[j]);
        }
        await button("Previous").click();
        await button("Next").click();
      }
      assert((await total.innerText()).includes(amount));
      await save.press("Enter");
      await page.waitForURL("**/review/*?saved=1");
      const url = new URL(page.url());
      url.search = "";
      id = url.pathname.split("/").at(-1);
      await observer.goto(url.href);
      for (const reload of [false, true]) {
        if (reload) await observer.reload();
        await observer.getByText(note, {exact: true}).first().waitFor();
        await observer.getByText(amount).first().waitFor();
        for (const [name, pax, price] of lines) {
          const row = observer.getByRole("listitem").filter({has: observer.getByText(name, {exact: true})});
          const text = (await row.innerText()).replace(/\s+/g, " ");
          assert(text.includes(Math.abs(price).toFixed(2) + " × " + pax), text);
          assert(text.endsWith((price < 0 ? "-" : "") + "RM " + Math.abs(price * pax).toFixed(2)), text);
        }
      }
      await observer.getByLabel(/Download .*PDF/i).waitFor();
      const bytes = await pdf(id);
      const text = execFileSync("pdftotext", ["-layout", "-", "-"], {input: bytes}).toString().replace(/\s+/g, " ");
      assert(text.includes(amount));
      for (const [name, pax, price] of lines) {
        const charge = (price < 0 ? "- " : "") + "RM " + Math.abs(price * pax).toFixed(2);
        assert(text.includes(name.toUpperCase()));
        assert(text.includes(charge), charge);
      }
      issued.set(id, bytes);
      console.log(note, amount, "verified in another tab, after reload and in PDF");
    }
    assert.equal(issued.size, 3);
    for (const [key, bytes] of issued) assert(bytes.equals(await pdf(key)));
  } finally {
    await browser.close();
  }
}
