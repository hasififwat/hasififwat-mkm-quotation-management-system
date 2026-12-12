import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createRequire } from "node:module";

const dir = process.env.REVISION_UI_RUN_DIR;
const read = async name => JSON.parse(await readFile(join(dir, name)));
const run = await read("run.json");
assert.equal(run.owner, "quotation-revisions-59");
assert.match(run.url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(run.url, (await read("fixture.json")).backend);
const { ConvexHttpClient } = createRequire(join(run.sourceDir, "package.json"))("convex/browser");
const client = new ConvexHttpClient(run.url);
client.setAuth((await read(".session.json")).token);
const { form, normalize } = await import(join(run.sourceDir, "scripts/helpers/submission-fixtures.mjs"));
const clients = await client.query("clients:listWithStats", {});
const first = clients.find(row => row.name === "Aina Sample");
assert.equal(first.quotation_count, 3);
const draft = form();
draft.name = "Sample winter itinerary";
draft.rooms = ["Quad", "Triple", "Double"].map((name, sort_order) => ({
  ...draft.rooms[0], name, sort_order,
}));
const { packageDocId } = await client.mutation("packages:createPackage", { payload: normalize(draft) });
const pkg = (await client.query("packages:listWithRooms", {})).find(row => row._id === packageDocId);
for (const mixed of [true, false]) {
  const { destination } = await client.query("inquiries:destination", { client_id: first.id });
  await client.mutation("quotationRevisionSaves:save", { command: {
    operation: "create", request_key: crypto.randomUUID(), inquiry_destination: destination,
    pic_name: "Agent A", branch: "Sample branch", client: { mode: "replace", id: first.id },
    notes: mixed ? "Window seats requested.\n" + "LongNote".repeat(16) : "Confirm the return transfer.",
    selection: {
      mode: "replace", package_id: pkg._id, flight_id: pkg.flights[0]._id, reviewed_context: pkg.creation_context,
      rooms: mixed ? [{ room_type: "Quad", price: 7600, pax: 4 }, { room_type: "Double", price: 8300, pax: 2 }]
        : [{ room_type: "Triple", price: 7890, pax: 6 }],
    },
    extras: {
      mode: "replace", addons: [{ name: "Airport transfer", price: mixed ? 1000 : 600, pax: 1 }],
      discounts: mixed ? [{ name: "Group discount", price: 10, pax: 6 }] : [],
    },
  } });
}
const { page } = await client.query("quotations:listPaginated", {
  paginationOpts: { cursor: null, numItems: 10 }, sortBy: "updated_at", sortDir: "desc", visibility: "current",
});
assert.deepEqual(page.slice(0, 2).map(row => row.total_amount), [47940, 47940]);
console.log(page.map(row => [row.quotation_number, row.is_stale, row.status]));
