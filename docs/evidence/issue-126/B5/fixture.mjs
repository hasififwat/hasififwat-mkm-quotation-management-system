import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { ConvexHttpClient } from "convex/browser";
import {
  form,
  normalize,
} from "../../../../scripts/helpers/submission-fixtures.mjs";

const dir = process.env.REVISION_UI_RUN_DIR;
const run = JSON.parse(await readFile(dir + "/run.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.equal(run.url, "http://127.0.0.1:15074");
assert.equal(run.sourceDir, dir + "/source");
const client = new ConvexHttpClient(run.url);
if (process.argv[2] === "prepare") {
  await writeFile(
    run.sourceDir + "/convex/b5Fixture.ts",
    `
import { internalMutation } from "./_generated/server";
export const legacy = internalMutation({args:{},handler:async ctx=>{
  const quote = await ctx.db.query("quotations").unique();
  if (!quote?.flight_snapshot || quote.family_id) throw Error("Expected one legacy quote");
  await ctx.db.patch(quote._id, {flight_snapshot:{...quote.flight_snapshot, departure_date:"01/01/2027"}});
  await ctx.db.patch(quote.package_id, {archived:true});
}});
`,
  );
} else {
  assert.equal(process.argv[2], "seed");
  const env = await readFile(run.sourceDir + "/.env.local", "utf8");
  client.setAdminAuth(env.match(/^CONVEX_SELF_HOSTED_ADMIN_KEY=(.+)$/m)[1]);
  await client.mutation("b5Fixture:legacy", {});
  client.setAuth(JSON.parse(await readFile(dir + "/.session.json")).token);
  for (const name of ["Safa Family", "Marwa Family", "No departures"]) {
    const data = form();
    data.rooms.push({
      ...data.rooms[0],
      name: "Double",
      price: 888.29,
      sort_order: 1,
    });
    if (name === "No departures")
      data.rooms.forEach((room) => (room.enabled = false));
    if (name === "No departures") data.flights = [];
    if (name === "Marwa Family") data.flights[0].departure = "2027-01-02";
    await client.mutation("packages:createPackage", {
      payload: normalize({ ...data, name }),
    });
  }
}
