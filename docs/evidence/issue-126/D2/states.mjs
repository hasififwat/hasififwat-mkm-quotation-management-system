import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
const run = JSON.parse(await readFile("run.json"));
assert.equal(run.owner, "quotation-revisions-59");
assert.equal(run.sourceDir, join(process.cwd(), "source"));
assert.equal(run.url, "http://127.0.0.1:14952");
assert.equal(process.cwd(), process.env.REVISION_UI_RUN_DIR);
const control = "source/scripts/revision-ui/control-fixture.mjs";
const original = await readFile(control, "utf8");
const states = `
export const reviewCases = internalMutation({args:{id:v.id("quotations")},handler:async(ctx,{id})=>{
  const {_id,_creationTime,family_id,package_snapshot,flight_snapshot,...row} = (await ctx.db.get(id))!;
  const clone = (sequence_num:number) => ctx.db.insert("quotations",{...row,sequence_num,notes:""});
  const missing = await clone(9001);
  await ctx.db.delete(missing);
  const legacy = await clone(9002);
  const empty = await clone(9003);
  const family = await ctx.db.insert("quotation_families",{hijri_year:row.hijri_year,sequence_num:9003,current_revision_id:empty,archived:false});
  await ctx.db.patch(empty,{family_id:family});
  return {missing,legacy,empty};
}});
`;
const modified = original
  .replace("export const enable=", states + "export const enable=")
  .replace(
    "console.log('Installed fixture-only internal controls in disposable source.');",
    'const {standalone}=JSON.parse(await readFile("ids.json")); await writeFile("cases.json",JSON.stringify(await client.mutation("issue59Fixture:reviewCases",{id:standalone})));',
  );
try {
  await writeFile(control, modified);
  execFileSync(process.execPath, [control, "install"], { stdio: "inherit" });
} finally {
  await writeFile(control, original);
}
