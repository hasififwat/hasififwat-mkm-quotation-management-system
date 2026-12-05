import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {load,state,create,form,reviewedQuote,quotations} from './helpers/submission-fixtures.mjs';
const revisions=load(path.resolve('convex/quotationRevisionSaves.ts'));
const migration=load(path.resolve('convex/quotationFamilyMigration.ts'));
const plain=value=>JSON.parse(JSON.stringify(value));

const registeredCommand = JSON.parse(revisions.save.exportArgs()).value.command.fieldType;
function registeredIntentModes(operation, intent) {
  assert.equal(registeredCommand.type, 'union');
  const branch = registeredCommand.value.find(({value}) => value.operation.fieldType.value === operation);
  assert.equal(branch.value.operation.fieldType.type, 'literal');
  const validator = branch.value[intent].fieldType;
  const alternatives = validator.type === 'union' ? validator.value : [validator];
  return alternatives.map(alternative => {
    assert.equal(alternative.type, 'object');
    const mode = alternative.value.mode;
    assert.equal(mode.optional, false);
    assert.equal(mode.fieldType.type, 'literal');
    return mode.fieldType.value;
  });
}

for (const intent of ['client', 'selection', 'extras']) {
  test(`the registered save validator rejects retain for create ${intent} and accepts it for append`, () => {
    assert.deepEqual(registeredIntentModes('create', intent), ['replace']);
    assert.deepEqual(registeredIntentModes('append', intent).sort(), ['replace', 'retain']);
  });
}

async function fixture(historicalDeparture) {
  const s=state();const pkg=await create(s,form());
  const payload=await reviewedQuote(s,pkg,s.tables.package_flights[0]._id);
  const zero=await quotations.create._handler(s.ctx,{payload});
  if (historicalDeparture !== undefined) s.tables.quotations[0].flight_snapshot.departure_date = historicalDeparture;
  await migration.freeze._handler(s.ctx,{acknowledgement:'Reviewed cutover write freeze'});
  await migration.backfill._handler(s.ctx,{expectedCursor:null,limit:50,dryRun:false});
  s.tables.quotation_revision_release.push({_id:'release',key:'revision-v1',enabled:true});
  return {s,zero,command:{operation:'append',request_key:randomUUID(),family_id:s.tables.quotation_families[0]._id,source_revision_id:zero.id,expected_current_id:zero.id,pic_name:'Fixture',branch:'Fixture',notes:'',client:{mode:'retain'},selection:{mode:'retain'},extras:{mode:'retain'}}};
}
test('appending with unreadable migrated travel dates preserves the flight and queues a PDF with a verification notice', async () => {
  const {s, command} = await fixture('01/01/2027');
  const source = plain(s.tables.quotations[0]);
  command.notes = 'Note-only edit';

  const saved = await revisions.save._handler(s.ctx, {command});
  assert.equal(saved.revision, source.revision + 1);
  assert.deepEqual(plain(await revisions.save._handler(s.ctx, {command})), plain(saved));
  assert.deepEqual(plain(s.tables.quotations[0]), source);
  assert.deepEqual(s.tables.quotations[1].flight_snapshot, source.flight_snapshot);
  assert.deepEqual(JSON.parse(s.tables.quotations[1].frozen_document).flight_snapshot, source.flight_snapshot);
  assert.equal(s.tables.quotation_families[0].current_revision_id, saved.id);

  const artifact = s.tables.quotation_pdf_artifacts.find(row => row.revision_id === saved.id);
  assert.equal(artifact?.state.kind, 'pending');
  const input = JSON.parse(artifact.input_json);
  assert.equal(input.travelDateRange, 'Saved travel dates need verification');
  assert.equal(input.details.selected_flight.flight, source.flight_snapshot.flight);

  const next = await revisions.save._handler(s.ctx, {command: {
    ...command, request_key: randomUUID(), source_revision_id: saved.id, expected_current_id: saved.id,
  }});
  const nextArtifact = s.tables.quotation_pdf_artifacts.find(row => row.revision_id === next.id);
  assert.equal(JSON.parse(nextArtifact.input_json).travelDateRange, input.travelDateRange);
});
test('legacy provenance and unknown snapshot facts survive multiple saved revisions',async()=>{
  const {s,command}=await fixture();delete s.tables.quotations[0].flight_snapshot;
  const one=await revisions.save._handler(s.ctx,{command});
  const two=await revisions.save._handler(s.ctx,{command:{...command,request_key:randomUUID(),source_revision_id:one.id,expected_current_id:one.id}});
  const row=s.tables.quotations.find(q=>q._id===two.id);
  assert.equal(JSON.parse(row.frozen_document).provenance,'legacy_unknown');
  assert.equal(row.flight_snapshot,undefined);assert.equal(row.snapshot_completeness,'unknown');
});
test('retained unavailable rooms permit intentional price edits with source ownership',async()=>{
  const {s,command}=await fixture();const item=s.tables.quotation_items[0];
  s.tables.packages=[];s.tables.package_rooms=[];s.tables.package_flights=[];s.tables.clients=[];
  const before=plain({quotes:s.tables.quotations,items:s.tables.quotation_items});
  const next=await revisions.save._handler(s.ctx,{command:{...command,selection:{mode:'retain',rooms:[{source_item_id:item._id,price:10.1,pax:3}]}}});
  assert.equal(s.tables.quotations.find(q=>q._id===next.id).total_amount,30.3);
  assert.deepEqual(plain(s.tables.quotations.slice(0,1)),before.quotes);
  assert.deepEqual(plain(s.tables.quotation_items.filter(i=>i.quotation_id===command.source_revision_id)),before.items);
  await assert.rejects(()=>revisions.save._handler(s.ctx,{command:{...command,request_key:randomUUID(),source_revision_id:next.id,expected_current_id:next.id,selection:{mode:'retain',rooms:[{source_item_id:item._id,price:10,pax:1}]}}}),/Room does not belong/);
});
test('inactive gate and frozen legacy contracts write nothing',async()=>{
  const {s,command}=await fixture();s.tables.quotation_revision_release=[];
  const before=plain(s.tables);
  await assert.rejects(()=>revisions.save._handler(s.ctx,{command}),/inactive/);
  await assert.rejects(()=>quotations.update._handler(s.ctx,{payload:{id:command.source_revision_id}}),/frozen/);
  assert.deepEqual(plain(s.tables),before);
});
test('saved status survives while new revision starts draft and receipts are actor scoped',async()=>{
  const {s,command}=await fixture();s.tables.quotations[0].status='sent';
  const next=await revisions.save._handler(s.ctx,{command});
  assert.equal(s.tables.quotations[0].status,'sent');
  assert.equal(s.tables.quotations.find(q=>q._id===next.id).status,'draft');
  const before=plain(s.tables);
  s.ctx.auth.getUserIdentity=async()=>({subject:'different-actor'});
  await assert.rejects(()=>revisions.save._handler(s.ctx,{command}),e=>e.data?.code==='QUOTATION_STALE_EDITOR');
  assert.deepEqual(plain(s.tables),before);
});
test('explicit same-ID replacement requires current reviewed context and preserves cross-year base',async()=>{
  const {s,command}=await fixture();const pkg=s.tables.packages[0];
  const flight = s.tables.package_flights[0];
  const selection = {mode:'replace', package_id:pkg._id, flight_id:flight._id, rooms:[{room_type:'Quad',price:123.45,pax:2}]};
  const departure = flight.departure_date;
  flight.departure_date = '01/01/2027';
  const invalid = await reviewedQuote(s, pkg._id, flight._id);
  const beforeInvalid = plain(s.tables);
  await assert.rejects(() => revisions.save._handler(s.ctx, {command:{...command, selection:{...selection, reviewed_context:invalid.reviewed_context}}}), /Choose a valid departure date/);
  assert.deepEqual(plain(s.tables), beforeInvalid);
  flight.departure_date = departure;

  const context = await reviewedQuote(s, pkg._id, flight._id);
  pkg.year='2027/2028';
  const before=plain(s.tables);
  await assert.rejects(()=>revisions.save._handler(s.ctx,{command:{...command,selection:{...selection,reviewed_context:context.reviewed_context}}}),e=>e.data?.code==='QUOTATION_SELECTION_CONFLICT');
  assert.deepEqual(plain(s.tables),before);
  const current=await reviewedQuote(s,pkg._id,s.tables.package_flights[0]._id);
  const next=await revisions.save._handler(s.ctx,{command:{...command,selection:{...selection,reviewed_context:current.reviewed_context}}});
  const row=s.tables.quotations.find(q=>q._id===next.id);
  assert.equal(row.hijri_year,s.tables.quotations[0].hijri_year);
  assert.equal(row.sequence_num,s.tables.quotations[0].sequence_num);
  assert.equal(row.total_amount,246.9);
  const artifact = s.tables.quotation_pdf_artifacts.find(row => row.revision_id === next.id);
  assert.equal(JSON.parse(artifact.input_json).travelDateRange, '01 JAN 2027 - 12 JAN 2027');
});

test('refresh append command retains receipt replay without legacy refresh tokens', async()=>{
  const {s,command}=await fixture(); const pkg=s.tables.packages[0]; const flight=s.tables.package_flights[0];
  const context=await reviewedQuote(s,pkg._id,flight._id);
  const args={quotation_id:command.source_revision_id,command:{...command,selection:{mode:'replace',package_id:pkg._id,flight_id:flight._id,reviewed_context:context.reviewed_context,rooms:[{room_type:'Quad',price:1200,pax:1}]}}};
  const saved=await quotations.refreshSnapshot._handler(s.ctx,args); const before=plain(s.tables);
  assert.deepEqual(plain(await quotations.refreshSnapshot._handler(s.ctx,args)),plain(saved));
  assert.deepEqual(plain(s.tables),before); assert.equal(s.tables.quotations.length,2);
});
