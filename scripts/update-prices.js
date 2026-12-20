#!/usr/bin/env node
/**
 * 1. node scripts/compare-prices.js input.csv
 * 2. node scripts/update-prices.js input.csv > candidates.json
 * 3. Copy only reviewed objects from candidates.json into a separate JSON array
 *    in approved.json. Keep all fields unchanged, including the previous price.
 * 4. node scripts/update-prices.js input.csv --approved approved.json
 *    Add --apply only after the preview succeeds. Deploy backend changes separately.
 *    If a mutation fails, compare again before retrying. Earlier packages may have changed.
 */
import fs from 'node:fs';
import { parseArgs, isDeepStrictEqual } from 'node:util';
import { pricePlan, runConvex } from './compare-prices.js';

function approvedPatches(changes, file) {
  const approvals = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!Array.isArray(approvals) || !approvals.length) throw new Error('Expected a nonempty approval array');
  const patches = new Map();
  for (const approval of approvals) {
    const change = changes.find(candidate => isDeepStrictEqual(candidate, approval));
    if (!change) throw new Error('Approval does not match a current, unambiguous change. Compare again.');
    const prices = patches.get(change.package_id) ?? [];
    if (prices.some(p => p.room_type === change.room_type)) throw new Error('Duplicate approval');
    prices.push({ room_type: change.room_type, price: change.new_price });
    patches.set(change.package_id, prices);
  }
  return patches;
}

function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true, options: { apply: { type: 'boolean' }, approved: { type: 'string' } },
  });
  if (positionals.length !== 1 || (values.apply && !values.approved)) {
    throw new Error('Usage: node scripts/update-prices.js input.csv [--approved approved.json [--apply]]');
  }
  const { rows, changes } = pricePlan(positionals[0]);
  for (const row of rows) {
    if (row.status === 'conflict') console.error('Blocked conflict:', JSON.stringify(row));
  }
  if (!values.approved) return console.log(JSON.stringify(changes, null, 2));
  const patches = approvedPatches(changes, values.approved);
  for (const [package_id, prices] of patches) {
    const patch = { package_id, prices };
    if (!values.apply) {
      console.log(JSON.stringify(patch));
      continue;
    }
    const { results } = runConvex('packages:patchRoomPrices', patch);
    if (results.length !== prices.length || prices.some(({ room_type, price }, i) =>
      results[i].status !== 'updated' || results[i].room_type !== room_type || results[i].new_price !== price)) {
      throw new Error('Incomplete price update. Compare again before retrying.');
    }
    console.log(`Updated ${prices.length} rooms for ${package_id}`);
  }
}

try {
  main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
