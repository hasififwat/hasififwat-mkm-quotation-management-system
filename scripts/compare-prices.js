#!/usr/bin/env node
/**
 * scripts/compare-prices.js
 *
 * Compares room prices in the MASTER PRICE LIST CSV against live DB package_rooms.
 * Identifies packages where prices have changed, been added, or are missing.
 *
 * Usage:
 *   node scripts/compare-prices.js "/path/to/MASTER PRICE LIST.csv"
 *
 * Outputs:
 *   docs/sync-1448h/price-diff.md    Human-readable price diff report
 *   docs/sync-1448h/price-diff.csv   Machine-readable diff
 */

import fs from 'fs';
import path from 'path';
import { runStaffConvex } from './helpers/staff-convex.mjs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT      = path.resolve(__dirname, '..');

// ---------------------------------------------------------------------------
// Season detection (same as extract-price-list.js)
// ---------------------------------------------------------------------------
const SEASON_CODE_MAP = [
  { match: /SUPER LOW SEASON/i,                code: 'SLS - JUN'        },
  { match: /LOW SEASON.*(JULY|JUL)/i,          code: 'LS - JULY TO SEP' },
  { match: /LOW SEASON.*OCT/i,                 code: 'LS - OCT'         },
  { match: /MID SEASON/i,                      code: 'MS - NOV'         },
  { match: /PRE PEAK SEASON.*(25 NOV|25-30)/i, code: 'PPS - NOV'        },
  { match: /SUPER PEAK SEASON/i,               code: 'PS - DEC'         },
  { match: /PRE PEAK SEASON.*(JAN|16)/i,       code: 'LS - JAN'         },
  { match: /RAMADHAN SEASON/i,                 code: 'RS - FEB'         },
  { match: /SYAWAL SEASON/i,                   code: 'SS - MAC'         },
];

function getSeasonCode(header) {
  for (const s of SEASON_CODE_MAP) {
    if (s.match.test(header)) return s.code;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Package + segment → canonical DB name
// ---------------------------------------------------------------------------
function canonicalName(pkg, segment) {
  const p = pkg.trim().toUpperCase();
  const s = (segment || '').trim().toUpperCase();
  if (p === 'MENARA JAM') {
    if (s.includes('PREMIUM'))        return 'MENARA JAM PREMIUM';
    if (s.includes('UMJ PLUS'))       return 'UMJ PLUS';
    if (s.includes('LITE'))           return 'MENARA JAM LITE';
    if (s.includes('SENAI'))          return 'MENARA JAM SENAI';
    return 'MENARA JAM';
  }
  if (p === 'MAWADDAH') {
    if (s.includes('LITE'))           return 'MAWADDAH LITE';
    if (s.includes('MANASIK HAJI'))   return 'MANASIK HAJI';
    if (s.includes('PLUS'))           return 'MAWADDAH PLUS';
    return 'MAWADDAH';
  }
  if (p === 'PLATINUM')               return 'PLATINUM';
  if (p === 'SEASONAL')               return 'MUSIM HAJI';
  if (p === 'HAJI FADHIL - EJEN')     return 'HAJI FADHIL - EJEN';
  if (p === 'UNIMAP')                 return 'UNIMAP';
  if (p === 'LEISURE PACKAGE')        return null;
  if (p === 'SAMBUT')                 return `SAMBUT RAMADHAN - ${s}`;
  if (p === 'AWAL')                   return `AWAL RAMADHAN - ${s}`;
  if (p === 'PERTENGAHAN')            return `PERTENGAHAN RAMADHAN - ${s}`;
  if (p === 'AKHIR')                  return `AKHIR RAMADHAN - ${s}`;
  return pkg.trim();
}

// ---------------------------------------------------------------------------
// Price list CSV parser
// Price columns (0-indexed): QDP=5, TPL=6, DBL=7, QNT=8, SGL=9
// ---------------------------------------------------------------------------
function parseCsvRow(line) {
  const fields = [];
  let field = '', inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { inQuote = !inQuote; continue; }
    if (ch === ',' && !inQuote) { fields.push(field.trim()); field = ''; continue; }
    field += ch;
  }
  if (inQuote) throw new Error('Unclosed CSV quote');
  fields.push(field.trim());
  return fields;
}

function parsePrice(s, line) {
  if (!s || s === '-' || s.toUpperCase() === 'TBA') return null;
  const price = Number(s.replace(/,/g, ''));
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s) || price > Number.MAX_SAFE_INTEGER / 100 || price <= 0) {
    throw new Error(`Invalid price on CSV line ${line}`);
  }
  return price;
}

function parsePriceList(csvPath) {
  const rows = fs.readFileSync(csvPath, 'utf8')
    .replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    .split('\n')
    .map(parseCsvRow);

  const results = [];
  let currentSeason = null;
  let lastPackage   = '';

  for (const [index, row] of rows.entries()) {
    const col1 = (row[1] || '').trim();
    const col2 = (row[2] || '').trim();
    const col3 = (row[3] || '').trim();

    // Season header
    if (col1 === 'FINAL' || col1 === 'WILL BE UPDATE') {
      const code = getSeasonCode(col2);
      if (!code) throw new Error(`Unknown season on line ${index + 1}`);
      currentSeason = code;
      lastPackage = '';
      continue;
    }

    if (!currentSeason) continue;
    if (['UMRAH PACKAGE', 'LEISURE PACKAGE', 'UMRAH PACKAGE (CUSTOM)', 'PACKAGE'].includes(col2)) {
      lastPackage = '';
      continue;
    }
    if (col3 === 'SEGMENT' || ['QDP', 'DBL', 'PRICE PER PAX (RM)'].includes(row[5])) continue;
    if (!col2 && !col3) continue;

    if (col2) lastPackage = col2;
    const pkg = lastPackage;
    if (!pkg || pkg === 'LEISURE PACKAGE') continue;

    const canon = canonicalName(pkg, col3);
    if (!canon) continue;

    const prices = Object.fromEntries(
      ['Quad', 'Triple', 'Double', 'Quint', 'Single'].map((type, i) => [type, parsePrice(row[i + 5], index + 1)])
    );
    if (Object.values(prices).some(price => price !== null)) {
      results.push({ name: canon, season: currentSeason, segment: col3, line: index + 1, prices });
    }
  }
  if (!results.length) throw new Error('No price rows found');
  return results;
}

export function runConvex(fn, args = {}) {
  if (!process.env.CONVEX_RUN_IDENTITY) throw new Error('Set CONVEX_RUN_IDENTITY to an authorized staff identity.');
  try {
    return JSON.parse(runStaffConvex(ROOT, fn, args));
  } catch {
    throw new Error(`Convex call failed for ${fn}. Check staff access and compare again before retrying.`);
  }
}

function packageKey({ name, season }) {
  return JSON.stringify([name.trim().toUpperCase(), season.trim()]);
}

export function pricePlan(csvPath) {
  const sources = Map.groupBy(parsePriceList(csvPath), packageKey);
  const packages = runConvex('packages:listWithRooms');
  const targets = Map.groupBy(packages.filter(p => p.season && p.season !== p.year), packageKey);
  const rows = [];
  const changes = [];

  for (const [key, group] of sources) {
    const matches = targets.get(key) ?? [];
    const pkg = matches.length === 1 ? matches[0] : null;
    const conflict = group.some(row => JSON.stringify(row.prices) !== JSON.stringify(group[0].prices));
    for (const source of conflict ? group : [group[0]]) {
      for (const [room_type, price] of Object.entries(source.prices)) {
        if (price === null) continue;
        const rooms = pkg?.rooms.filter(room => room.room_type === room_type) ?? [];
        const current = rooms.length === 1 && rooms[0].enabled ? rooms[0].price : null;
        let status;
        if (conflict) status = 'conflict';
        else if (!matches.length) status = 'no_db_package';
        else if (!pkg || rooms.length > 1) status = 'ambiguous_target';
        else if (current === null) status = 'missing_in_db';
        else if (current === price) status = 'matched';
        else {
          if (!pkg._id || !Number.isFinite(current)) throw new Error('Invalid package or room price');
          status = 'changed';
          changes.push({ package_id: pkg._id, name: pkg.name, season: pkg.season,
            room_type, old_price: current, new_price: price });
        }
        rows.push({ status, db_name: pkg?.name ?? source.name, season: source.season, room_type,
          db_price: current, pl_price: price, delta: current == null ? null : price - current,
          db_id: pkg?._id, segment: source.segment, line: source.line });
      }
    }
  }
  for (const [key, group] of targets) {
    if (sources.has(key)) continue;
    for (const pkg of group) {
      rows.push({ status: 'no_pl_entry', db_name: pkg.name, season: pkg.season, db_id: pkg._id });
    }
  }
  return { rows, changes };
}

function compare(csvPath) {
  if (!csvPath) throw new Error('Usage: node scripts/compare-prices.js input.csv');
  const { rows, changes } = pricePlan(csvPath);
  const docs = path.join(ROOT, 'docs', 'sync-1448h');
  fs.mkdirSync(docs, { recursive: true });
  const columns = ['status', 'db_name', 'season', 'room_type', 'db_price', 'pl_price', 'delta', 'db_id', 'segment', 'line'];
  const csv = [columns.join(',')];
  const md = ['# Package price comparison', '',
    'Only changed rooms can be approved. Resolve conflicts in the source CSV and compare again.', '',
    '| Status | Package | Season | Room | Current RM | Source RM | Change RM | ID | Segment | CSV line |',
    '|' + '---|'.repeat(columns.length)];
  for (const row of rows) {
    const values = columns.map(column => String(row[column] ?? ''));
    csv.push(values.map(value => `"${value.replaceAll('"', '""')}"`).join(','));
    md.push('| ' + values.map(value => value.replaceAll('|', '\\|')).join(' | ') + ' |');
  }
  fs.writeFileSync(path.join(docs, 'price-diff.csv'), csv.join('\n') + '\n');
  fs.writeFileSync(path.join(docs, 'price-diff.md'), md.join('\n') + '\n');
  console.log(`${changes.length} proposed room changes. Review docs/sync-1448h/price-diff.md`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) compare(process.argv[2]);
