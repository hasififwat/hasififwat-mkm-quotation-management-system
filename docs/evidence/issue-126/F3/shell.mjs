import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  console.log("Fixture base", run.sourceCommit, browser.version());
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
  const phase = process.argv[2];
  assert(["before", "after", "verify"].includes(phase));
  const trigger = page.getByRole("button", { name: "Toggle Sidebar" });
  const drawer = page.getByRole("dialog", { name: "Sidebar" });
  const focused = locator => locator.evaluate(node => node === document.activeElement);
  const dismiss = async () => {
    await drawer.waitFor({ state: "detached" });
    await page.waitForFunction(() => !document.body.style.pointerEvents);
    const restored = await focused(trigger);
    console.log("Focus restored", restored);
    if (phase !== "before") assert(restored);
  };
  if (phase === "verify") {
    const nav = page.getByRole("navigation", { name: "Workspace" });
    const crumb = page.getByRole("navigation", { name: "Breadcrumb" });
    const destinations = [
      ["Packages", "/packages"],
      ["Quotations", "/quotations"],
      ["Clients", "/clients"],
      ["Sync Packages", "/packages/sync"],
      ["Flight Audit", "/flights/audit"],
    ];
    const active = async (name, current) => {
      const link = nav.locator("a[aria-current]");
      await link.waitFor();
      assert.equal(await link.innerText(), name);
      assert.equal(await link.getAttribute("aria-current"), current);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    };
    await page.setViewportSize({ width: 1440, height: 950 });
    await page.goto("/packages");
    await nav.waitFor();
    assert.deepEqual(await nav.getByRole("link").allTextContents(), destinations.map(([name]) => name));
    await page.getByText(/^Revision Verification/).waitFor();
    for (const [name, url] of destinations) {
      await nav.getByRole("link", { name, exact: true }).click();
      await page.waitForURL("**" + url);
      await active(name, "page");
      await crumb.getByText(name, { exact: true }).waitFor();
      console.log(name);
    }
    await trigger.focus();
    await page.keyboard.press("Space");
    await page.waitForFunction(el => el.getBoundingClientRect().right <= 0, await nav.elementHandle());
    assert.equal(await trigger.getAttribute("aria-expanded"), "false");
    await page.keyboard.press("Shift+Tab");
    assert.equal(await page.getByRole("button", { name: "Sign Out" }).evaluate(el => el === document.activeElement), false);
    await trigger.focus();
    await page.keyboard.press("Control+b");
    await page.waitForFunction(el => el.getBoundingClientRect().left >= 0, await nav.elementHandle());
    await nav.waitFor();
    for (const [url, section, title] of [
      ["/clients/create", "Clients", "New Client"],
      ["/clients/" + fixture.clientId, "Clients"],
      ["/packages/stats", "Packages", "Package Usage"],
      ["/packages/create-from-schedule", "Packages", "Import from Schedule"],
      ["/packages/edit/" + fixture.packageId, "Packages", "Edit Package"],
      ["/quotations/duplicates", "Quotations", "Duplicates"],
      ["/quotations/edit/" + fixture.quotationId, "Quotations", "Edit Quotation"],
      ["/quotations/review/" + fixture.quotationId, "Quotations"],
      ["/quotations/" + fixture.quotationId + "/history", "Quotations"],
    ]) {
      await page.goto(url);
      await active(section, "location");
      if (title) {
        await crumb.getByText(title, { exact: true }).waitFor();
        await crumb.getByRole("link", { name: section }).click();
        await page.waitForURL("**/" + section.toLowerCase());
      }
      console.log(section, title ?? "detail");
    }
    for (const [section, action] of [["clients", "Create Client"], ["quotations", "Create Quotation"]]) {
      await page.goto("/" + section + "?q=Revision");
      const link = page.getByRole("link", { name: action });
      await link.focus();
      await page.keyboard.press("Enter");
      await page.waitForURL("**/" + section + "/create");
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const open = async () => {
      await trigger.and(page.locator('[aria-haspopup="dialog"]')).waitFor();
      await trigger.focus();
      await page.keyboard.press("Enter");
      await drawer.waitFor();
      assert(await focused(nav.locator("a[aria-current]")));
    };
    await open();
    await page.keyboard.press("Shift+Tab");
    assert(await focused(nav.getByRole("link", { name: "Packages", exact: true })));
    await page.keyboard.press("Shift+Tab");
    assert(await focused(drawer.getByRole("button", { name: "Close" })));
    await page.keyboard.press("Space");
    await dismiss();
    await open();
    await page.mouse.click(365, 400);
    await dismiss();
    await open();
    await nav.getByRole("link", { name: "Clients" }).press("Enter");
    await page.waitForURL("**/clients");
    await dismiss();
    await open();
    await page.setViewportSize({ width: 768, height: 1024 });
    await drawer.waitFor({ state: "detached" });
    await nav.waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await nav.waitFor({ state: "hidden" });
    await open();
    await nav.getByRole("link", { name: "Clients" }).press("Enter");
    await dismiss();
    await open();
    await drawer.getByRole("button", { name: "Sign Out" }).press("Enter");
    await page.waitForURL(url => url.pathname === "/");
    for (const path of ["/packages/sync", "/clients/create", "/quotations/create", "/flights/audit", "/dashboard"]) {
      await page.goto(path);
      assert.equal(new URL(page.url()).pathname, "/");
      await page.getByRole("button", { name: "Login" }).waitFor();
      console.log("Signed out redirect", path);
    }
  } else {
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await page.getByLabel("Toggle theme").click();
      for (const [width, height] of [[1440, 950], [768, 1024], [390, 844]]) {
        await page.setViewportSize({ width, height });
        await page.goto("/packages/create");
        await page.getByRole("heading", { name: "Create Package", exact: true }).waitFor();
        await page.getByRole("button", { name: "Next", exact: true }).waitFor();
        await page.getByLabel("Breadcrumb").getByRole("link", { name: "Packages" }).focus();
        const capture = async state => {
          await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
          await page.evaluate(async () => {
            await document.fonts.ready;
            await Promise.all(document.getAnimations().filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished.catch(() => {})));
            window.scrollTo(0, 0);
          });
          await page.mouse.move(0, 0);
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
          await page.screenshot({
            path: `${phase}/${state}-${theme}-${width}x${height}.png`,
            animations: "disabled",
            mask: [page.getByText(account.email, { exact: true })],
            maskColor: "#778899",
            style: "nextjs-portal { display: none !important }",
          });
        };
        await capture("package-create");
        if (width === 390) {
          await trigger.focus();
          await page.keyboard.press("Enter");
          await drawer.waitFor();
          await drawer.getByText(account.email, { exact: true }).waitFor();
          await capture("drawer");
          const closeCount = await drawer.getByRole("button", { name: "Close" }).count();
          console.log("Close buttons", closeCount);
          if (phase === "after") {
            assert.equal(closeCount, 1);
            assert(await focused(drawer.getByRole("link", { name: "Packages", exact: true })));
          }
          await page.keyboard.press("Escape");
          await dismiss();
        }
      }
    }
  }
} finally {
  await browser.close();
}
