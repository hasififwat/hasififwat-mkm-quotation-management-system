import assert from "node:assert/strict";
import { test } from "node:test";
import { quotations, state } from "./helpers/submission-fixtures.mjs";

const itinerary = {
  month: "JAN", flight: "Fixture Air",
  departure_date: "2027-01-01", departure_sector: "AAA-BBB",
  return_date: "2027-01-12", return_sector: "BBB-AAA",
};

function fixture() {
  const { ctx, tables, operations } = state();
  const quote = {
    _id: "quote", package_id: "pkg", flight_id: "removed",
    hijri_year: "1448", sequence_num: 1, revision: 0,
    flight_snapshot: { id: "removed", ...itinerary },
  };
  tables.quotations.push(quote);
  const flight = { _id: "replacement", package_id: "pkg", ...itinerary };
  const flights = tables.package_flights;
  flights.push(flight);
  return {
    quote, flight, flights, tables,
    run: args => quotations.repairStaleFlightIds._handler(ctx, args),
    writes: () => operations.filter(([op]) => ["patch", "insert", "delete"].includes(op)),
  };
}

test("omitting dryRun always previews, even with a token", async () => {
  const { run, writes } = fixture();
  const preview = await run({});
  assert.equal(preview.dryRun, true);
  assert.ok(preview.previewToken);
  assert.equal((await run({ previewToken: preview.previewToken })).repairedCount, 0);
  assert.deepEqual(writes(), []);
});

test("only the unique exact itinerary in the same package is applied", async () => {
  const { quote, flight, flights, run, writes } = fixture();
  flights.unshift({ ...flight, _id: "first", return_date: "2027-01-13" },
    { ...flight, _id: "other", package_id: "other" });
  const preview = await run({ dryRun: true });
  assert.equal(preview.results[0].newFlightId, flight._id);
  assert.equal(preview.repairedCount, 0);
  assert.deepEqual(writes(), []);
  const before = structuredClone(quote);
  const applied = await run({ dryRun: false, previewToken: preview.previewToken });
  assert.equal(applied.repairedCount, 1);
  assert.deepEqual(quote, { ...before, flight_id: flight._id });
  assert.deepEqual(writes(), [["patch", quote._id]]);
  assert.equal((await run({})).staleCount, 0);
});

for (const [reason, change] of [
  ["ambiguous", ({ flights, flight }) => flights.push({ ...flight, _id: "duplicate" })],
  ["missing snapshot", ({ quote }) => delete quote.flight_snapshot],
  ["missing flight", ({ flights }) => flights.pop()],
  ["different package", ({ flight }) => flight.package_id = "other"],
  ["different carrier", ({ flight }) => flight.flight = "Other Air"],
  ["changed sector", ({ flight }) => flight.departure_sector = "AAA-CCC"],
  ["blank sector", ({ quote, flight }) => quote.flight_snapshot.return_sector = flight.return_sector = " "],
  ["invalid date", ({ quote, flight }) => quote.flight_snapshot.return_date = flight.return_date = "2027-01-32"],
]) {
  test(`leaves unresolved references unchanged when ${reason}`, async () => {
    const f = fixture();
    change(f);
    const preview = await f.run({ dryRun: true });
    assert.equal(preview.results[0].newFlightId, null);
    const result = await f.run({ dryRun: false, previewToken: preview.previewToken });
    assert.equal(result.unresolvableCount, 1);
    assert.deepEqual(f.writes(), []);
  });
}

test("apply rejects missing and stale previews before any writes", async () => {
  const { run, flight, writes } = fixture();
  await assert.rejects(run({ dryRun: false }), /preview/i);
  const { previewToken } = await run({ dryRun: true });
  flight._id = "recreated";
  await assert.rejects(run({ dryRun: false, previewToken }), /preview/i);
  assert.deepEqual(writes(), []);
});

test("a reviewed repair cannot bypass a migration freeze", async () => {
  const { run, tables, writes } = fixture();
  const { previewToken } = await run({});
  tables.quotation_family_migrations.push({ key: "family-v1" });
  await assert.rejects(run({ dryRun: false, previewToken }), /writes are frozen/);
  assert.deepEqual(writes(), []);
});

test("a reviewed repair cannot change immutable history", async () => {
  const { run, quote, writes } = fixture();
  const { previewToken } = await run({});
  quote.family_id = "family";
  await assert.rejects(run({ dryRun: false, previewToken }), /Immutable quotation/);
  assert.deepEqual(writes(), []);
});
