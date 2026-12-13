import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { chromium, webkit } from "playwright";

const read = async (name) => JSON.parse(await readFile(name + ".json"));
const run = await read("run");
assert.equal(run.owner, "quotation-revisions-59");
assert.equal(run.url, "http://127.0.0.1:15082");
assert.equal(run.sourceDir, process.cwd() + "/source");
const { clientId, backend, sourceCommit } = await read("fixture");
assert.equal(backend, run.url);
assert.equal(sourceCommit, run.sourceCommit);
const { _id: id, package_id: pid } = (await read("current")).quotations.at(-1);
const pages = [
  "/dashboard",
  "/clients",
  "/clients/create",
  "/clients/" + clientId,
  "/flights",
  "/flights/audit",
  "/packages",
  "/packages/create",
  "/packages/create-from-schedule",
  "/packages/edit/" + pid,
  "/packages/stats",
  "/packages/sync",
  "/quotations",
  "/quotations/create",
  "/quotations/duplicates",
  "/quotations/edit/" + id,
  "/quotations/review/" + id,
  "/quotations/" + id + "/history",
];
const pdf = "/api/quotations/" + id + "/pdf";
const baseURL = "http://127.0.0.1:3949";
const sizes = [
  [1440, 950],
  [768, 1024],
  [390, 844],
  [320, 640],
];
const engine = { chromium, webkit }[process.argv[2]];
const browser = await engine.launch();
const issues = [];
try {
  const page = await browser.newPage({ baseURL });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) =>
    issues.push([new URL(page.url()).pathname, e.name]),
  );
  const api = page.request;
  for (const path of pages) {
    const res = await api.get(path, { maxRedirects: 0 });
    assert.equal(res.status(), 307, path);
    assert.equal(new URL(res.headers().location, baseURL).pathname, "/");
  }
  for (const path of [
    "clients/create",
    "packages/create",
    "packages/update",
    "packages/create-with-flight",
    "quotations/create",
    "quotations/update",
  ]) {
    assert.equal(
      (await api.post("/api/" + path, { data: {} })).status(),
      401,
      path,
    );
  }
  assert.equal((await api.get(pdf)).status(), 401);
  console.log(engine.name(), "anonymous redirects and API denials passed");
  async function login({ email, password }) {
    await page.goto("/");
    await page.locator("[type=email]").fill(email);
    await page.locator("[type=password]").fill(password);
    await page.getByRole("button", { name: "Login" }).press("Enter");
    await page.waitForURL("**/packages");
  }
  async function inspect(path) {
    console.log("checking", path);
    const response = await page.goto(path, { waitUntil: "networkidle" });
    assert.equal(response.status(), path === "/qa-missing" ? 404 : 200, path);
    assert.equal(new URL(page.url()).pathname, path);
    await page.locator("h1:visible,h2:visible").first().waitFor();
    if (path.includes("/edit/") && path.startsWith("/quotations"))
      await page.locator("#notes").waitFor();
    const toggle = page.getByRole("button", {
      name:
        path === "/clients" ? /Expand quotations for/ : /quotation details for/,
    });
    if (path === "/clients" || path === "/quotations") {
      const count = path === "/clients" ? 1 : 2;
      for (let i = 0; i < count; i++)
        await toggle.nth(i).press(i ? "Space" : "Enter");
      assert.equal(
        (await page
          .getByRole("button", {
            name: /Collapse (quotations for|quotation details for)/,
          })
          .count()) >= count,
        true,
      );
      await page.waitForLoadState("networkidle");
    }
    await page.addStyleTag({
      content: "*,*::before,*::after{transition:none!important}",
    });
    await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(
        (t) => document.documentElement.classList.toggle("dark", t === "dark"),
        theme,
      );
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height });
        await page.evaluate(
          () =>
            new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(() => r())),
            ),
        );
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (overflow > 0) issues.push([path, theme, width, overflow]);
        if (width === 320 || width === 1440) {
          const results = await page.evaluate(async () =>
            (
              await window.axe.run(document, {
                runOnly: {
                  type: "tag",
                  values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
                },
              })
            ).violations.map((v) => [
              v.id,
              v.nodes[0].target,
              v.nodes[0].failureSummary,
            ]),
          );
          if (results.length) issues.push([path, theme, width, results]);
        }
      }
    }
    console.log("checked", path, await page.locator("h1").count());
  }
  for (const path of ["/", "/sign-up", "/qa-missing"]) await inspect(path);
  await login(await read("fixture-account"));
  assert.equal((await api.get(pdf)).status(), 200);
  if (process.argv[3] === "accessibility") {
    for (const path of [
      "/clients/" + clientId,
      "/packages/sync",
      "/quotations/create",
      "/quotations/edit/" + id,
      "/quotations/review/" + id,
    ])
      await inspect(path);
  } else {
    for (const path of pages) await inspect(path);
    await page.context().clearCookies();
    await login(await read("admin"));
    for (const path of pages)
      assert.equal(
        (await api.get(path, { maxRedirects: 0 })).status(),
        200,
        path,
      );
    assert.equal((await api.get(pdf)).status(), 200);
    const account = {
      email: randomUUID() + "@example.invalid",
      password: randomUUID(),
    };
    await page.goto("/sign-up", { waitUntil: "networkidle" });
    for (const [name, value] of Object.entries({
      ...account,
      confirmPassword: account.password,
      fullName: "QA Agent",
      branch: "Disposable",
    }))
      await page.locator("#" + name).fill(value);
    await page.locator("form button").press("Enter");
    await page.getByText(/Account created successfully/).waitFor();
    await page.context().clearCookies();
    await login(account);
    console.log("admin read, provisioning and new account login passed");
  }
} finally {
  console.log(JSON.stringify(issues));
  await browser.close();
}
assert.deepEqual(issues, []);
