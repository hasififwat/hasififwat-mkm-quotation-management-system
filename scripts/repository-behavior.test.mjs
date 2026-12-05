import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  create, flights, form, load, packages, read, save, state, transform,
} from "./helpers/submission-fixtures.mjs";

const { getMyProfile } = load(fileURLToPath(new URL("../convex/profiles.ts", import.meta.url)));
const { buildSyncPlan, parseMffCsv, parsePriceListCsv } = load(fileURLToPath(new URL(
  "../src/features/packages/sync/parsers.ts",
  import.meta.url,
)));

function priceListCsv(packageName) {
  const header = ["", "FINAL", "MID SEASON"];
  const row = Array(32).fill("");
  row[2] = packageName;
  row[5] = "2500";
  row[13] = "12 days";
  row[19] = "CSV Makkah Hotel";
  row[23] = "HB";
  row[30] = "YES";
  return [header, row].map(columns => columns.join(",")).join("\n");
}

async function syncedPackage() {
  const fixture = state();
  const id = await create(fixture, form());
  await fixture.ctx.db.patch(id, { name: "MENARA JAM", season: "MS - NOV", source: "sync" });
  const draft = transform(await read(fixture, id));
  return { ...fixture, id, draft };
}

for (const [field, edit] of [
  ["transport", draft => { draft.transport = "Rail"; }],
  ["hotel", draft => { draft.hotels[0].name = "Replacement hotel"; }],
  ["meals", draft => { draft.hotels[0].meals = ["DINNER"]; }],
  ["room price", draft => { draft.rooms[0].price = 2200; }],
]) {
  test(`changing ${field} in a synced package protects the staff edit from later price imports`, async () => {
    const fixture = await syncedPackage();
    const { ctx, id, draft, tables } = fixture;
    edit(draft);
    await save(fixture, draft);
    assert.equal(tables.packages[0].source, "unsync");

    const savedPackages = await packages.listWithHotelsAndMeals._handler(ctx, {});
    const rows = parsePriceListCsv(priceListCsv(draft.name), savedPackages);
    assert.equal(rows[0].db_id, id);
    const plan = buildSyncPlan(rows, [], savedPackages);
    assert.equal(plan.packagesToUpdate.length, 0);
    assert.equal(plan.packagesToPromote.length, 0);
  });
}

test("changing inclusions and exclusions keeps a synced package eligible for price imports", async () => {
  const fixture = await syncedPackage();
  const { ctx, draft, tables } = fixture;
  draft.inclusions = "New inclusions";
  draft.exclusions = "New exclusions";
  await save(fixture, draft);
  assert.equal(tables.packages[0].source, "sync");
  assert.equal(tables.packages[0].inclusions, draft.inclusions);
  assert.equal(tables.packages[0].exclusions, draft.exclusions);

  const savedPackages = await packages.listWithHotelsAndMeals._handler(ctx, {});
  const rows = parsePriceListCsv(priceListCsv(draft.name), savedPackages);
  assert.equal(buildSyncPlan(rows, [], savedPackages).packagesToUpdate.length, 1);
});

test("PLATINUM rows do not create, promote, or update packages through price-list sync", () => {
  const csv = priceListCsv("PLATINUM");
  const newRows = parsePriceListCsv(csv, []);
  assert.equal(newRows[0].match_status, "NEW");
  assert.equal(buildSyncPlan(newRows, [], []).packagesToCreate.length, 0);

  const saved = [{ _id: "platinum", name: "PLATINUM", season: "MS - NOV", source: "manual" }];
  const matched = parsePriceListCsv(csv, saved);
  assert.equal(matched[0].db_id, "platinum");
  const plan = buildSyncPlan(matched, [], saved);
  assert.equal(plan.packagesToUpdate.length, 0);
  assert.equal(plan.packagesToPromote.length, 0);
});

test("matched price-list rows retain saved hotel, meals, and transport", () => {
  const csv = priceListCsv("MENARA JAM");
  const saved = [{
    _id: "package:1",
    name: "MENARA JAM",
    season: "MS - NOV",
    hotels: [{ hotel_type: "MAKKAH", name: "Saved Makkah Hotel", meals: ["BREAKFAST", "DINNER"] }],
    transport: "Rail",
  }];
  const [matched] = parsePriceListCsv(csv, saved);
  const [added] = parsePriceListCsv(csv, []);
  const select = row => [row.makkah_hotel, row.makkah_meals, row.transport];
  assert.deepEqual(select(matched), ["Saved Makkah Hotel", "BREAKFAST+DINNER", "Rail"]);
  assert.deepEqual(select(added), ["CSV Makkah Hotel", "HB", "BAS"]);
});

test("a matching schedule row adopts the manual flight and preserves its itinerary", async () => {
  const { ctx, tables } = await syncedPackage();
  const savedFlight = tables.package_flights[0];
  await ctx.db.patch(savedFlight._id, {
    source: "manual",
    departure_date: "2026-11-01",
    return_date: "2026-11-12",
    departure_sector: "KUL-MED",
  });
  const before = structuredClone(savedFlight);

  const savedPackages = await packages.listWithHotelsAndMeals._handler(ctx, {});
  const mapping = parsePriceListCsv(priceListCsv("MENARA JAM"), savedPackages);
  const scheduleRow = Array(36).fill("");
  scheduleRow[1] = "SV";
  scheduleRow[8] = "SV123";
  scheduleRow[9] = "1-Nov-2026";
  scheduleRow[11] = "KUL-JED";
  scheduleRow[14] = "SV124";
  scheduleRow[15] = "12-Nov-2026";
  scheduleRow[17] = "JED-KUL";
  scheduleRow[35] = "UMJ";
  const schedule = "\n".repeat(10) + scheduleRow.join(",");
  const parsed = parseMffCsv(schedule, mapping, savedPackages, await flights.listAll._handler(ctx, {}));
  assert.equal(parsed.diagnostics.length, 0);
  const plan = buildSyncPlan(mapping, parsed.rows, savedPackages);
  assert.deepEqual(Array.from(plan.flightsToPromote), [before._id]);
  assert.equal(plan.flightsToAdd.length, 0);
  assert.equal(plan.flightsToUpdate.length, 0);
  await flights.promoteToSync._handler(ctx, { ids: plan.flightsToPromote });
  assert.deepEqual(tables.package_flights, [{ ...before, source: "sync" }]);
});

test("the schedule plan excludes removals for legacy year-only packages", () => {
  const candidate = {
    status: "removed",
    package_name: "MENARA JAM",
    departure_date: "2026-11-01",
    return_date: "2026-11-12",
  };
  const plan = buildSyncPlan([], [
    { ...candidate, season: "2026/2027", db_flight_id: "legacy" },
    { ...candidate, season: "MS - NOV", db_flight_id: "seasonal" },
  ], []);
  assert.deepEqual(Array.from(plan.flightsToRemove, flight => flight.db_flight_id), ["seasonal"]);
});

test("the active user's password-account email resolves the staff profile", async () => {
  const accountEmail = "staff@example.test";
  const identityEmail = "other@example.test";
  const tables = {
    authAccounts: [
      { userId: "user:1", provider: "other", providerAccountId: identityEmail },
      { userId: "user:2", provider: "password", providerAccountId: identityEmail },
      { userId: "user:1", provider: "password", providerAccountId: accountEmail },
    ],
    profiles: [
      { email: identityEmail, full_name: "Other staff", branch: "Other branch" },
      { email: accountEmail, full_name: "Fixture staff", branch: "Fixture branch", unit: "Fixture unit" },
    ],
  };
  const db = {
    query(table) {
      return {
        withIndex(_indexName, filter) {
          let rows = tables[table];
          const builder = {
            eq(field, value) {
              rows = rows.filter(row => row[field] === value);
              return builder;
            },
          };
          filter(builder);
          return {
            first: async () => rows[0] ?? null,
            unique: async () => {
              assert.ok(rows.length <= 1);
              return rows[0] ?? null;
            },
          };
        },
      };
    },
  };
  const auth = { getUserIdentity: async () => ({ subject: "user:1|session:1", email: identityEmail }) };
  const profile = await getMyProfile._handler({ auth, db }, {});
  assert.deepEqual(structuredClone(profile), tables.profiles[1]);
});
