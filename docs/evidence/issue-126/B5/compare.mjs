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
assert.equal(note.notes, "B5 note only");
assert.equal(created.family_id, replaced.family_id);
assert.equal(created.package_id, replaced.package_id);
assert.equal(created.flight_id, replaced.flight_id);
for (const [row, pax, rate, total] of [
  [created, 3, 1200, 5403.25],
  [replaced, 4, 1150.25, 6404.25],
]) {
  assert.equal(row.package_snapshot.name, "Marwa Family");
  assert.equal(row.flight_snapshot.departure_date, "2027-01-02");
  assert.equal(row.total_amount, total);
  assert.deepEqual(
    end.items
      .filter((item) => item.quotation_id === row._id)
      .map((item) => [item.description, item.quantity, item.unit_price]),
    [
      ["Quad", pax, rate],
      ["Double", 2, 888.29],
      ["Transfer", 3, 12.35],
      ["Group", 2, -5.19],
    ],
  );
}
const lines = (id) =>
  end.items
    .filter((item) => item.quotation_id === id)
    .map((item) => [
      item.description,
      item.quantity,
      item.unit_price,
      item.package_room_id,
    ]);
assert.deepEqual(lines(note._id), lines(source._id));
console.log(
  "No navigation writes, retained legacy values, correct room quantities and prices, three ready PDFs",
);
