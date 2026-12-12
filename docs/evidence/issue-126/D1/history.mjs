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
const rows = await client.query("clients:listWithStats", {});
const [first,second] = rows;
const options = await client.query("inquiries:forClient",{client_id:first.id});
assert.equal(first.name, "Aina Sample");
assert.equal(second.name, "Idris Sample");
assert.equal(first.historical_quotations.length, 0);
const append = (quote, change) => client.mutation("quotationRevisionSaves:save", { command: {
  operation: "append", request_key: crypto.randomUUID(), family_id: quote.family_id,
  source_revision_id: quote.id, expected_current_id: quote.id,
  pic_name: "Agent A", branch: "Sample branch", notes: "",
  selection: { mode: "retain" }, extras: { mode: "retain" }, ...change,
} });
await append(second.quotations[0], { client: { mode: "replace", id: first.id } });
await client.mutation("quotationFamilies:archive", { family_id: second.quotations[0].family_id });
await append(first.quotations.find(q => q.inquiry_id), {
  client: { mode: "retain" }, expected_inquiry_cycle: options.inquiries[0].cycle,
});
const profile = await client.query("clients:getWithQuotations", { client_id: first.id });
assert.equal(profile.quotations.length, 3);
assert.deepEqual(profile.historical_quotations.map(q => q.archived).sort(), [false, true]);
