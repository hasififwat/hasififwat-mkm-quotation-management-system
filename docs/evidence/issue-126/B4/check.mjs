import assert from "node:assert/strict";
import { mkdir, readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const run = JSON.parse(await readFile("run.json"));
const fixture = JSON.parse(await readFile("fixture.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.equal(run.url, "http://127.0.0.1:15072");
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
const account = JSON.parse(await readFile("fixture-account.json"));
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert.equal(port, 3944);
const output = process.argv[2];
assert(["before", "after", "check", "write"].includes(output));

for (const engine of output === "check" ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    console.log(
      "Snapshot source before overrides",
      run.sourceCommit,
      output,
      browser.version(),
    );
    const context = await browser.newContext({
      baseURL: `http://127.0.0.1:${port}`,
      timezoneId: "Asia/Kuala_Lumpur",
      locale: "en-US",
      colorScheme: "light",
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");

    page.setDefaultTimeout(12000);
    const button = (name) => page.getByRole("button", { name, exact: true });
    const picker = page
      .locator("#quotation-form")
      .getByRole("combobox")
      .first();
    const flight = page.locator("#flight_id");
    const room = page.locator("#room-Quad");
    const pax = page.locator("#pax-Quad");
    async function create() {
      await page.goto("/quotations/create?client_id=" + fixture.clientId);
      await button("Use this destination").click();
      await page.locator("#notes").fill("B4 sample");
      await button("Next").click();
      await picker.waitFor();
    }
    async function choose(name) {
      await picker.press("Enter");
      const input = page.getByPlaceholder("Search select a package");
      await input.fill(name);
      await page.getByRole("option", { name: new RegExp(name) }).waitFor();
      await input.press("Enter");
      await input.waitFor({ state: "hidden" });
    }
    async function allocate() {
      await flight.press("Space");
      await page.getByRole("option").first().press("Enter");
      await room.click();
      await pax.fill("3");
      await page.locator("#room-Double").click();
      await page.locator("#pax-Double").fill("2");
    }
    const dialog = page.getByRole("dialog");
    const catalog = page.getByLabel("Current catalog package");
    const use = button("Use reviewed selection");
    const review = button("Review catalog to replace selection");
    const save = button("Save new revision");
    async function focused(locator) {
      await page.waitForTimeout(300);
      assert(
        await locator.evaluate((el) => el === document.activeElement),
        await page.evaluate(() =>
          document.activeElement.outerHTML.slice(0, 150),
        ),
      );
    }
    async function audit(selector) {
      await page.waitForTimeout(300);
      await page.addScriptTag({ path: "node_modules/axe-core/axe.min.js" });
      const failures = await page.evaluate(
        async (selector) =>
          (
            await window.axe.run(document.querySelector(selector), {
              runOnly: {
                type: "tag",
                values: ["wcag2a", "wcag2aa", "wcag21aa"],
              },
            })
          ).violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
        selector,
      );
      assert.deepEqual(failures, []);
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    async function draft() {
      return page
        .locator("#quotation-form")
        .evaluate((form) =>
          [
            ...form.querySelectorAll(
              "input,button[role=combobox],button[role=checkbox]",
            ),
          ].map((el) => [
            el.id,
            el.value,
            el.checked,
            el.getAttribute("aria-checked"),
            el.textContent,
          ]),
        );
    }
    if (output === "check") {
      await page.setViewportSize({ width: 320, height: 640 });
      await create();
      await page.getByRole("button", { name: /1. Client Details/ }).click();
      await page.getByRole("button", { name: /3. Extras/ }).press("Enter");
      await focused(picker);
      await button("Next").press("Enter");
      await focused(picker);
      assert.equal(
        await picker.getAttribute("aria-describedby"),
        "package-error",
      );
      assert.match(await picker.ariaSnapshot(), /combobox "Select Package"/);
      await picker.press("Space");
      await page.getByPlaceholder("Search select a package").fill("missing");
      await page.getByText("No options found.").waitFor();
      await audit("[role=dialog]");
      await page.keyboard.press("Escape");
      await focused(picker);
      await choose("Safa Family");
      await button("Next").press("Enter");
      await focused(flight);
      assert.equal(
        await flight.getAttribute("aria-describedby"),
        "flight-error",
      );
      await allocate();
      assert.match(await flight.ariaSnapshot(), /Flight Selection/);
      await audit("#quotation-form");
      const more = button("Increase pax for Quad");
      const less = button("Decrease pax for Quad");
      const charge = page.locator('output[for="pax-Quad"]');
      assert.match(await pax.ariaSnapshot(), /spinbutton "Pax for Quad"/);
      await less.press("Enter");
      await less.press("Space");
      await focused(less);
      assert.equal(await pax.inputValue(), "1");
      assert(await less.isDisabled());
      await more.tap();
      assert.equal(await pax.inputValue(), "2");
      await more.press("Space");
      assert.match(await charge.textContent(), /3,600.00/);
      assert.match(
        await page.locator('output[for="pax-Double"]').textContent(),
        /1,776.58/,
      );
      for (const value of ["", "0", "-1", "1.5"]) {
        await pax.fill(value);
        await button("Next").press("Enter");
        await focused(pax);
        assert.equal(
          await pax.getAttribute("aria-describedby"),
          "pax-Quad-error",
        );
        assert.match(await charge.textContent(), /Unavailable/);
      }
      await pax.fill("3");
      await room.press("Space");
      assert.equal(await page.locator("#pax-Double").inputValue(), "2");
      await room.press("Space");
      await pax.fill("3");
      const initial = await draft();
      await choose("Safa Family");
      await focused(picker);
      assert.deepEqual(await draft(), initial);
      for (const key of ["Escape", "Enter"]) {
        await choose("Marwa Family");
        await dialog.waitFor();
        await focused(dialog.getByRole("button", { name: "Cancel" }));
        assert.match(await dialog.ariaSnapshot(), /Switch to Marwa Family/);
        await audit("[role=dialog]");
        await page.keyboard.press(key);
        await dialog.waitFor({ state: "hidden" });
        await focused(picker);
        assert.deepEqual(await draft(), initial);
      }
      await button("Review latest catalog").click();
      await catalog.waitFor();
      await use.press("Enter");
      await focused(picker);
      assert.deepEqual(await draft(), initial);
      await choose("No departures");
      await button("Switch package").press("Space");
      await focused(picker);
      assert.equal(await pax.count(), 0);
      assert.match(await flight.innerText(), /No flights available/);
      await page.getByText("No rooms available for this package.").waitFor();
      await button("Next").press("Enter");
      await page.locator("#flight-error").waitFor();
      console.log(
        "picker, validation, same ID, cancel, Escape, confirm, empty departures passed",
      );

      let fail = true;
      await page.routeWebSocket(
        run.url.replace("http:", "ws:") + "/**",
        (socket) => {
          const server = socket.connectToServer();
          server.onMessage((message) =>
            setTimeout(() => socket.send(message), 300),
          );
          socket.onMessage((message) => {
            const request = JSON.parse(message);
            for (const change of request.modifications ?? []) {
              if (fail && change.udfPath === "packages:listWithRooms")
                change.args = [{ searchTerm: 42 }];
            }
            server.send(JSON.stringify(request));
          });
        },
      );
      await page.goto("/quotations/edit/" + fixture.quotationId);
      await page.locator("#notes").fill("Keep this draft");
      await button("Next").click();
      await page
        .getByText(/01\/01\/2027/)
        .first()
        .waitFor();
      await page.locator("#saved-price-0").fill("1100.25");
      await button("Decrease pax for Quad, room 1").tap();
      assert.match(
        await page.locator('output[for="saved-pax-0"]').textContent(),
        /3,300.75/,
      );
      await audit("#quotation-form");
      await page.locator("#saved-pax-0").fill("2");
      const retained = await draft();
      await review.press("Enter");
      await button("Loading catalog...").waitFor();
      await page.getByText(/Could not load the latest package/).waitFor();
      assert.deepEqual(await draft(), retained);
      fail = false;
      for (const key of ["Escape", "Cancel"]) {
        await review.press("Enter");
        await catalog.waitFor();
        assert.equal(await catalog.inputValue(), "");
        assert(await use.isDisabled());
        await catalog.selectOption({ label: "Marwa Family" });
        await audit("[role=dialog]");
        if (key === "Escape") await page.keyboard.press(key);
        else await button("Cancel replacement review").click();
        await dialog.waitFor({ state: "hidden" });
        await focused(review);
        assert.deepEqual(await draft(), retained);
      }
      await review.click();
      await catalog.selectOption({ label: "Marwa Family" });
      await use.press("Enter");
      await focused(picker);
      assert.match(await picker.innerText(), /Marwa Family/);
      assert.equal(await pax.count(), 0);
      assert.equal(await flight.innerText(), "Select a flight");
      assert.equal(
        await page.locator("#notes").inputValue(),
        "Keep this draft",
      );
      assert.equal(
        await page.locator("#discount-name-0").inputValue(),
        "Group discount",
      );
      console.log(
        "failed review, recovery, archived selection, edited values and replacement passed",
      );
    }
    if (output === "write") {
      assert.deepEqual(
        JSON.parse(await readFile("start.json")),
        JSON.parse(await readFile("nav.json")),
      );
      const observer = await page.context().newPage();
      async function pdf(id) {
        const response = await observer.request.get(
          "/api/quotations/" + id + "/pdf",
        );
        assert.equal(response.status(), 200);
        const bytes = await response.body();
        assert.equal(bytes.subarray(0, 5).toString(), "%PDF-");
        return bytes;
      }
      async function verify(note, name, amount) {
        await save.press("Enter");
        await page.waitForURL("**/review/*?saved=1");
        const url = new URL(page.url());
        url.search = "";
        await observer.goto(url.href);
        for (const reload of [false, true]) {
          if (reload) await observer.reload();
          await observer.getByText(note, { exact: true }).first().waitFor();
          await observer.getByText(name, { exact: true }).first().waitFor();
          await observer
            .getByText(amount, { exact: false })
            .filter({ visible: true })
            .first()
            .waitFor();
          if (name === "Marwa Family")
            await observer
              .getByText(/888.29 × 2/)
              .filter({ visible: true })
              .first()
              .waitFor();
        }
        await observer.getByLabel(/Download .*PDF/i).waitFor();
        return url.pathname.split("/").at(-1);
      }
      await page.goto("/quotations/edit/" + fixture.quotationId);
      await page.locator("#notes").fill("B4 note only");
      await button("Next").click();
      await review.click();
      await catalog.selectOption({ label: "Marwa Family" });
      await page.keyboard.press("Escape");
      await focused(review);
      const retained = await verify(
        "B4 note only",
        "Revision verification package",
        "5,000.00",
      );
      await observer.getByText("01/01/2027", { exact: true }).first().waitFor();
      const legacy = await pdf(retained);
      const { execFileSync } = await import("node:child_process");
      assert.match(
        execFileSync("pdftotext", ["-", "-"], { input: legacy }).toString(),
        /Saved travel dates need verification/i,
      );
      console.log("legacy note retained with verification notice");
      await create();
      await choose("Safa Family");
      await allocate();
      await choose("Marwa Family");
      await button("Switch package").click();
      await focused(picker);
      await allocate();
      await button("Next").click();
      const first = await verify("B4 sample", "Marwa Family", "5,376.58");
      const original = await pdf(first);
      assert.match(
        execFileSync("pdftotext", ["-", "-"], { input: original }).toString(),
        /5,376.58/,
      );
      await page.goto("/quotations/edit/" + first);
      await page.locator("#notes").fill("B4 replacement");
      await button("Next").click();
      await page.locator("#saved-price-0").fill("1150.25");
      await review.click();
      await use.click();
      await focused(picker);
      assert.equal(await pax.inputValue(), "3");
      await page.getByText(/Catalog rate RM\s*1,200.00/).waitFor();
      await choose("Marwa Family");
      await button("Increase pax for Quad").press("Enter");
      assert.match(
        await page.locator('output[for="pax-Quad"]').textContent(),
        /4,601.00/,
      );
      const second = await verify("B4 replacement", "Marwa Family", "6,377.58");
      assert.notEqual(first, second);
      assert.match(
        execFileSync("pdftotext", ["-", "-"], {
          input: await pdf(second),
        }).toString(),
        /6,377.58/,
      );
      assert(original.equals(await pdf(first)));
      assert(legacy.equals(await pdf(retained)));
      console.log(
        "confirmed create and replacement persisted, prior PDF bytes unchanged",
      );
    }
    if (output === "before" || output === "after") {
      await mkdir(output, { recursive: true });
      await create();
      await choose("Safa Family");
      await allocate();
      const state = "mixed";
      for (const theme of ["light", "dark"]) {
        if (
          (await page.locator("html.dark").count()) !== Number(theme === "dark")
        )
          await page.getByLabel("Toggle theme").click();
        for (const [width, height] of [
          [1440, 950],
          [768, 1024],
          [390, 844],
        ]) {
          await page.setViewportSize({ width, height });
          await page.evaluate(() => document.activeElement.blur());
          await page.waitForTimeout(650);
          await page.waitForSelector(
            theme === "dark" ? "html.dark" : "html:not(.dark)",
          );
          await page.evaluate(async () => {
            await document.fonts.ready;
            document
              .getElementById("room-Quad")
              .closest("fieldset")
              .scrollIntoView({ block: "center" });
          });
          await page.mouse.move(0, 0);
          assert.equal(await page.locator('input[type="password"]').count(), 0);
          const name = `${state}-${theme}-${width}x${height}`;
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth - innerWidth,
            ),
            0,
            name,
          );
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
}
