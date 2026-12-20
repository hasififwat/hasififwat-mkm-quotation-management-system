import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

const approval = {
  package_id: 'p1', name: 'Example', season: 'SLS - JUN',
  room_type: 'Quad', old_price: 50, new_price: 100,
};
const source = ',FINAL,SUPER LOW SEASON\n,,Example,East,,100,300\n';
const conflict = source + ',,,West,,200,150\n';

function run(t, { csv = source, args = [], approvals, compare = false, fail = false, identity = true, rooms } = {}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'price-test-'));
  t.after(() => fs.rmSync(cwd, { recursive: true }));
  fs.mkdirSync(path.join(cwd, 'scripts/helpers'), { recursive: true });
  fs.copyFileSync(new URL('./helpers/staff-convex.mjs', import.meta.url), path.join(cwd, 'scripts/helpers/staff-convex.mjs'));
  fs.mkdirSync(path.join(cwd, 'node_modules/convex/bin'), { recursive: true });
  fs.mkdirSync(path.join(cwd, 'docs/sync-1448h'), { recursive: true });
  for (const file of ['compare-prices.js', 'update-prices.js']) {
    fs.copyFileSync(new URL(file, import.meta.url), path.join(cwd, 'scripts', file));
  }
  fs.writeFileSync(path.join(cwd, 'input.csv'), csv);
  if (approvals) fs.writeFileSync(path.join(cwd, 'approved.json'), JSON.stringify(approvals));
  fs.writeFileSync(path.join(cwd, 'node_modules/convex/bin/main.js'), `#!${process.execPath}
const fs = require('node:fs');
const args = process.argv.slice(2);
if (args[3] !== '--identity' || JSON.parse(args[4]).subject !== 'fixture-staff') process.exit(1);
fs.appendFileSync('calls', JSON.stringify(args) + '\\n');
if (args.includes('--push')) process.exit(1);
if (args[1].startsWith('packages:list')) {
  if (process.env.FAIL) process.exit(1);
  console.log(process.env.DATA);
} else {
  const { prices } = JSON.parse(args[2]);
  console.log(JSON.stringify({ results: prices.map(p => ({room_type:p.room_type, status:'updated', new_price:p.price})) }));
}
`, { mode: 0o755 });
  const data = [{ _id: 'p1', name: 'Example', season: approval.season,
    rooms: rooms ?? ['Quad', 'Triple'].map(room_type => ({ room_type, enabled: true, price: 50 })) }];
  const result = spawnSync(process.execPath, [
    compare ? 'scripts/compare-prices.js' : 'scripts/update-prices.js', 'input.csv',
    ...args, ...(approvals ? ['--approved', 'approved.json'] : []),
  ], { cwd, encoding: 'utf8', env: { PATH: cwd, CONVEX_RUN_IDENTITY: identity ? '{"subject":"fixture-staff"}' : '', DATA: JSON.stringify(data), FAIL: fail ? '1' : '' } });
  assert.ifError(result.error);
  const calls = path.join(cwd, 'calls');
  const commands = fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8').trim().split('\n').map(JSON.parse) : [];
  const writes = commands.filter(args => !args[1].startsWith('packages:list'));
  return { ...result, commands, writes, report: ext => fs.readFileSync(path.join(cwd, 'docs/sync-1448h/price-diff.' + ext), 'utf8') };
}

test('both reports and dry run identify conflicting segments', t => {
  const comparison = run(t, { csv: conflict, compare: true });
  const dry = run(t, { csv: conflict });
  for (const output of [comparison.report('csv'), comparison.report('md'), dry.stdout + dry.stderr]) {
    assert.match(output, /conflict/i);
    assert.match(output, /East/);
    assert.match(output, /West/);
  }
  assert.deepEqual(comparison.commands, dry.commands);
  assert.deepEqual(dry.writes, []);
});

for (const [reason, options] of Object.entries({
  'no approval': {},
  'empty approval': { approvals: [] },
  'conflicting segments': { csv: conflict, approvals: [approval] },
  'failed query': { fail: true, approvals: [approval] },
  'stale current price': { approvals: [{ ...approval, old_price: 42 }] },
  'unapproved second value': { approvals: [approval, { ...approval, room_type: 'Triple', new_price: 301 }] },
  'duplicate approval': { approvals: [approval, approval] },
  'invalid later price': { csv: source + ',,Another,East,,1.234', approvals: [approval] },
  'disabled room': { rooms: [{ room_type: 'Quad', enabled: false, price: 50 }], approvals: [approval] },
  'duplicate room': { rooms: [false, true].map(enabled => ({ room_type: 'Quad', enabled, price: 50 })), approvals: [approval] },
  'missing room': { rooms: [], approvals: [approval] },
})) {
  test(reason + ' causes zero writes', t => {
    const result = run(t, { args: ['--apply'], ...options });
    assert.deepEqual(result.writes, []);
    assert.equal(result.status, 1);
  });
}

test('only the approved room is written, with no deployment', t => {
  const dry = run(t);
  assert.deepEqual(dry.writes, []);
  assert.deepEqual(JSON.parse(dry.stdout)[0], approval);
  const preview = run(t, { approvals: [approval] });
  assert.equal(preview.status, 0);
  assert.deepEqual(preview.writes, []);
  const result = run(t, { args: ['--apply'], approvals: [approval] });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.writes, [['run', 'packages:patchRoomPrices',
    JSON.stringify({ package_id: 'p1', prices: [{ room_type: 'Quad', price: 100 }] }), '--identity', '{"subject":"fixture-staff"}']]);
});

test('missing staff identity blocks the query and failed calls keep identity private', t => {
  const missing = run(t, { identity: false });
  assert.equal(missing.status, 1);
  assert.deepEqual(missing.commands, []);
  const failed = run(t, { compare: true, fail: true });
  assert.equal(failed.status, 1);
  assert.doesNotMatch(failed.stderr, /fixture-staff/);
});
