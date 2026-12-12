import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const { previewSchedule } = typescriptLoader(process.cwd())(path.resolve("src/features/flights/preview.ts"));
const header = "\n".repeat(5) + "MONTH,CODE,DEPARTURE,,,,,SECTOR,RETURN,,,,,SECTOR,PAKEJ";
const flight = 'MAR,"CSV,ONLY",2027-03-01,,,,,PEN-MED,2027-03-12,,,,,JED-PEN,';

test("one accepted source row can produce multiple package flights", () => {
  const result = previewSchedule([header, flight + "MT / UMJ P", flight + "Other", ""].join("\n"));
  assert.equal(result.accepted, 2);
  assert.equal(result.skipped.length, 0);
  assert.deepEqual(Array.from(result.flights, f => [f.row, f.package_name]), [
    [7, "MAKKAH TOWER"], [7, "UMRAH MENARA JAM - PREMIUM"], [8, "Other"],
  ]);
  const first = result.flights[0];
  assert.equal(first.code, "CSV,ONLY");
  assert.equal(first.sector_departure, "PEN-MED");
  assert.equal(first.sector_return, "JED-PEN");
  assert.equal(first.year_key, "2026/2027");
});

test("skips explain the excluded package and each missing field at its original row", () => {
  const result = previewSchedule([header, flight + "JUALAN AGENT", "", "MAR,  ", flight + "/"].join("\n"));
  assert.equal(result.accepted, 0);
  assert.equal(result.flights.length, 0);
  assert.deepEqual(Array.from(result.skipped, s => s.row), [7, 9, 10]);
  assert.match(result.skipped[0].reason, /JUALAN AGENT/);
  assert.match(result.skipped[1].reason, /code, departure, departure sector, return, return sector, pakej/);
  assert.match(result.skipped[2].reason, /pakej/);
});

test("distinguishes an empty schedule from unreadable CSV or misplaced headings", () => {
  assert.equal(previewSchedule(header).accepted, 0);
  for (const text of ["", "short,file", header.replace("CODE", "X"), header.replace("SECTOR", ""), header + '\n"unfinished']) {
    assert.ok(previewSchedule(text).error);
  }
});
