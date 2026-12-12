import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

const dir = process.env.REVISION_UI_RUN_DIR;
const read = async (name) => JSON.parse(await readFile(join(dir, name)));
const run = await read("run.json");
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(run.url, (await read("fixture.json")).backend);
const { ConvexHttpClient } = createRequire(join(run.sourceDir, "package.json"))("convex/browser");
const client = new ConvexHttpClient(run.url);
client.setAuth((await read(".session.json")).token);
const { form, normalize } = await import(join(run.sourceDir, "scripts/helpers/submission-fixtures.mjs"));
const first = await client.mutation("clients:create", { name: "Aina Sample", phone_number: "" });
const draft = form();
draft.name = "Sample winter itinerary";
draft.rooms = ["Quad", "Triple", "Double"].map((name, sort_order) => ({
  ...draft.rooms[0],
  name,
  sort_order,
}));
const { packageDocId } = await client.mutation("packages:createPackage", { payload: normalize(draft) });
const pkg = (await client.query("packages:listWithRooms", {})).find((row) => row._id === packageDocId);
for (const mixed of [true, false]) {
  await client.mutation("quotations:create", {
    payload: {
      request_key: crypto.randomUUID(),
      reviewed_context: pkg.creation_context,
      client_id: first.id,
      package_id: pkg._id,
      flight_id: pkg.flights[0]._id,
      pic_name: "Agent A",
      branch: "Sample branch",
      notes: mixed ? "Window seats requested." : "Confirm the return transfer.",
      selected_rooms: mixed
        ? [
            { room_type: "Quad", price: 7600, pax: 4 },
            { room_type: "Double", price: 8300, pax: 2 },
          ]
        : [{ room_type: "Triple", price: 7890, pax: 6 }],
      adds_ons: [{ name: "Airport transfer", price: mixed ? 1000 : 600, pax: 1 }],
      discounts: mixed ? [{ name: "Group discount", price: 10, pax: 6 }] : [],
    },
  });
}
const groups = await client.query("quotations:findDuplicates", {});
assert.equal(groups.length, 1);
assert.equal(groups[0].totalAmount, 47940);
assert.equal(groups[0].candidates.length, 2);
