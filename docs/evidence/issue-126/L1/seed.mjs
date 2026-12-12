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
const [pkg] = await client.query("packages:listWithRooms", {});
const rows = await client.query("clients:listWithStats", {});
const selection = {
  package_id: pkg._id, flight_id: pkg.flights[0]._id, reviewed_context: pkg.creation_context,
};
if (process.argv[2] === "legacy") {
  assert.equal(rows.length, 1);
  for (let i = 12; i >= 0; i--) {
    const name = ["Aina Sample", "Idris Sample", "Nur Sample", "Sample LongUnbrokenFamilyNameForNarrowScreenVerification"].at(i) ?? "Sample Client " + i;
    const phone_number = i === 3 ? "+60000000000000000000000000001" : "000-000-" + String(i).padStart(4, "0");
    const { id } = await client.mutation("clients:create", { name, phone_number });
    if (i === 2) continue;
    await client.mutation("quotations:create", { payload: {
      ...selection, client_id: id, request_key: crypto.randomUUID(), pic_name: i % 2 ? "Agent B" : "Agent A",
      branch: "Sample branch", selected_rooms: [{ room_type: "Quad", price: 1200, pax: 4 }],
      adds_ons: [], discounts: [], notes: "",
    } });
  }
} else {
  assert.equal(process.argv[2], "options");
  assert.equal(rows.length, 14);
  const [first] = rows;
  assert.equal(first.name, "Aina Sample");
  assert.equal(first.quotation_count, 1);
  for (const pax of [2, 3]) {
    const { destination } = await client.query("inquiries:destination", { client_id: first.id });
    await client.mutation("quotationRevisionSaves:save", { command: {
      operation: "create", request_key: crypto.randomUUID(), inquiry_destination: destination,
      pic_name: "Agent A", branch: "Sample branch", notes: "", client: { mode: "replace", id: first.id },
      selection: { ...selection, mode: "replace", rooms: [{ room_type: "Quad", price: 1200, pax }] },
      extras: { mode: "replace", addons: [], discounts: [] },
    } });
  }
  assert.equal((await client.query("clients:listWithStats", {}))[0].quotation_count, 3);
}
