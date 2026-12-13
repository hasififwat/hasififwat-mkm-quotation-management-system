import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const { malaysiaDate, msUntilMalaysiaMidnight, packageAvailability, quotationPackages } =
  typescriptLoader(process.cwd())(path.resolve("src/domain/package-availability.ts"));

const today = "2027-01-01";
const flight = (_id, departure_date, return_date = departure_date) => ({ _id, departure_date, return_date });
const past = flight("past", "2026-12-31", "2027-01-10");
const current = flight("today", today);
const future = flight("future", "2027-01-02");
const invalid = flight("invalid", "2027-02-29");

test("Malaysia changes date at 16:00 UTC, including across years", () => {
  const midnight = Date.parse("2026-12-31T16:00:00Z");
  assert.equal(malaysiaDate(midnight - 1), "2026-12-31");
  assert.equal(msUntilMalaysiaMidnight(midnight - 1), 1);
  assert.equal(malaysiaDate(midnight), today);
  assert.equal(msUntilMalaysiaMidnight(midnight), 86_400_000);
  assert.equal(packageAvailability([current], malaysiaDate(midnight + 86_399_999)), "Active");
  assert.equal(packageAvailability([current], malaysiaDate(midnight + 86_400_000)), "Expired");
});

for (const [label, flights, expected] of [
  ["no schedule", [], "Unscheduled"],
  ["past departure with a future return", [past], "Expired"],
  ["invalid calendar date", [invalid], "Needs review"],
  ["missing return", [flight("missing", today, "")], "Needs review"],
  ["reversed dates and past travel", [flight("reversed", today, "2026-12-31"), past], "Needs review"],
  ["valid departure today alongside invalid dates", [invalid, current], "Active"],
  ["mixed dates in any order", [past, future, invalid], "Active"],
]) {
  test(label, () => assert.equal(packageAvailability(flights, today), expected));
}

test("quotation choices keep the full review context and leave the source schedules intact", () => {
  const mixed = { _id: "mixed", status: "unpublished", creation_context: "all flights", flights: [past, future, invalid, current] };
  const catalog = [mixed, { _id: "expired", flights: [past] }, { _id: "empty", flights: [] },
    { _id: "bad", flights: [invalid] }, { _id: "archived", archived: true, flights: [future] }];
  const before = structuredClone(catalog);
  assert.deepEqual(structuredClone(quotationPackages(catalog, today)), [{ ...mixed, flights: [future, current] }]);
  assert.deepEqual(catalog, before);
});

test("only the exact legacy pair can keep a past flight", () => {
  const original = { _id: "original", flights: [past, flight("other", "2026-12-30")] };
  const catalog = [original, { _id: "another", flights: [past] }];
  assert.deepEqual(structuredClone(quotationPackages(catalog, today, { package_id: "original", flight_id: "past" })),
    [{ ...original, flights: [past] }]);
  assert.equal(quotationPackages(catalog, today).length, 0);
});
