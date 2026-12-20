#!/usr/bin/env node
/**
 * scripts/fix-package-seasons.js
 *
 * Finds DB packages whose season is still set to the year ("2026/2027") and
 * derives the correct season code from their associated flight departure dates.
 *
 * Usage:
 *   node scripts/fix-package-seasons.js           # dry run — shows what would change
 *   node scripts/fix-package-seasons.js --choose "PACKAGE_ID=MS - NOV"
 *   Repeat --choose for other mixed packages. Use an exact code from the counts.
 *   Add --apply to write all single-season repairs and selected mixed packages.
 *   Packages with missing or uncovered departures require manual review.
 */

import { runStaffConvex } from './helpers/staff-convex.mjs';
import path from 'path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT      = path.resolve(__dirname, '..');
const { values } = parseArgs({
  options: {
    apply: { type: 'boolean' },
    choose: { type: 'string', multiple: true },
  },
});
const choices = new Map();
for (const choice of values.choose ?? []) {
  const [id, code, extra] = choice.split('=');
  if (!id || !code || extra !== undefined || choices.has(id)) {
    console.error('Use --choose "PACKAGE_ID=SEASON" once per mixed package.');
    process.exit(1);
  }
  choices.set(id, code);
}

// ---------------------------------------------------------------------------
// Season date ranges
// ---------------------------------------------------------------------------
const SEASON_RANGES = [
  { code: 'SLS - JUN',        start: '2026-06-18', end: '2026-06-30' },
  { code: 'LS - JULY TO SEP', start: '2026-07-01', end: '2026-09-30' },
  { code: 'LS - OCT',         start: '2026-10-01', end: '2026-10-31' },
  { code: 'MS - NOV',         start: '2026-11-01', end: '2026-11-24' },
  { code: 'PPS - NOV',        start: '2026-11-25', end: '2026-11-30' },
  { code: 'PS - DEC',         start: '2026-12-01', end: '2027-01-15' },
  { code: 'LS - JAN',         start: '2027-01-16', end: '2027-01-30' },
  { code: 'RS - FEB',         start: '2027-02-01', end: '2027-03-13' },
  { code: 'SS - MAC',         start: '2027-03-14', end: '2027-03-24' },
];

function getSeasonCode(isoDate) {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const date = new Date(isoDate);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== isoDate) return null;
  for (const r of SEASON_RANGES) {
    if (isoDate >= r.start && isoDate <= r.end) return r.code;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Fetch helpers
// ---------------------------------------------------------------------------
function runConvex(fn) {
  const raw = runStaffConvex(ROOT, fn);
  return JSON.parse(raw);
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
console.log('🗄️  Fetching packages and flights…');
const packages = runConvex('packages:list');
const flights  = runConvex('packageFlights:listAll');

// Build map: package_id → list of departure_dates
const flightsByPkg = new Map();
for (const f of flights) {
  const list = flightsByPkg.get(f.package_id) ?? [];
  list.push(f.departure_date);
  flightsByPkg.set(f.package_id, list);
}

// Find packages with bad season value
const badPackages = packages.filter(p => !p.season || p.season === p.year);
console.log(`\nFound ${badPackages.length} packages with missing or year-only seasons.\n`);

const proposals = [];
for (const pkg of badPackages) {
  const dates = flightsByPkg.get(String(pkg._id)) ?? [];
  const counts = new Map();
  const uncovered = [];
  for (const date of dates) {
    const code = getSeasonCode(date);
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
    else uncovered.push(date);
  }

  const breakdown = SEASON_RANGES
    .filter(({ code }) => counts.has(code))
    .map(({ code }) => `${code}: ${counts.get(code)}`);
  if (uncovered.length) breakdown.push(`uncovered: ${uncovered.sort().join(', ')}`);
  console.log(`  ${pkg.name} (${pkg._id}) — ${breakdown.join(', ') || 'no flights'}`);

  let derivedSeason = null;
  if (uncovered.length === 0 && counts.size === 1) {
    derivedSeason = counts.keys().next().value;
  } else if (uncovered.length === 0 && counts.size > 1) {
    const choice = choices.get(pkg._id);
    if (counts.has(choice)) {
      derivedSeason = choice;
      choices.delete(pkg._id);
    } else {
      console.log(`    Select one listed season with --choose "${pkg._id}=SEASON"`);
    }
  }
  proposals.push({ pkg, derivedSeason, flightCount: dates.length });
}

if (choices.size) {
  console.error(`Invalid --choose for ${[...choices.keys()].join(', ')}. Choose a listed season for a fully covered mixed package.`);
  process.exit(1);
}

// Display proposals
console.log('\n── Proposed Changes ──────────────────────────────────────────────');
console.log(`${'Package'.padEnd(45)} ${'Current'.padEnd(15)} → New Season`);
console.log('─'.repeat(80));
for (const { pkg, derivedSeason, flightCount } of proposals) {
  const label = `${pkg.name} (${pkg._id})`;
  const flag = derivedSeason ? '' : ' ⚠️ SKIP';
  const flights_label = `(${flightCount} flights)`;
  console.log(
    `${label.padEnd(45)} ${(pkg.season ?? '').padEnd(15)} → ${derivedSeason ?? 'UNKNOWN — manual fix needed'}${flag} ${flights_label}`
  );
}

const toFix = proposals.filter(p => p.derivedSeason);
const toSkip = proposals.filter(p => !p.derivedSeason);

console.log(`\n${toFix.length} ready to apply, ${toSkip.length} need manual review.`);

if (!values.apply) {
  console.log('\n💡 Repeat the same command with --apply to write these changes.');
  process.exit(0);
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------
console.log('\n🔧 Applying…\n');

for (const { pkg, derivedSeason } of toFix) {
  try {
    runStaffConvex(ROOT, 'packages:patchSeason', { id: pkg._id, season: derivedSeason });
    console.log(`  ✓ ${pkg.name}: "${pkg.season}" → "${derivedSeason}"`);
  } catch (err) {
    console.error(`  ✗ ${pkg.name}: ${err.message.split('\n')[0]}`);
  }
}

if (toSkip.length > 0) {
  console.log('\n⚠️  These packages need manual season assignment:');
  for (const { pkg } of toSkip) {
    console.log(`   - ${pkg.name} (${pkg._id})`);
  }
}

console.log('\n✅ Done. Re-run compare-mff-flights.js to see the updated diff.');
