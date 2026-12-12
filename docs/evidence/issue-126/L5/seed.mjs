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
const list = async () => (await client.query("quotations:listPaginated", {
  paginationOpts: { cursor: null, numItems: 10 }, visibility: "current",
})).page;
const [legacy] = await list();
assert.equal(legacy.id, (await read("fixture.json")).quotationId);
const active = "Safa Winter";
for (const name of [active, "Amanah LongUnbrokenPackageNameForTheSchoolHolidayDepartureWithExtendedStay"]) {
  await client.mutation("packages:createPackage", { payload: {
    ...normalize(form()), name, status: name === active ? "published" : "unpublished",
  } });
}
const pkg = (await client.query("packages:listWithRooms", {})).find(row => row.name === active);
const destination = async () => (await client.query("inquiries:destination", { client_id: legacy.client_id })).destination;
const save = command => client.mutation("quotationRevisionSaves:save", { command: {
  request_key: crypto.randomUUID(), pic_name: "Sample agent", branch: "Sample", notes: "", ...command,
} });
await save({
  operation: "create", inquiry_destination: await destination(),
  client: { mode: "replace", id: legacy.client_id },
  selection: { mode: "replace", package_id: pkg._id, flight_id: pkg.flights[0]._id,
    reviewed_context: pkg.creation_context, rooms: [{ room_type: "Quad", price: 1200, pax: 1 }] },
  extras: { mode: "replace", addons: [], discounts: [] },
});
const first = (await list()).find(row => row.package_id === pkg._id);
await save({
  operation: "append", family_id: first.family_id, expected_inquiry_cycle: (await destination()).cycle,
  expected_current_id: first.id, source_revision_id: first.id, notes: "Revised",
  client: { mode: "retain" }, selection: { mode: "retain" }, extras: { mode: "retain" },
});
await client.mutation("quotationFamilies:archive", { family_id: legacy.family_id });
const stats = await client.query("packages:listWithQuotationCounts", {});
assert.deepEqual(stats.map(p => [p.total, p.historical_total]).sort(), [[0,0],[0,1],[1,1]]);
console.log(stats.map(p => [p.name, p.total, p.historical_total]));
