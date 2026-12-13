import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { test } from "node:test";
import {
  create, FixtureDate, form, load, packages, quotationEditToken, quotations, reviewedQuote, state,
} from "./helpers/submission-fixtures.mjs";

const revisions = load(path.resolve("convex/quotationRevisionSaves.ts"));
const inquiries = load(path.resolve("convex/inquiries.ts"));
const { quotationSelectionContext } = load(path.resolve("src/domain/quotation-selection-context.ts"));
const midnight = Date.parse("2027-01-01T16:00:00Z");

async function fixture(t) {
  let now = midnight - 1;
  t.mock.method(FixtureDate, "now", () => now);
  const s = state();
  const data = form();
  data.flights.push({ ...data.flights[0], departure: "2027-01-03" });
  const pkg = await create(s, data);
  const [today, later] = s.tables.package_flights;
  const payload = await reviewedQuote(s, pkg, today._id);
  const expire = () => { now = midnight; };
  return { ...s, pkg, payload, later, expire };
}

async function rejectsSelection(f, save) {
  const before = structuredClone(f.tables);
  await assert.rejects(save, error => error.data?.code === "QUOTATION_SELECTION_CONFLICT");
  assert.deepEqual(f.tables, before);
}

function archive(f) {
  const { packages, package_rooms, package_flights, package_hotels, package_meals } = f.tables;
  packages[0].archived = true;
  return quotationSelectionContext(packages[0], package_rooms, package_flights, package_hotels, package_meals);
}

test("legacy create accepts today and replays after midnight, but a fresh request must use a later flight", async t => {
  const f = await fixture(t);
  const save = payload => quotations.create._handler(f.ctx, { payload });
  f.payload.request_key = randomUUID();
  const saved = await save(f.payload);
  f.expire();
  assert.deepEqual(await save(f.payload), structuredClone(saved));
  const fresh = { ...f.payload, request_key: randomUUID() };
  await rejectsSelection(f, () => save(fresh));
  const [catalog] = await packages.listWithRooms._handler(f.ctx, {});
  assert.equal(catalog.flights.length, 2);
  assert.equal(catalog.creation_context, fresh.reviewed_context);
  await save({ ...fresh, flight_id: f.later._id });
  assert.equal(f.tables.quotations.length, 2);
});

test("legacy updates preserve expired travel even when a missing snapshot needs to be filled", async t => {
  const f = await fixture(t);
  const { id } = await quotations.create._handler(f.ctx, { payload: f.payload });
  const [row] = f.tables.quotations;
  const snapshot = structuredClone(row.flight_snapshot);
  f.expire();
  delete row.hotels_snapshot;
  await quotations.update._handler(f.ctx, { payload: { ...f.payload, id, notes: "Updated",
    expected_quotation_token: await quotationEditToken(f, id) } });
  assert.deepEqual(row.flight_snapshot, snapshot);
  assert.ok(row.hotels_snapshot);
  assert.equal(row.notes, "Updated");
});

test("legacy updates reject past flights and archived replacements even with current context", async t => {
  const f = await fixture(t);
  const { id } = await quotations.create._handler(f.ctx, { payload: { ...f.payload, flight_id: f.later._id } });
  const payload = { ...f.payload, id, expected_quotation_token: await quotationEditToken(f, id) };
  f.expire();
  await rejectsSelection(f, () => quotations.update._handler(f.ctx, { payload }));
  const another = await create(f, form());
  const other = await reviewedQuote(f, another, f.tables.package_flights.at(-1)._id);
  await rejectsSelection(f, () => quotations.update._handler(f.ctx, { payload: { ...payload, ...other } }));
  f.tables.package_flights[0].departure_date = "2027-01-04";
  const reviewed_context = archive(f);
  await rejectsSelection(f, () => quotations.update._handler(f.ctx, {
    payload: { ...payload, reviewed_context },
  }));
});

async function revisionFixture(t) {
  const f = await fixture(t);
  f.tables.quotation_family_migrations.push({ key: "family-v1", done: true });
  f.tables.quotation_revision_release.push({ key: "revision-v1", enabled: true });
  const { client_id, package_id, flight_id, reviewed_context, selected_rooms } = f.payload;
  const destination = async () => (await inquiries.destination._handler(f.ctx, { client_id })).destination;
  const command = {
    operation: "create", request_key: randomUUID(), pic_name: "Fixture", branch: "Fixture", notes: "",
    client: { mode: "replace", id: client_id }, inquiry_destination: await destination(),
    selection: { mode: "replace", package_id, flight_id, reviewed_context, rooms: selected_rooms },
    extras: { mode: "replace", addons: [], discounts: [] },
  };
  const save = command => revisions.save._handler(f.ctx, { command });
  const saved = await save(command);
  const append = { operation: "append", request_key: randomUUID(), family_id: saved.family_id,
    pic_name: "Fixture", branch: "Fixture", notes: "", selection: command.selection, extras: { mode: "retain" },
    source_revision_id: saved.id, expected_current_id: saved.id, expected_inquiry_cycle: 1, client: { mode: "retain" } };
  return { ...f, command, append, saved, save, destination };
}

test("revision retries survive midnight, new options and same-ID replacements expire, retain keeps snapshots", async t => {
  const f = await revisionFixture(t);
  f.expire();
  assert.deepEqual(await f.save(f.command), structuredClone(f.saved));
  const fresh = { ...f.command, request_key: randomUUID(), inquiry_destination: await f.destination() };
  await rejectsSelection(f, () => f.save(fresh));
  await rejectsSelection(f, () => f.save(f.append));
  const retained = await f.save({ ...f.append, selection: { mode: "retain" } });
  assert.equal(retained.revision, 1);
  const [original, next] = f.tables.quotations;
  assert.deepEqual(next.flight_snapshot, original.flight_snapshot);
  assert.deepEqual(next.package_snapshot, original.package_snapshot);
});

test("revision replacements cannot use an archived package with a future departure", async t => {
  const f = await revisionFixture(t);
  const selection = { ...f.append.selection, reviewed_context: archive(f), flight_id: f.later._id };
  await rejectsSelection(f, () => f.save({ ...f.append, selection }));
});
