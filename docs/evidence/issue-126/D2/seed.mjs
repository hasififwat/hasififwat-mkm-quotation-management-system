import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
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
const [first, second] = await client.query("clients:listWithStats", {});
assert.equal(first.name, "Aina Sample");
assert.equal(second.name, "Idris Sample");
const mixed = first.quotations.find((q) => q.total_amount === 47940 && q.quotation_number.endsWith("0016"));
assert(mixed);
const inquiry = (await client.query("inquiries:forClient", { client_id: first.id })).inquiries[0];
const details = (id) => client.query("quotations:getQuotationFullDetails", { target_quotation_id: id });
const original = await details(mixed.id);
assert.equal(original.items.selected_rooms.length, 2);
await client.mutation("quotationRevisionSaves:save", {
  command: {
    operation: "append",
    request_key: crypto.randomUUID(),
    family_id: mixed.family_id,
    source_revision_id: mixed.id,
    expected_current_id: mixed.id,
    expected_inquiry_cycle: inquiry.cycle,
    client: { mode: "retain" },
    pic_name: "Agent A",
    branch: "Sample branch",
    notes: "Window seats requested.",
    selection: { mode: "retain" },
    extras: { mode: "retain" },
  },
});
const current = (await details(mixed.id)).revision_context.current_revision_id;
assert.notEqual(current, mixed.id);
const archived = second.quotations[0];
await client.mutation("quotationFamilies:archive", { family_id: archived.family_id });
assert.equal((await details(archived.id)).revision_context.can_append, false);
await writeFile(
  join(dir, "ids.json"),
  JSON.stringify({
    current,
    historical: mixed.id,
    archived: archived.id,
    standalone: first.quotations.find((q) => !q.inquiry_id).id,
    other: first.quotations[0].id,
  }),
);
