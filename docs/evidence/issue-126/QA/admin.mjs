import { seedRevisionPasswordAccount } from "./source/scripts/helpers/local-password-fixture.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
const run = JSON.parse(readFileSync("run.json"));
if (
  run.url !== "http://127.0.0.1:15082" ||
  run.sourceDir !== process.cwd() + "/source" ||
  run.owner !== "quotation-revisions-59"
)
  throw Error();
const account = {
  email: randomUUID() + "@example.invalid",
  password: randomUUID(),
};
const id = await seedRevisionPasswordAccount(run, {
  ...account,
  fullName: "QA Administrator",
  branch: "Disposable",
});
execFileSync(
  "node_modules/.bin/convex",
  ["env", "set", "MKM_ACCOUNT_ADMIN_USER_IDS", id],
  {
    cwd: run.sourceDir,
    env: Object.fromEntries(
      Object.entries(process.env).filter(([k]) => !k.startsWith("CONVEX_")),
    ),
  },
);
writeFileSync("admin.json", JSON.stringify(account), { mode: 0o600 });
