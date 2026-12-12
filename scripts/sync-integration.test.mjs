import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {test} from 'node:test';
import ts from 'typescript';
import {ConvexError} from 'convex/values';
import {load, packages, flights, state, form, create, read, save, transform} from './helpers/submission-fixtures.mjs';

const parsers=load(path.resolve('src/features/packages/sync/parsers.ts'));
const {countSyncPlanWrites}=load(path.resolve('src/features/packages/sync/types.ts'));
const {isPackageReferenceConflict}=load(path.resolve('src/domain/package-reference-conflict.ts'));
const page=ts.createSourceFile('page.tsx',fs.readFileSync('src/app/(protected)/packages/sync/page.tsx','utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
function pageFunction(name,context) {
 let source;
 function visit(node) {if(ts.isFunctionDeclaration(node)&&node.name?.text===name)source=node.getText(page);ts.forEachChild(node,visit);}
 visit(page);assert.ok(source);
 const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 return vm.runInNewContext(`${js}\n${name}`,context);
}
for(const code of ['PACKAGE_SYNC_CONFLICT','FLIGHT_SYNC_CONFLICT','PACKAGE_REFERENCE_CONFLICT'])test(`${code} displays actionable text without request stack`,()=>{
 const message='Review the retained files again before applying.';
 const error=new ConvexError({code,message});
 error.stack='Request ID abc123\nServer stack';
 const format=pageFunction('syncErrorMessage',{ConvexError,isPackageReferenceConflict});
 assert.equal(format(error),message);
 assert.match(format(new Error('Unknown failure')), /Check saved records/);
});
test('stale package with pending flight actions stops before every flight operation',async()=>{
 const s=state();const id=await create(s,form());await s.ctx.db.patch(id,{source:'sync'});
 const baseline=await read(s,id);
 const row={canonical_name:'Fixture Package',season_code:'MS - NOV',season_start:'2026-11-01',duration:'12 days'};
 const plan={errors:[],packagesToCreate:[],packagesToUpdate:[{db_id:id,db_name:'Fixture Package',expected_edit_token:baseline.editToken,row,transport:'CSV overwrite',hotels:[],rooms:[]}],packagesToPromote:[id],flightsToAdd:[{}],flightsToUpdate:[{}],flightsToRemove:[{}],flightsToPromote:['pending']};
 await s.ctx.db.patch(s.tables.package_rooms[0]._id,{price:4321});
 const before=structuredClone(s.tables);const calls=[];let result;
 const context={plan,totalChanges:countSyncPlanWrites(plan),setResult:v=>result=v,setProgress:()=>{},syncErrorMessage:e=>e.data?.message??String(e),syncPackage:args=>packages.syncPackageFromCsv._handler(s.ctx,args)};
 for(const name of ['promotePackageToSync','addFlight','updateFlight','deleteFlight','promoteToSync'])context[name]=()=>calls.push(name);
 await pageFunction('handleApply',context)();
 assert.deepEqual(calls,[]);assert.deepEqual(s.tables,before);
 assert.equal(result.flightsAdded,0);assert.equal(result.flightsUpdated,0);assert.equal(result.flightsRemoved,0);assert.equal(result.errors.length,1);
 assert.match(result.errors[0],/Review the retained files again/);
});
const {prepareSync, reviewSync} = load(path.resolve('src/features/packages/sync/review.ts'));
const priceFile = (name, season = 'SUPER PEAK SEASON', price = '2500') => [
  csvRow(33, {1:'FINAL', 2:season}), csvRow(33, {2:name, 5:price, 13:'12 days'}),
].join('\n');

test('review freezes scoped removals and excludes linked departures from apply', async () => {
  const {s,packageId} = await scheduleFixture();
  const saved = await packages.listWithHotelsAndMeals._handler(s.ctx, {});
  const rows = await flights.listAll._handler(s.ctx, {});
  const input = [priceFile('MENARA JAM'), scheduleCsv('UMJ',3), saved, rows];
  const initial = prepareSync(...input, []);
  const scopes = [initial.mff.removalScopes[0].key];
  const approved = prepareSync(...input, scopes);
  const frozen = reviewSync(approved, []);
  scopes.length = 0;
  assert.equal(prepareSync(...input, scopes).plan.flightsToRemove.length, 0);
  assert.equal(frozen.plan.flightsToRemove.length, 1);
  const linked = rows.find(f => f.package_id === packageId);
  assert.equal(frozen.plan.flightsToRemove[0].row.removalToken, linked.editToken);
  const protectedReview = reviewSync(approved, [linked._id]);
  assert.equal(protectedReview.plan.flightsToRemove.length, 0);
  assert.match(protectedReview.kept.join(' '), /linked to a quotation/);
  assert.equal(frozen.plan.flightsToRemove.length, 1);
});

test('price-only review uses the schedule year across January and rejects conflicting segments and headings', () => {
  const feb = priceFile('MENARA JAM', 'RAMADHAN SEASON');
  const review = prices => prepareSync(prices, null, [], [], []).plan;
  assert.equal(review(feb).packagesToCreate[0].year,'2026/2027');
  assert.equal(review(feb).packagesToCreate[0].season,'RS - FEB');
  assert.match(review(feb+'\n'+priceFile('MENARA JAM','RAMADHAN SEASON','2700')).errors.join(' '), /Duplicate package/);
  const unknown = review(feb+'\n'+priceFile('OTHER','UNKNOWN'));
  assert.equal(unknown.packagesToCreate.length, 1);
  assert.match(unknown.errors.join(' '), /Unsupported season/);
  assert.match(review(priceFile('OTHER','MID SEASON','12bad')).errors.join(' '), /Check the price/);
});

test('flight-only review skips unmatched departures and blocks ambiguous and wrong-year matches', () => {
  const target = {_id:'id',name:'MENARA JAM', season:'PS - DEC',year:'2026/2027'};
  const preview = saved => prepareSync(null, scheduleCsv('UMJ',3),saved,[],[]);
  assert.equal(preview([target]).plan.flightsToAdd.length, 1);
  assert.equal(preview([target]).mff.removalScopes.length, 0);
  assert.equal(preview([]).plan.flightsToAdd.length, 0);
  assert.match(preview([]).skipped[0], /Row 11/);
  assert.match(preview([{...target,year:'2025/2026'}]).plan.errors[0], /target year/);
  assert.match(preview([target,{...target,_id:'other'}]).plan.errors[0], /multiple saved/);
  const text = scheduleCsv('UMJ',3);
  assert.match(prepareSync(null,text+'\n'+text.split('\n').at(-1),[target],[],[]).plan.errors[0],/duplicate flights/);
});

function csvRow(width, cells) {
  return Object.assign(Array(width).fill(''), cells).join(',');
}

function scheduleCsv(alias, day, sector = 'KUL-JED') {
  const flight = csvRow(36, {1:'MH', 8:'MH123', 9:`${day}-Jan-2027`, 11:sector, 14:'MH124', 15:'12-Jan-2027', 17:'JED-KUL', 35:alias});
  return [...Array(10).fill(''), flight].join('\n');
}

async function scheduleFixture() {
  const s = state();
  for (const name of ['MENARA JAM', 'MAWADDAH']) {
    const id = await create(s, form());
    await s.ctx.db.patch(id, {name, season:'PS - DEC', source:'sync'});
    const original = s.tables.package_flights.find(flight => flight.package_id === id);
    await s.ctx.db.patch(original._id, {source:'sync', flight:parsers.airlineName('MH')});
  }
  const [packageId, otherPackageId] = s.tables.packages.map(pkg => pkg._id);
  const priceList = [
    csvRow(33, {1:'FINAL', 2:'SUPER PEAK SEASON'}),
    ...s.tables.packages.map(pkg => csvRow(33, {2:pkg.name, 5:'1200', 13:'12 days'})),
  ].join('\n');

  async function review(text) {
    const existingPackages = await packages.listWithHotelsAndMeals._handler(s.ctx, {});
    const dbFlights = await flights.listAll._handler(s.ctx, {});
    const mappingRows = parsers.parsePriceListCsv(priceList, existingPackages);
    const parsed = parsers.parseMffCsv(text, mappingRows, existingPackages, dbFlights);
    assert.equal(parsed.diagnostics.length, 0);
    const approvedScopes = parsed.removalScopes.map(scope => scope.key);
    const approved = parsers.parseMffCsv(text, mappingRows, existingPackages, dbFlights, approvedScopes);
    return parsers.buildSyncPlan(mappingRows, approved.rows, existingPackages);
  }

  async function apply(plan, failedWrite) {
    let result;
    const ctx = {...s.ctx, db:{...s.ctx.db,
      async insert(table, row) {
        if (failedWrite === 'add' && table === 'package_flights' && row.package_id === packageId) {
          throw new Error('Injected flight write failure');
        }
        return s.ctx.db.insert(table, row);
      },
      async patch(id, row) {
        if (failedWrite === 'update' && row.departure_date === '2027-01-03') {
          throw new Error('Injected flight write failure');
        }
        return s.ctx.db.patch(id, row);
      },
    }};
    await pageFunction('handleApply', {
      plan,
      totalChanges: countSyncPlanWrites(plan),
      setResult: value => { result = value; },
      setProgress: () => {},
      syncErrorMessage: pageFunction('syncErrorMessage', {ConvexError, isPackageReferenceConflict}),
      airlineName: parsers.airlineName,
      syncPackage: args => packages.syncPackageFromCsv._handler(ctx, args),
      promotePackageToSync: args => packages.promotePackageToSync._handler(ctx, args),
      addFlight: args => flights.addFlight._handler(ctx, args),
      updateFlight: args => flights.updateFlight._handler(ctx, args),
      deleteFlight: args => flights.deleteFlight._handler(ctx, args),
      promoteToSync: args => flights.promoteToSync._handler(ctx, args),
    })();
    return result;
  }

  function departures(id) {
    return s.tables.package_flights.filter(flight => flight.package_id === id).map(flight => flight.departure_date);
  }

  return {s, packageId, otherPackageId, review, apply, departures};
}

for (const failedWrite of ['add', 'update']) {
  test(`failed flight ${failedWrite} preserves the original and allows removals for other packages`, async () => {
    const {s, packageId, otherPackageId, review, apply, departures} = await scheduleFixture();
    if (failedWrite === 'update') {
      const [original] = s.tables.package_flights;
      await flights.addFlight._handler(s.ctx, {
        package_id:packageId, month:'JAN', dep_flight:original.flight, departure_date:'2027-01-03',
        return_date:original.return_date, departure_sector:'KUL-MED', return_sector:original.return_sector,
        source:'sync',
      });
    }
    const csv = scheduleCsv('UMJ', 3);
    const plan = await review(csv);
    assert.equal(plan.flightsToAdd.length, failedWrite === 'add' ? 1 : 0);
    assert.equal(plan.flightsToUpdate.length, failedWrite === 'update' ? 1 : 0);
    assert.equal(plan.flightsToRemove.length, 2);

    const result = await apply(plan, failedWrite);
    const expected = failedWrite === 'add' ? ['2027-01-01'] : ['2027-01-01', '2027-01-03'];
    assert.deepEqual(departures(packageId), expected, 'the original January 1 flight must still be saved');
    assert.deepEqual(departures(otherPackageId), []);
    assert.equal(result.flightsAdded + result.flightsUpdated, 0);
    assert.equal(result.flightsRemoved, 1);
    assert.equal(result.errors.length, 2);
    assert.match(result.errors[0], /flight MENARA JAM 2027-01-03: Could not confirm this change/);
    assert.match(result.errors[1], /Skipped removal.*MENARA JAM.*2027-01-01.*failed/i);

    const retry = await review(csv);
    assert.equal(retry.flightsToAdd.length + retry.flightsToUpdate.length, 1);
    assert.equal(retry.flightsToRemove.length, 1);
    const retried = await apply(retry);
    assert.equal(retried.errors.length, 0);
    assert.equal(retried.flightsAdded + retried.flightsUpdated, 1);
    assert.equal(retried.flightsRemoved, 1);
    assert.deepEqual(departures(packageId), ['2027-01-03']);
  });
}

test('a stale CSV flight review preserves the manual edit and skips removals until a fresh review', async () => {
  const {s, packageId, otherPackageId, review, apply, departures} = await scheduleFixture();
  const flightId = await flights.addFlight._handler(s.ctx, {
    package_id: packageId, month: 'JAN', dep_flight: parsers.airlineName('MH'), departure_date: '2027-01-03',
    return_date: '2027-01-12', departure_sector: 'KUL-MED', return_sector: 'JED-KUL', source: 'sync',
  });
  const csv = scheduleCsv('UMJ', 3);
  const reviewed = await review(csv);
  assert.equal(reviewed.flightsToUpdate.length, 1);
  assert.equal(reviewed.flightsToRemove.length, 2);

  const editor = transform(await read(s, packageId));
  editor.flights.find(flight => flight._id === flightId).sector_departure = 'KUL-RUH';
  await save(s, editor);
  const savedSector = async () => (await read(s, packageId)).flights.find(flight => flight._id === flightId).departure_sector;
  assert.equal(await savedSector(), 'KUL-RUH');

  const stale = await apply(reviewed);
  assert.equal(await savedSector(), 'KUL-RUH', 'stale Apply must preserve the manually saved sector');
  assert.equal(stale.flightsUpdated, 0);
  assert.equal(stale.flightsRemoved, 1);
  assert.match(stale.errors[0], /flight changed.*review the retained files/i);
  assert.match(stale.errors[1], /Skipped removal.*MENARA JAM.*2027-01-01/i);
  assert.deepEqual(departures(packageId), ['2027-01-01', '2027-01-03']);
  assert.deepEqual(departures(otherPackageId), []);

  const fresh = await apply(await review(csv));
  assert.deepEqual(Array.from(fresh.errors), []);
  assert.equal(fresh.flightsUpdated, 1);
  assert.equal(fresh.flightsRemoved, 1);
  assert.equal(await savedSector(), 'KUL-JED');
  assert.deepEqual(departures(packageId), ['2027-01-03']);
});

test('an approved removal-only import can remove the last departure', async () => {
  const {packageId, otherPackageId, review, apply, departures} = await scheduleFixture();
  const plan = await review(scheduleCsv('MAWADDAH', 1));
  assert.equal(plan.flightsToAdd.length + plan.flightsToUpdate.length, 0);
  assert.equal(plan.flightsToRemove.length, 1);

  const result = await apply(plan);
  assert.equal(result.errors.length, 0);
  assert.equal(result.flightsRemoved, 1);
  assert.deepEqual(departures(packageId), []);
  assert.deepEqual(departures(otherPackageId), ['2027-01-01']);
});

test('an intervening flight add or package year change prevents a stale replacement', async () => {
  for (const conflict of ['departure', 'year']) {
    const {s, packageId, review, apply, departures} = await scheduleFixture();
    const plan = await review(scheduleCsv('UMJ', 3));
    if (conflict === 'year') await s.ctx.db.patch(packageId, {year:'2025/2026'});
    else await flights.addFlight._handler(s.ctx, {
      package_id:packageId, month:'JAN', departure_date:'2027-01-03', return_date:'2027-01-12',
      departure_sector:'MANUAL', return_sector:'JED-KUL',
    });
    const before = departures(packageId);
    const result = await apply(plan);
    assert.equal(result.flightsAdded, 0);
    assert.match(result.errors[0], /departures changed/);
    assert.match(result.errors[1], /Skipped removal/);
    assert.deepEqual(departures(packageId), before);
  }
});
