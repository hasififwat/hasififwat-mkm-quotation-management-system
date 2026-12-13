import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { chromium, webkit } from "playwright";
import axe from "axe-core";

const read = async (file) => JSON.parse(await readFile(file));
const run = await read("run.json");
assert.equal(run.owner, "quotation-revisions-59");
assert.equal(run.url, "http://127.0.0.1:15084");
assert.equal((await read("fixture.json")).backend, run.url);
const { email, password } = await read("fixture-account.json");
assert.equal(run.sourceDir, process.cwd() + "/source");
const { clientId: client } = await read("fixture.json");
const { _id: quote } = (await read("current.json")).quotations.at(-1);
const phase = process.argv[2];
assert(["before", "after"].includes(phase));
const rules = ["label-content-name-mismatch", "color-contrast"];
const routes = {
  profile: "/clients/" + client,
  list: "/clients",
  builder: "/quotations/create",
  pdf: "/quotations/review/" + quote,
  sync: "/packages/sync",
};
const sizes = [
  [1440, 950],
  [768, 1024],
  [390, 844],
];
const uploads = ["Master Price List CSV", "MFF Flight Schedule CSV"];
const chooser = "Choose a file or drop it here";
const fixed = phase === "after";
const checkName = async (control, name) => {
  if (fixed)
    assert.equal(
      await control.and(control.page().getByRole("button", { name, exact: true })).count(),
      1,
      name,
    );
};
for (const engine of [chromium, webkit]) {
  const results = [];
  const browser = await engine.launch();
  try {
    console.log(engine.name(), browser.version(), axe.version);
    const page = await browser.newPage({ baseURL: "http://127.0.0.1:3950", colorScheme: "light" });
    page.setDefaultTimeout(60000);
    await page.goto("/");
    await page.locator("input[type=email]").fill(email);
    await page.locator("input[type=password]").fill(password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    const tab = engine === webkit ? "Alt+Tab" : "Tab";
    const button = (name) => page.getByRole("button", { name });
    const timeline = page.locator('ol[aria-label="Inquiry history"] button').first();
    const open = page.locator('[id^="inquiry-"][id$="-summary"]').getByText("Open", { exact: true });
    const active = page.getByText("Active", { exact: true }).first();
    const steps = page.getByRole("navigation", { name: "Quotation steps" }).getByRole("button");
    const link = page.locator('a[target="_blank"][href$="/pdf"]');
    for (const [route, path] of Object.entries(routes)) {
      console.log(route);
      await page.goto(path, { waitUntil: "networkidle" });
      await page.addStyleTag({ content: "* {transition:none!important;animation:none!important}" });
      await page.addScriptTag({ content: axe.source });
      if (route === "list")
        await button(/^Expand quotations for/)
          .first()
          .press("Enter");
      if (route === "pdf") {
        await link.waitFor();
        const url = await link.getAttribute("href");
        assert.equal(url, "/api/quotations/" + quote + "/pdf");
        const inline = await page.request.get(url);
        const bytes = await inline.body();
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        assert(bytes.equals(await (await page.request.get(url + "?download=1")).body()));
        const hash = createHash("sha256").update(bytes).digest("hex");
        if (phase === "before" && engine === chromium) await writeFile("hash", hash);
        assert.equal(hash, await readFile("hash", "utf8"));
        console.log(hash);
      }
      if (route === "sync")
        await page.evaluate(() => {
          const text = File.prototype.text;
          File.prototype.text = async function () {
            await new Promise((resolve) => {
              window.finishRead = resolve;
            });
            return text.call(this);
          };
        });
      for (const [width, height] of sizes)
        for (const theme of ["light", "dark"]) {
          await page.setViewportSize({ width, height });
          if ((await page.locator("html.dark").count()) !== Number(theme === "dark"))
            await page.getByLabel("Toggle theme").click();
          await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
          await page.evaluate(() => document.fonts.ready);
          const scan = async (state) => {
            const data = await page.evaluate(async (rules) => {
              const report = await window.axe.run(document, {
                elementRef: true,
                runOnly: { type: "rule", values: rules },
              });
              const counts = (group) =>
                rules.map((id) => report[group].find((r) => r.id === id)?.nodes.length ?? 0);
              const badges =
                [...report.violations, ...report.passes]
                  .filter((r) => r.id === "color-contrast")
                  .flatMap((r) => r.nodes)
                  .filter(
                    (n) =>
                      ["Open", "Active"].includes(n.element?.textContent) &&
                      n.element.closest('[data-slot="badge"]'),
                  )
                  .map((n) => [n.element.textContent, n.any[0].data.contrastRatio]) ?? [];
              return {
                manual: report.incomplete.flatMap((r) =>
                  r.nodes.map((n) => [n.element?.tagName, n.any[0]?.message]),
                ),
                fail: counts("violations"),
                pass: counts("passes"),
                badges,
              };
            }, rules);
            results.push({ route, state, width, theme, ...data });
            console.log(width, theme, state, data.fail, data.badges);
            if (route === "profile") assert(data.badges.some(([name]) => name === "Open"));
            if (route === "profile" || route === "list")
              assert(data.badges.some(([name]) => name === "Active"));
            const names = { builder: 4, pdf: width >= 640 ? 1 : 0, sync: 2 };
            assert.deepEqual(
              data.fail,
              fixed ? [0, 0] : [names[route] ?? 0, Number(route === "profile" && theme === "light")],
            );
          };
          if (route === "profile") {
            await open.waitFor();
            if ((await timeline.getAttribute("aria-expanded")) === "false") await timeline.press("Space");
            await active.waitFor();
            if (width === 1440 && theme === "light" && engine === chromium)
              await open.screenshot({ path: phase + ".png" });
          }
          if (route === "list") await active.waitFor();
          if (route === "builder") {
            await steps.nth(3).waitFor();
            const short = width < 1024;
            const labels = ["Client Details", "Package Selection", "Add-ons & Discounts", "Review"];
            const visible = short ? ["Client", "Package", "Extras", "Review"] : labels;
            if (theme === "light" && engine === chromium)
              await steps
                .first()
                .locator("..")
                .screenshot({ path: phase + width + ".png" });
            await steps.nth(1).press("Shift+" + tab);
            for (let i = 0; i < 4; i++) {
              if (i) await page.keyboard.press(tab);
              const prefix = i + 1 + (fixed ? ". " : " ");
              const text = await steps.nth(i).locator(":scope > span:visible")
                .evaluateAll(parts => parts.map(part => part.firstChild.textContent.trim()).join(" "));
              assert.equal(text, prefix + visible[i]);
              await checkName(
                steps.nth(i),
                prefix + (short && i === 2 ? "Extras (Add-ons & Discounts)" : labels[i]),
              );
              assert(await steps.nth(i).evaluate((n) => n.matches(":focus-visible")));
            }
          }
          if (route === "pdf") {
            assert.equal((await link.innerText()).trim(), width < 640 ? "Open" : "Open in New Tab");
            if (fixed)
              assert.equal(
                await link
                  .and(page.getByRole("link", { name: "Open in New Tab (issued PDF)", exact: true }))
                  .count(),
                1,
              );
            await link.focus();
            await page.keyboard.press("Shift+" + tab);
            await page.keyboard.press(tab);
            assert(await link.evaluate((n) => n.matches(":focus-visible")));
          }
          await scan(route);
          if (route === "sync")
            for (const label of uploads) {
              const field = button(label);
              await checkName(field, label + " " + chooser);
              const file = page.waitForEvent("filechooser");
              await field.press("Enter");
              await (
                await file
              ).setFiles({ name: "sample.csv", mimeType: "text/csv", buffer: Buffer.from("sample") });
              await field.getByText("Reading file…").waitFor();
              assert(await field.isDisabled());
              await checkName(field, label + " Reading file…");
              await scan("reading");
              await page.evaluate(() => window.finishRead());
              await field.getByText("sample.csv").waitFor();
              await checkName(field, "Remove " + label + " sample.csv");
              await scan("selected");
              await button("Remove " + label).press("Space");
              await field.getByText(chooser).waitFor();
              await checkName(field, label + " " + chooser);
            }
        }
      await writeFile(phase + "-" + engine.name() + ".json", JSON.stringify(results));
    }
    console.log(
      engine.name(),
      results.length,
      "scans",
      results.filter((r) => r.fail.some(Boolean)).length,
      "with violations",
    );
  } finally {
    await browser.close();
  }
}
