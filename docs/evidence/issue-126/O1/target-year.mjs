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
assert(["seed", "before", "after", "write", "race", "failure"].includes(mode));
const { ConvexHttpClient } = await import("./source/node_modules/convex/dist/esm/browser/index.js");
const { api } = await import("./source/convex/_generated/api.js");
const { form, normalize } = await import("./source/scripts/helpers/submission-fixtures.mjs");
const client = new ConvexHttpClient(run.url);
const login = await client.action(api.auth.signIn, {provider:"password",params:{...account,flow:"signIn"}});
client.setAuth(login.tokens.token);

const source = "2025/2026";
const target = "2026/2027";
const create = async (year,name,season) => client.mutation(api.packages.createPackage, {payload:{
  ...normalize(form(year)), name, season, flights: [],
}});
const list = async () => (await client.query(api.packages.listWithRooms,{})).filter(pkg=>pkg.name==="Iris");
const read = id => client.query(api.packages.getById,{id});
if (mode==="seed") {
  assert.equal((await list()).length,0);
  await create(source,"Iris","BIASA");
  await create(target,"Iris","RAMADAN");
  process.exit(0);
}
const csv = [
  "month,season,pakej,departure,return,departure sector,return sector,code",
  "JAN,BIASA,Iris,15-JAN-27,24-JAN-27,KUL-JED,JED-KUL,SV810",
  "FEB,RAMADAN,Iris,10-FEB-27,21-FEB-27,KUL-MED,JED-KUL,SV812",
];
const before = await list();
const sourceOnly=before.find(pkg=>pkg.year===source);
const targetOnly=before.find(pkg=>pkg.year===target && pkg.season==="RAMADAN");
if (["before","after","write"].includes(mode)) assert.equal(before.length,2);
const original=await read(sourceOnly._id);
const existing=await read(targetOnly._id);
for (const engine of mode==="after"?[chromium,webkit]:[chromium]) {
  const browser=await engine.launch();
  try {
    console.log(mode,engine.name(),browser.version());
    const context=await browser.newContext({baseURL:"http://127.0.0.1:"+port,locale:"en-US",timezoneId:"Asia/Kuala_Lumpur",colorScheme:"light"});
    const page=await context.newPage();
    const button=name=>page.getByRole("button",{name});
    const dialog=page.getByRole("dialog");
    if (mode==="failure") {
      await page.routeWebSocket(run.url.replace("http:", "ws:") + "/**", socket => {
        const server=socket.connectToServer();
        let delay=false;
        server.onMessage(message=>{
          if(delay) setTimeout(()=>socket.send(message),1000);
          else socket.send(message);
        });
        socket.onMessage(message=>{
          const request=JSON.parse(message);
          for(const change of request.modifications ?? []) {
            if(change.udfPath==="packages:checkExistingPackagesForYear" && change.args[0].year===target) {
              change.args=[{ invalid:true }];
              delay=true;
            }
          }
          server.send(JSON.stringify(request));
        });
      });
    }
    await page.goto("/");
    await page.locator('input[type=email]').fill(account.email);
    await page.locator('input[type=password]').fill(account.password);
    await button("Login").click();
    await page.waitForURL("**/packages");
    await page.goto("/packages/create-from-schedule");
    await page.addStyleTag({content:"nextjs-portal{display:none!important}"});
    await page.locator('input[type=file]').setInputFiles({name:"schedule-2025_2026.csv",mimeType:"text/csv",
      buffer:Buffer.from((mode==="race"?[csv[0],csv[1].replace("Iris","Jasmine")]:csv).join("\n"))});
    if(mode==="failure") {
      await page.getByText(/Checking schedule/).waitFor();
      assert.equal(await button("Select packages").count(),0);
      await page.getByText(/Could not check existing packages/).waitFor();
      assert.equal(await button("Select packages").count(),0);
      assert.equal(await button("Save selection").count(),0);
      continue;
    }
    const first=button(/BIASA/);
    await first.waitFor();
    if (mode==="before") {
      assert.match(await first.innerText(),/Existing package/);
      assert.doesNotMatch(await button(/RAMADAN/).innerText(),/Existing package/);
    } else if (mode!=="race") {
      assert.match(await first.innerText(),/Create/);
      assert.match(await button(/RAMADAN/).innerText(),/Update flights only/);
    }
    for (const theme of mode==="before" || mode==="after"?["light","dark"]:["light"]) {
      if (theme==="dark") await page.getByLabel("Toggle theme").click();
      await page.waitForSelector(theme==="dark"?"html.dark":"html:not(.dark)");
      await button("Select packages").click();
      const save=button("Save selection");
      const year=dialog.getByRole("combobox");
      if (mode!=="before" && !await year.inputValue()) assert(await save.isDisabled());
      await year.selectOption(target);
      const box=season=>dialog.getByRole("checkbox",{name:season});
      if (mode!=="before") {
        assert.match(await dialog.innerText(),/File year 2025\/2026. Save to 2026\/2027/);
        assert.match(await box(/BIASA/).ariaSnapshot(),/Create unpublished package/);
        if(mode!=="race") assert.match(await box(/RAMADAN/).ariaSnapshot(),/Update flights only/);
      } else {
        assert.match(await box(/BIASA/).ariaSnapshot(),/Existing package/);
        assert.doesNotMatch(await box(/RAMADAN/).ariaSnapshot(),/Existing package/);
      }
      if (theme==="light") {
        await box(/BIASA/).press("Space");
        if(mode!=="race") await box(/RAMADAN/).press("Space");
      }
      if (mode==="before" || mode==="after") {
        for(const [width,height] of [[1440,950],[768,1024],[390,844],[320,510]]) {
          await page.setViewportSize({width,height});
          await save.focus();
          await page.evaluate(()=>document.fonts.ready);
          await page.waitForTimeout(300);
          assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
          if(engine===chromium && width!==320) await page.screenshot({
            path:mode+"/target-"+theme+"-"+width+"x"+height+".png",animations:"disabled",
            mask:[page.getByText(account.email,{exact:true})],maskColor:"#778899",
          });
        }
        await page.keyboard.press("Escape");
        await dialog.waitFor({state:"hidden"});
        continue;
      }
      if(mode==="race") await create(target,"Jasmine","BIASA");
      const responsePromise=page.waitForResponse("**/api/packages/create-with-flight");
      await save.click();
      const response=await responsePromise;
      const payload=response.request().postDataJSON();
      assert.equal(payload.year,target);
      assert(payload.packages.every(pkg=>pkg.flights[0].year_key===source));
      if (mode==="race") {
        assert.equal(response.status(),409);
        await dialog.getByText(/Nothing was saved/).waitFor();
        assert(await box(/BIASA/).isChecked());
        assert.equal(await save.count(),0);
        const jasmine=(await client.query(api.packages.listWithRooms,{})).find(pkg=>pkg.name==="Jasmine");
        assert.equal((await read(jasmine._id)).flights.length,0);
        continue;
      }
      assert.equal(response.status(),200);
      assert.deepEqual(payload.packages.map(pkg=>pkg.expectedPackageId),[null,targetOnly._id]);
      await dialog.getByText(/Selection saved/).waitFor();
      const after=await list();
      assert.equal(after.length,3);
      assert.deepEqual(await read(sourceOnly._id),original);
      assert.deepEqual((await read(targetOnly._id)).rooms,existing.rooms);
      for (const [season,code] of [["BIASA","SV810"],["RAMADAN","SV812"]]) {
        const pkg=after.find(row=>row.year===target && row.season===season);
        assert.equal(pkg._id===targetOnly._id,season==="RAMADAN");
        const other=await context.newPage();
        await other.goto("/packages/edit/"+pkg._id);
        for(const reload of [false,true]) {
          if(reload) await other.reload();
          const saved=other.getByRole("region",{name:"Saved package"});
          await saved.locator("summary").click();
          const text=await saved.innerText();
          for(const value of [season,target,code,"Linked flights (1)"]) assert(text.includes(value),value);
        }
        await other.close();
      }
    }
  } finally { await browser.close(); }
}
