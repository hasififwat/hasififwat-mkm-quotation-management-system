import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = async (name) => JSON.parse(await readFile(name));
const before = await read("original.json");
const after = await read("reloaded.json");
const migrated = await read("migrated.json");
const newer = before.quotations.find((row) => row.sequence_num === 3);
const older = before.quotations.find((row) => row.sequence_num === 2);
assert(Date.parse(older.created_at) < Date.parse(newer.created_at));
newer.archived = true;
newer.updated_at = after.quotations.find((row) => row._id === newer._id).updated_at;
assert.deepEqual(after, before);
for (const row of [newer, older]) {
  const family = migrated.families.find((f) => f.current_revision_id === row._id);
  assert.equal(family.archived, row === newer);
}
console.log(
  "Only the newer archive flag and update timestamp changed. Family visibility survived migration.",
);
