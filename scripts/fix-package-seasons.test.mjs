import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const dir = mkdtempSync(join(tmpdir(), "season-test-"));
after(() => rmSync(dir, { recursive: true, force: true }));
copyFileSync(new URL("./fix-package-seasons.js", import.meta.url), join(dir, "repair.mjs"));
mkdirSync(join(dir, "helpers"));
writeFileSync(join(dir, "helpers/staff-convex.mjs"), `
  const data = JSON.parse(process.env.FIXTURE);
  export function runStaffConvex(root, fn, args) {
    if (fn === "packages:list") return JSON.stringify(data.packages);
    if (fn === "packageFlights:listAll") return JSON.stringify(data.flights);
    if (fn !== "packages:patchSeason") throw Error(fn);
    console.log("WRITE", JSON.stringify(args));
  }
`);

function run(schedule, ...args) {
  const packages = Object.keys(schedule).map(_id => ({ _id, name: "Example", year: "2026/2027" }));
  const flights = Object.entries(schedule).flatMap(([package_id, dates]) =>
    dates.map(departure_date => ({ package_id, departure_date })));
  const result = spawnSync(process.execPath, ["repair.mjs", ...args], {
    cwd: dir, encoding: "utf8", env: { FIXTURE: JSON.stringify({ packages, flights }) },
  });
  const writes = [...result.stdout.matchAll(/^WRITE (.+)$/gm)].map(match => JSON.parse(match[1]));
  return { ...result, writes };
}

const oct = "2026-10-31";
const nov = "2026-11-01";
const gap = "2027-01-31";

test("ties give the same counts and no writes in either flight order", () => {
  const first = run({ tie: [oct, nov] }, "--apply");
  const reversed = run({ tie: [nov, oct] }, "--apply");
  assert.deepEqual([first.writes, reversed.writes], [[], []]);
  assert.equal(first.stdout, reversed.stdout);
  assert.match(first.stdout, /tie.*LS - OCT: 1.*MS - NOV: 1/);
});

test("only fully covered single-season packages are automatic", () => {
  const result = run({ mixed: [oct, oct, nov], single: [nov, nov], partial: [gap, oct], unknown: [gap], empty: [] }, "--apply");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.writes, [{ id: "single", season: "MS - NOV" }]);
  assert.match(result.stdout, /mixed.*LS - OCT: 2.*MS - NOV: 1/);
  assert.match(result.stdout, /partial.*2027-01-31/);
  assert.match(result.stdout, /unknown.*2027-01-31/);
});

test("an explicit minority choice applies only to its package and only with --apply", () => {
  const data = { a: [oct, oct, nov], b: [oct, nov] };
  const args = ["--choose", "a=MS - NOV"];
  const preview = run(data, ...args);
  assert.equal(preview.status, 0, preview.stderr);
  assert.deepEqual(preview.writes, []);
  assert.match(preview.stdout, /a.*LS - OCT: 2.*MS - NOV: 1/);
  assert.deepEqual(run(data, ...args, "--apply").writes, [{ id: "a", season: "MS - NOV" }]);
});

test("invalid choices stop the entire batch before writes", () => {
  for (const args of [["a=PS - DEC"], ["missing=LS - OCT"], ["a=LS - OCT", "--choose", "a=MS - NOV"], []]) {
    const result = run({ a: [oct, nov], single: [nov] }, "--apply", "--choose", ...args);
    assert.equal(result.status, 1);
    assert.deepEqual(result.writes, []);
  }
});

test("multiple choices resolve ties by ID despite reordered records", () => {
  const result = run({ b: [nov, oct], a: [oct, nov] },
    "--choose", "a=MS - NOV", "--choose", "b=LS - OCT", "--apply");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.writes, [
    { id: "b", season: "LS - OCT" },
    { id: "a", season: "MS - NOV" },
  ]);
});

test("a choice cannot override an uncovered date", () => {
  const result = run({ a: [nov, oct, gap] }, "--choose", "a=MS - NOV", "--apply");
  assert.equal(result.status, 1);
  assert.deepEqual(result.writes, []);
});

test("malformed or impossible dates prevent automatic season repairs", () => {
  const result = run({ mixed: ["2026-11-3", "2026-11-27"], invalid: ["2027-02-29"] }, "--apply");
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.writes, []);
  assert.match(result.stdout, /mixed.*uncovered: 2026-11-3/);
  assert.match(result.stdout, /invalid.*uncovered: 2027-02-29/);
});
