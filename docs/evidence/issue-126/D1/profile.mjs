import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium, webkit } from "playwright";

const run = JSON.parse(await readFile("run.json"));
const fixture = JSON.parse(await readFile("fixture.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(fixture.backend, run.url);
assert.equal(fixture.sourceCommit, run.sourceCommit);
const port = Number(process.env.REVISION_UI_WEB_PORT);
assert(Number.isInteger(port) && port > 1023 && port <= 65535);
const account = JSON.parse(await readFile("fixture-account.json"));

const mode = process.argv[2];
assert(["before", "after", "check", "writes"].includes(mode));
for (const engine of mode === "check" ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    console.log(mode, engine.name(), browser.version());
    const context = await browser.newContext({
      baseURL: `http://127.0.0.1:${port}`, timezoneId: "Asia/Kuala_Lumpur", locale: "en-US",
      viewport: { width: 390, height: 844 }, colorScheme: "light",
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await page.getByRole("button", { name: "Login" }).click();
    await page.waitForURL("**/packages");
    await page.goto("/clients");
    const clientLink = name => page.getByRole("link", { name: "View client and history for " + name });
    const profile = await clientLink("Aina Sample").getAttribute("href");
    const timeline = page.locator('ol[aria-label="Inquiry history"] button').first();
    const history = page.getByRole("button", { name: /Historical and Archived/ });
    const options = page.getByRole("list", { name: "Quotations", exact: true });
    const settle = async () => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(350);
    };
    const sizes = [[1440,950],[768,1024],[390,844],[320,844]];
    const measure = async () => {
      const overflow = await page.locator('main *').evaluateAll(nodes => nodes.filter(el =>
        el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1 && !el.matches("input")
      ).map(el => [el.tagName, el.className, el.clientWidth, el.scrollWidth]));
      if (mode === "before") console.log(overflow);
      else {
        assert.deepEqual(overflow, []);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      }
    };
    if (mode === "before" || mode === "after") {
      for (const theme of ["light","dark"]) {
        if (theme === "dark") await page.getByLabel("Toggle theme").click();
        for (const [width,height] of sizes.slice(0,3)) {
          await page.setViewportSize({width,height});
          const capture = async state => {
            await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
            await settle();
            await measure();
            console.log(theme,width,state);
            await page.screenshot({
              path: `${mode}/${state}-${theme}-${width}x${height}.png`, animations: "disabled",
              mask: [page.locator('[data-slot="sidebar-footer"]'), page.getByText(account.email, {exact:true})],
              style: "nextjs-portal { display:none!important }",
            });
          };
          await page.goto("/clients/create");
          await page.locator("#name").focus();
          await capture("create");
          await page.goto(profile);
          await timeline.waitFor();
          await settle();
          await timeline.focus();
          await page.evaluate(() => window.scrollTo(0,0));
          await capture("profile");
          if (width < 880) await timeline.press("Enter");
          await options.waitFor();
          await timeline.evaluate(el => el.scrollIntoView({block:"start"}));
          await capture("options");
          await history.press("Space");
          await page.getByText(/Family archived/).waitFor();
          await history.evaluate(el => el.scrollIntoView({block:"end"}));
          await page.evaluate(() => window.scrollTo(0,document.body.scrollHeight));
          await capture("history");
        }
      }
    }
    if (mode === "check") {
      const long = await page.getByRole("link", {name:/View client and history for Sample Long/}).getAttribute("href");
      await page.goto(long);
      await page.setViewportSize({width:320,height:844});
      await page.getByText(/LongUnbroken/).last().waitFor();
      await measure();
      await page.goto(profile);
      await timeline.press("Enter");
      await history.press("Space");
      await page.getByText("Family archived").waitFor();
      const menu = options.getByRole("button").first();
      const tab = engine === webkit ? "Alt+Tab" : "Tab";
      for (const [width,height] of sizes) {
        await page.setViewportSize({width,height});
        await settle();
        await measure();
        assert.equal(await options.getByRole("listitem").count(), 2);
        assert.equal(await timeline.getAttribute(width === 1440 ? "aria-pressed" : "aria-expanded"), "true");
        if (width > 390) continue;
        const expected = await menu.getAttribute("aria-label");
        if (engine === chromium) {
          const session = await context.newCDPSession(page);
          const {nodes} = await session.send("Accessibility.getFullAXTree");
          for (const [role,name] of [["list","Inquiry history"],["list","Quotations"],["button",expected]]) {
            assert(nodes.some(n => !n.ignored && n.role.value === role && n.name.value === name));
          }
          await session.detach();
        } else {
          const session = page._connection.toImpl(page).delegate._session;
          const {root} = await session.send("DOM.getDocument");
          const {nodeIds} = await session.send("DOM.querySelectorAll", {
            nodeId: root.nodeId, selector: 'ol[aria-label="Inquiry history"],ul[aria-label="Quotations"],button[aria-label^="Actions for"]',
          });
          const ax = await Promise.all(nodeIds.map(async nodeId =>
            (await session.send("DOM.getAccessibilityPropertiesForNode",{nodeId})).properties));
          assert.deepEqual(ax.map(n => n.role), ["list","list","button","button"]);
          assert.deepEqual(ax.slice(0,3).map(n => n.label), ["Inquiry history","Quotations",expected]);
        }
        console.log(width, "Accessible lists and option menu");
        const controls = await page.locator("main > div.grid :is(a,button):visible").all();
        await controls[0].evaluate(el => el.scrollIntoView({block:"center"}));
        await controls[0].focus();
        for (const reverse of [false,true]) {
          for (const target of (reverse ? controls.toReversed() : controls).slice(1)) {
            await page.keyboard.press(reverse ? "Shift+" + tab : tab);
            const result = await target.evaluate(el => {
              const rect = el.getBoundingClientRect();
              return [el.matches(":focus-visible"),el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),
                el.innerText || el.getAttribute("aria-label"), rect.y, document.querySelector("header").getBoundingClientRect().bottom];
            });
            assert(result[0] && result[1], JSON.stringify(result));
          }
        }
        await menu.press("Enter");
        await page.getByRole("menuitem",{name:"Edit quotation"}).waitFor();
        await page.keyboard.press("Escape");
        await settle();
        assert(await menu.evaluate(el => el.matches(":focus-visible")));
      }
      await timeline.press("Space");
      await options.waitFor({state:"hidden"});
      assert(await timeline.evaluate(el => el.matches(":focus-visible")));
      await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
        const server = socket.connectToServer();
        server.onMessage(message => setTimeout(() => socket.send(message), 500));
        socket.onMessage(message => {
          const request = JSON.parse(message);
          for (const change of request.modifications ?? []) {
            if (change.udfPath === "inquiries:forClient") {
              change.args = [{client_id:"invalid"}];
            }
          }
          server.send(JSON.stringify(request));
        });
      });
      await page.reload();
      await page.getByText("Loading Inquiries…").waitFor();
      await page.getByText("Unable to load Inquiries.").waitFor();
      await page.getByText(/RM\s*4,800.00/).waitFor();
      await history.press("Enter");
      await page.getByText("Historical revision",{exact:true}).waitFor();
      await page.getByText("Family archived").waitFor();
      assert.equal(await page.getByRole("link",{name:/View saved revision/}).count(),2);
      console.log("Standalone and both saved revisions survived failed inquiry read");
    }
    if (mode === "writes") {
      const {createRequire} = await import("node:module");
      const {ConvexHttpClient} = createRequire(run.sourceDir + "/package.json")("convex/browser");
      const db = new ConvexHttpClient(run.url);
      db.setAuth(JSON.parse(await readFile(".session.json")).token);
      const readInquiry = async () => (await db.query("inquiries:forClient", {client_id:profile.split("/").pop()})).inquiries[0];
      const initial = await readInquiry();
      assert(initial.options.every(o => o.status === "active"));
      const other = await context.newPage();
      await page.setViewportSize({width:320,height:844});
      const button = name => page.getByRole("button",{name,exact:true});
      const dialog = page.getByRole("dialog");
      const confirm = async name => {
        await dialog.getByRole("button",{name,exact:true}).press("Enter");
        await dialog.waitFor({state:"hidden"});
        await settle();
      };
      await page.goto("/clients/create");
      const name = page.locator("#name");
      const phone = page.locator("#phone_number");
      await button("Create Client").click();
      assert(await name.evaluate(el => el.validity.valueMissing));
      await name.fill("   ");
      await phone.fill("000-000-0000");
      await phone.press("Enter");
      await page.getByText("Client name is required").waitFor();
      const created = "D1 Sample";
      await name.fill(created);
      await phone.press("Enter");
      await page.getByText(/already belongs/).waitFor();
      await measure();
      await phone.fill("000-234-5678");
      await phone.press("Enter");
      await page.waitForURL("**/clients");
      await page.reload();
      const href = await clientLink(created).getAttribute("href");
      await other.goto(href);
      await other.getByText("000-234-5678").waitFor();
      await other.getByText("No current quotations for this client.").waitFor();
      await other.getByRole("button",{name:/Historical and Archived/}).click();
      await other.getByText("No historical revisions.").waitFor();
      console.log("Validation, duplicate warning, creation, reload and empty profile passed");
      const list = other.getByRole("region",{name:"Client quotations"});
      async function reread(statuses) {
        await page.reload();
        await timeline.press("Enter");
        await options.waitFor();
        await measure();
        await other.goto("/clients");
        await other.getByRole("button",{name:/Expand quotations for Aina Sample/}).click();
        await list.getByText(/RM\s*3,600.00/).waitFor();
        const record = await readInquiry();
        assert.deepEqual(record.options.map(o => o.status), statuses);
        for (const [index,status] of statuses.entries()) {
          const label = status[0].toUpperCase()+status.slice(1);
          await options.getByRole("listitem").nth(index).getByText(label,{exact:true}).waitFor();
          await list.getByText(label,{exact:true}).first().waitFor();
          await list.getByText(record.options[index].reference,{exact:true}).waitFor();
        }
        console.log("Persisted",statuses);
        return record;
      }
      await page.goto(profile);
      await timeline.press("Enter");
      const menu = options.getByRole("button").first();
      const choose = async action => {
        await menu.press("Enter");
        await page.getByRole("menuitem",{name:action}).press("Enter");
        await dialog.waitFor();
        await settle();
        assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth));
      };
      await choose("Review to accept");
      await page.keyboard.press("Escape");
      await settle();
      console.log("Dismissal focus",await menu.evaluate(el => el.matches(":focus")));
      await button("Record follow-up").press("Enter");
      await confirm("Record follow-up");
      const followed = await reread(["active","active"]);
      assert(followed.deadline > initial.deadline);
      await choose("Review to accept");
      assert(await dialog.getByRole("button",{name:"Accept quotation"}).isDisabled());
      await dialog.getByRole("checkbox").press("Space");
      await confirm("Accept quotation");
      const accepted = await reread(["accepted","closed"]);
      assert.equal(accepted.outcome.revision_id,initial.options[0].revision_id);
      async function readOnly() {
        await menu.press("Enter");
        await page.getByRole("menuitem",{name:"View quotation"}).waitFor();
        assert.equal(await page.getByRole("menuitem").count(),1);
        await page.keyboard.press("Escape");
      }
      await readOnly();
      await button("Undo acceptance").press("Enter");
      await confirm("Undo acceptance");
      await reread(["active","active"]);
      await choose("Close option");
      await confirm("Close option");
      await reread(["closed","active"]);
      await readOnly();
      await button("Close inquiry").press("Enter");
      await confirm("Close Inquiry");
      await reread(["closed","closed"]);
      await readOnly();
      assert.equal(await button("Record follow-up").count(),0);
    }
  } finally {
    await browser.close();
  }
}
