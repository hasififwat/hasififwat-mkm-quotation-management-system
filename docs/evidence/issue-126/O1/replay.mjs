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
assert(["inspect","errors", "before", "after", "check", "writes"].includes(mode));

for (const engine of ["inspect","check"].includes(mode) ? [chromium, webkit] : [chromium]) {
  const browser = await engine.launch();
  try {
    console.log(mode, engine.name(), browser.version());
    const context = await browser.newContext({
      baseURL: `http://127.0.0.1:${port}`, timezoneId: "Asia/Kuala_Lumpur", locale: "en-US",
      viewport: { width: 1440, height: 950 }, colorScheme: "light",
    });
    const page = await context.newPage();
    const button = name => page.getByRole("button", { name });
    const link = name => page.getByRole("link", { name });
    await page.goto("/");
    await page.locator('input[type="email"]').fill(account.email);
    await page.locator('input[type="password"]').fill(account.password);
    await button("Login").click();
    await page.waitForURL("**/packages");
    const family = link("Safa Family");
    const path = await family.getAttribute("href");
    await family.click();
    const name = page.locator("#name");
    await name.waitFor();
    assert.equal(await name.inputValue(), "Safa Family");
    await page.addStyleTag({ content: "nextjs-portal { display: none !important }" });
    await page.evaluate(() => document.fonts.ready);
    page.setDefaultTimeout(10000);
    const region = page.getByRole("region", { name: "Saved package" });
    const summary = region.locator("summary");

    const schedule = "/packages/create-from-schedule";
    const header = "month,season,pakej,departure,return,departure sector,return sector,code";
    const rows = [
      "JAN,BIASA,Orchid,15-JAN-27,24-JAN-27,KUL-JED,JED-KUL,SV810",
      "FEB,RAMADAN,Orchid,10-FEB-27,21-FEB-27,KUL-MED,JED-KUL,SV812",
    ];
    const upload = async (lines = rows) => {
      await page.goto(schedule);
      await page.locator('input[type=file]').setInputFiles({
        name: "sample-2026_2027.csv", mimeType: "text/csv", buffer: Buffer.from([header,...lines].join("\n")),
      });
    };
    const fit = async () => {
      await page.waitForTimeout(400);
      assert.equal(await page.locator("h1").count(),1);
      assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll("html,form,[role=dialog],fieldset,[data-slot=card]")].filter(el=>el.clientWidth && el.scrollWidth>el.clientWidth+1).map(el=>[el.tagName,el.scrollWidth,el.clientWidth])),[]);
    };
    const choose = async step => {
      if (page.viewportSize().width < 768 && !await button(new RegExp("^"+step+"$")).isVisible()) await button(/Step \d of 6/).click();
      await button(new RegExp("^"+step+"$")).click();
    };
    const visibleFocus = async locator => {
      await page.waitForTimeout(250);
      assert(await locator.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return document.activeElement===el && r.top>55 && r.bottom<=innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      }),await locator.evaluate(el=>[el.tagName,el.getBoundingClientRect().top,document.activeElement.tagName].join(" ")));
    };
    const audit = async () => {
      await fit();
      if (!await page.evaluate(()=>!!window.axe)) await page.addScriptTag({path:"node_modules/axe-core/axe.min.js"});
      const issues = await page.evaluate(async()=> (await window.axe.run({runOnly:{type:"tag",values:["wcag2a","wcag2aa","wcag21aa"]}})).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]));
      console.log("axe",JSON.stringify(issues));
      for (const [rule,targets] of issues) {
        assert.equal(engine.name(),"webkit");
        assert.equal(rule,"aria-command-name");
        assert(targets.every(target=>target.join("").includes("data-base-ui-focus-guard")));
      }
    };
    const rates = async () => {
      const trigger = button("Set seasonal rates");
      await trigger.press("Enter");
      const season = page.getByRole("combobox",{name:"Season"});
      assert.equal(await season.inputValue(),"");
      await season.selectOption("RAMADAN");
      await button(/Double · Disabled/i).click();
      const price=page.getByLabel("Double price (RM)");
      for (const bad of ["","-1","2.123"]) {
        await price.fill(bad);
        assert(await button("Apply to draft").isDisabled());
      }
      await price.fill("7250.35");
      await season.selectOption("BIASA");
      await button(/Double · Disabled/i).waitFor();
      await season.selectOption("RAMADAN");
      assert.equal(await price.inputValue(),"7250.35");
      await audit();
      await button("Apply to draft").click();
      await page.getByRole("dialog").waitFor({state:"hidden"});
      await button(/RAMADAN.*Draft room rates/).waitFor();
    };
    const select = async () => {
      await button("Select packages").click();
      const year=page.getByRole("combobox",{name:"Umrah year"});
      await year.selectOption("2026/2027");
      await button("Save selection").click();
      await page.getByText(/Select at least one/).waitFor();
      const box=page.getByRole("checkbox",{name:/RAMADAN/});
      await box.press("Space");
      assert(await box.isChecked());
      await audit();
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({state:"hidden"});
      assert(await button("Select packages").evaluate(el=>el===document.activeElement));
      await button("Select packages").click();
      assert(await box.isChecked());
      assert.equal(await year.inputValue(),"2026/2027");
    };
    if (mode==="check") {
      const tab=engine===webkit?"Alt+Tab":"Tab";
      for (const width of [390,320]) {
        await page.setViewportSize({width,height:width===390?844:510});
        await page.goto(path);
        await summary.waitFor();
        assert(!await region.locator("dl").isVisible());
        await summary.focus();
        await page.keyboard.press(tab);
        await page.keyboard.press(tab);
        await visibleFocus(name);
        await audit();
      }
      await summary.press("Enter");
      await region.getByText("Linked flights (2)").waitFor();
      const tree=await region.ariaSnapshot();
      for(const text of ["Synced","Manual","SV 42","Flight audit","School holidays"]) assert(tree.includes(text),text);
      await page.keyboard.press(tab);
      await visibleFocus(region.getByRole("link",{name:/View quotations/}));
      await page.keyboard.press(tab);
      await visibleFocus(region.getByRole("link",{name:/Flight audit/}));
      const [other]=await Promise.all([context.waitForEvent("page"),page.keyboard.press("Enter")]);
      await other.getByText("Showing 2 of 2 flights").waitFor();
      await other.close();
      await summary.press("Space");
      await name.fill("X");
      await button(/^Next$/).click();
      await visibleFocus(name);
      await name.fill("Draft family");
      for (const step of ["Hotels & Meals","Inclusions & Exclusions","Pricing","Flights","Preview"]) {
        await choose(step);
        console.log(step);
        await audit();
      }
      await choose("Basic Details");
      assert.equal(await name.inputValue(),"Draft family");
      await page.goto("/packages/create");
      await name.fill("Draft package");
      await page.locator("#duration").fill("12 days");
      await button(/^Next$/).click();
      await page.getByText("Choose a supported Umrah year").waitFor();
      await visibleFocus(page.locator("#year"));
      await page.locator("#year").press("Enter");
      await page.getByRole("option",{name:"2025/2026"}).click();
      await choose("Pricing");
      const price = page.getByLabel("Double price");
      await price.fill("-3");
      await choose("Preview");
      await button("Save Package").click();
      await page.getByText(/Correct these fields/).waitFor();
      await visibleFocus(price);
      await price.fill("0");
      await choose("Basic Details");
      assert.equal(await name.inputValue(),"Draft package");
      assert.match(await page.locator("#year").innerText(),/2025/);
      await upload([]);
      await page.getByText(/No packages found/).waitFor();
      await upload();
      await button(/Orchid.*BIASA/).press("Enter");
      await page.getByText(/SV810/).waitFor();
      await audit();
      await rates();
      await select();
      await page.route("**/api/packages/create-with-flight",r=>r.abort());
      await button("Save selection").click();
      await page.getByText(/We could not confirm/).waitFor();
      assert(await page.getByRole("checkbox",{name:/RAMADAN/}).isChecked());
      await fit();
    }
    if (mode==="inspect") {
      await page.getByLabel("Toggle theme").click();
      await page.waitForSelector("html.dark");
      await page.setViewportSize({width:390,height:844});
      await audit();
      const inspect = async (selector, role) => {
        if (engine===chromium) {
          const cdp=await context.newCDPSession(page);
          const {root}=await cdp.send("DOM.getDocument");
          const {nodeId}=await cdp.send("DOM.querySelector",{nodeId:root.nodeId,selector});
          const {nodes}=await cdp.send("Accessibility.getPartialAXTree",{nodeId});
          assert.equal(nodes[0].role.value,role);
          assert(!nodes[0].ignored && nodes[0].name.value);
          await cdp.detach();
        } else {
          const session=page._connection.toImpl(page).delegate._session;
          const {root}=await session.send("DOM.getDocument");
          const {nodeId}=await session.send("DOM.querySelector",{nodeId:root.nodeId,selector});
          const {properties}=await session.send("DOM.getAccessibilityPropertiesForNode",{nodeId});
          assert(!properties.ignored);
          console.log(selector,properties.role);
          assert.equal(properties.role,role);
        }
      };
      await inspect("#name","textbox");
      await summary.click();
      await inspect("details a","link");
      await page.goto("/packages/create");
      await name.waitFor();
      await audit();
      await upload();
      await button(/Orchid.*BIASA/).click();
      await inspect("[data-slot=accordion-trigger]","button");
      await audit();
      await rates();
      await select();
    }
    if (mode==="errors") {
      await page.setViewportSize({width:320,height:510});
      await name.fill("Retained name");
      await choose("Preview");
      for (const failure of ["rejected","unknown"]) {
        await page.route("**/api/packages/update",route=>failure==="rejected"
          ?route.fulfill({status:400,json:{success:false}}):route.abort(),{times:1});
        await button("Save Package").click();
        const error=page.getByRole("alert").filter({hasText:failure==="rejected"?/not saved/:/connection failed/});
        await error.waitFor();
        await fit();
        assert(await error.evaluate(el=>el===document.activeElement && el.getBoundingClientRect().top>=56));
        assert.equal(await name.inputValue(),"Retained name");
        assert.equal(await button("Save Package").isDisabled(),failure==="unknown");
      }
      await upload([rows[1].replace("21-FEB","01-FEB")]);
      await select();
      await button("Save selection").click();
      await page.getByText(/Return date must be/).waitFor();
    }
    if (mode==="writes") {
      const verify = async (url, labels) => {
        const second=await context.newPage();
        await second.goto(url);
        for (const view of [second,page]) {
          if (view===page) {
            if (new URL(page.url()).pathname!==url) await page.goto(url);
            await page.reload();
          }
          const saved=view.getByRole("region",{name:"Saved package"});
          await saved.locator("summary").click();
          const text=await saved.innerText();
          for(const label of labels) assert(text.includes(label),label);
        }
        await second.close();
      };
      const older=await context.newPage();
      await older.goto(path);
      await older.locator("#name").fill("Older draft");
      await summary.click();
      await name.fill("Safa Revised");
      await choose("Pricing");
      await page.getByLabel("Double price").fill("7450.25");
      assert.match(await region.innerText(),/7,120\.55/);
      await choose("Preview");
      await button("Save Package").click();
      await page.getByText("Package saved successfully.").waitFor();
      assert.equal(await region.count(),0);
      await older.getByRole("button",{name:"Preview"}).click();
      const stale=older.waitForResponse("**/api/packages/update");
      await older.getByRole("button",{name:"Save Package"}).click();
      assert.equal((await stale).status(),409);
      await older.getByText(/This package changed after/).waitFor();
      assert.equal(await older.locator("#name").inputValue(),"Older draft");
      assert(await older.getByRole("button",{name:"Save Package"}).isDisabled());
      await older.close();
      await verify(path,["Safa Revised","7,450.25","0.00","Disabled","School holidays","Synced","Manual","SV 42"]);
      console.log("edited, stale rejected");
      for(const year of ["2025/2026","2026/2027"]) {
        await page.goto("/packages/create");
        const title="Dawn "+year;
        await name.fill(title);
        await page.locator("#duration").fill("12 days");
        await page.locator("#year").click();
        await page.getByRole("option",{name:year}).click();
        await choose("Pricing");
        await button(/^Double Disabled$/i).click();
        await page.getByLabel("Double price").fill("1500.75");
        await choose("Preview");
        await button("Previous").click();
        await choose("Preview");
        const requests=[];
        await page.route("**/api/packages/create",async route=>{
          requests.push(route.request().method());
          await new Promise(resolve=>setTimeout(resolve,400));
          await route.continue();
        });
        await button("Save Package").dblclick();
        await page.getByText("Package saved successfully.").waitFor();
        assert.equal(requests.length,1);
        const url=await link("View saved package").getAttribute("href");
        await verify(url,[title,year,"1,500.75","No linked flights","Season "+year]);
        console.log("created",year);
      }
      await upload();
      await rates();
      await select();
      const requests=[];
      await page.route("**/api/packages/create-with-flight",async route=>{
        requests.push(route.request().postDataJSON());
        await new Promise(resolve=>setTimeout(resolve,400));
        await route.continue();
      });
      await button("Save selection").dblclick();
      await page.getByRole("dialog").getByText(/Selection saved/).waitFor();
      assert.equal(requests.length,1);
      assert.deepEqual(requests[0].packages.map(pkg=>pkg.season),["RAMADAN"]);
      await page.goto("/packages");
      const url=await link("Orchid").getAttribute("href");
      await verify(url,["Orchid","RAMADAN","7,250.35","2027-02-10","2027-02-21","SV812","Linked flights (1)"]);
      await upload();
      await button(/Orchid.*RAMADAN.*Existing package/).waitFor();
      console.log("schedule saved");
    }
    if (["before","after"].includes(mode)) {
      for (const theme of ["light","dark"]) {
        if (theme === "dark") await page.getByLabel("Toggle theme").click();
        for (const [width,height] of [[1440,950],[768,1024],[390,844]]) {
          await page.setViewportSize({width,height});
          const capture = async state => {
            await page.waitForSelector(theme === "dark" ? "html.dark" : "html:not(.dark)");
            await page.addStyleTag({content:"nextjs-portal {display:none!important}"});
            await page.evaluate(async () => {await document.fonts.ready; window.scrollTo(0,0)});
            await page.waitForTimeout(350);
            if (mode==="after") {
              assert.equal(await page.locator("h1").count(),1);
              assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
              if (state==="edit" || state==="create") await visibleFocus(name);
            }
            console.log(state,theme,width,await page.locator("h1").count(),await page.evaluate(()=>[document.documentElement.scrollWidth,document.activeElement.getBoundingClientRect().top]));
            await page.screenshot({path: mode+"/"+state+"-"+theme+"-"+width+"x"+height+".png",animations:"disabled",mask:[page.getByText(account.email,{exact:true})],maskColor:"#778899"});
          };
          await page.goto(path);
          await summary.waitFor();
          for (const open of [false,true]) {
            if (await summary.evaluate(el=>el.open ?? el.parentElement.open) !== open) await summary.click();
            if (open) await summary.focus(); else await name.focus();
            await capture(open?"saved":"edit");
          }
          await page.goto("/packages/create");
          await name.focus();
          await capture("create");
          await upload();
          const orchid = button(/Orchid/).first();
          await orchid.click();
          await orchid.focus();
          await capture("schedule");
        }
      }
    }
  } finally { await browser.close(); }
}
