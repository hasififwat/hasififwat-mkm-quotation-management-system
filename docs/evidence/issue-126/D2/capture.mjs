import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium } from "playwright";

const run = JSON.parse(await readFile("run.json"));
const fixture = JSON.parse(await readFile("fixture.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
const account = JSON.parse(await readFile("fixture-account.json"));
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
const output = process.argv[2];
assert(["before", "after"].includes(output));
await mkdir(output);
const browser = await chromium.launch({ channel: "chromium", executablePath: process.env.CHROMIUM_PATH });
try {
  console.log("Fixture base", run.sourceCommit, output, browser.version());
  const page = await browser.newPage({
    baseURL: `http://127.0.0.1:${port}`,
    timezoneId: "Asia/Kuala_Lumpur",
    locale: "en-US",
    colorScheme: "light",
  });
  await page.goto("/");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.getByRole("button", { name: "Login" }).click();
  await page.waitForURL("**/packages");
  const ids = JSON.parse(await readFile("ids.json"));
  const { createHash } = await import("node:crypto");
  const { writeFile } = await import("node:fs/promises");
  const hashes = {};
  for (const key of ["current", "historical"]) {
    const url = "/api/quotations/" + ids[key] + "/pdf";
    const inline = await page.request.get(url);
    assert.equal(inline.status(), 200);
    const download = await page.request.get(url + "?download=1");
    assert.match(download.headers()["content-disposition"], /^attachment/);
    const bytes = await inline.body();
    assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
    assert(bytes.equals(await download.body()));
    hashes[key] = createHash("sha256").update(bytes).digest("hex");
    assert.equal(inline.headers().etag, '"' + hashes[key] + '"');
  }
  assert.notEqual(hashes.current, hashes.historical);
  if (output === "before") await writeFile("hashes.json", JSON.stringify(hashes));
  else assert.deepEqual(hashes, JSON.parse(await readFile("hashes.json")));
  console.log(hashes);
  for (const [state, path] of Object.entries({
    overview: "/quotations/review/" + ids.current,
    history: "/quotations/" + ids.historical + "/history",
    archived: "/quotations/review/" + ids.archived,
  })) {
    await page.goto(path);
    const selected = page.locator("article [role=tab][aria-selected=true]");
    await selected.waitFor();
    if (state === "overview") await page.getByLabel("Download issued PDF").waitFor();
    if (state === "history")
      await page.locator("article ol button, article ol a[aria-label^='Open PDF']").last().waitFor();
    if (state === "archived") await page.getByText(/No issued original/).waitFor();
    for (const theme of ["light", "dark"]) {
      if ((await page.locator("html.dark").count()) !== Number(theme === "dark"))
        await page.getByLabel("Toggle theme").click();
      for (const [width, height] of [
        [1440, 950],
        [768, 1024],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height });
        await selected.focus();
        await page.keyboard.press(state === "history" ? "End" : "Home");
        await page.locator("[role=tab][aria-selected=true]").waitFor();
        await page.waitForTimeout(650);
        await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
        await page.evaluate(async () => {
          await document.fonts.ready;
          window.scrollTo(0, 0);
        });
        await page.mouse.move(0, 0);
        assert.equal(await page.locator('input[type="password"]').count(), 0);
        const name = `${state}-${theme}-${width}x${height}`;
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, name);
        console.log(name);
        await page.screenshot({
          path: `${output}/${name}.png`,
          animations: "disabled",
          mask: [page.getByText(account.email, { exact: true })],
          maskColor: "#778899",
          style: "nextjs-portal { display: none !important }",
        });
      }
    }
  }
} finally {
  await browser.close();
}
