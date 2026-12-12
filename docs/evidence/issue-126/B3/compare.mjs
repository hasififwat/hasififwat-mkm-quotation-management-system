import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = async (name) => JSON.parse(await readFile(name + ".json"));
const start = await read("start");
assert.deepEqual(await read("nav"), start);
const end = await read("end");
assert.equal(end.receipts.length, 3);
assert.equal(end.artifacts.length, 3);
assert(end.artifacts.every((row) => row.state.kind === "ready"));
const [source, note, created, replaced] = end.quotations;
assert.deepEqual(source, start.quotations[0]);
assert.deepEqual(
  end.items.filter((item) => item.quotation_id === source._id),
  start.items,
);
for (const key of [
  "flight_snapshot",
  "package_snapshot",
  "hotels_snapshot",
  "total_amount",
  "client_id",
  "branch",
  "pic_name",
  "family_id",
]) {
  assert.deepEqual(note[key], source[key], key);
}
assert.equal(note.flight_snapshot.departure_date, "01/01/2027");
assert.equal(note.total_amount, 5000);
assert.equal(note.notes, "B3 note only");
assert.equal(created.family_id, replaced.family_id);
assert.notEqual(created.package_id, replaced.package_id);
assert.notEqual(created.flight_id, replaced.flight_id);
for (const [row, name, date] of [
  [created, "Marwa Family", "2027-01-02"],
  [replaced, "Safa Family", "2027-01-01"],
]) {
  assert.equal(row.package_snapshot.name, name);
  assert.equal(row.flight_snapshot.departure_date, date);
  assert.equal(row.total_amount, 3600);
}
console.log(
  "No navigation writes, retained legacy values, correct package and flight snapshots, three ready PDFs",
);
