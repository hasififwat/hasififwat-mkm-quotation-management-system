import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { anyApi, getFunctionName } from "convex/server";
import { ConvexError } from "convex/values";
import Papa from "papaparse";
import ts from "typescript";
import { create, flights, form, load, packages, state } from "./helpers/submission-fixtures.mjs";

function clientModule(filename, modules = {}, globals = {}) {
  const states = [];
  let cursor = 0;
  const Fragment = Symbol("Fragment");
  const jsx = (type, props) => ({ type, props });
  const react = {
    Fragment,
    useState(initial) {
      const index = cursor++;
      if (!(index in states)) states[index] = initial;
      return [states[index], value => {
        states[index] = typeof value === "function" ? value(states[index]) : value;
      }];
    },
    useCallback: callback => callback,
    useEffect() {},
    useMemo: calculate => calculate(),
    useRef: current => ({ current }),
  };
  const imports = {
    react,
    "react/jsx-runtime": { Fragment, jsx, jsxs: jsx },
    "convex/_generated/api": { api: anyApi },
    "convex/values": { ConvexError },
    ...modules,
  };
  const exports = {};
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });
  runInNewContext(outputText, {
    exports, File, console, ...globals,
    require(id) {
      if (Object.hasOwn(imports, id)) return imports[id];
      if (id.startsWith("~/")) {
        const localFile = path.resolve("src", id.slice(2) + ".ts");
        if (!id.startsWith("~/components/ui/")) return load(localFile);
      }
      if (id.startsWith("@/components/ui/") || id.startsWith("~/components/ui/") || id === "lucide-react") {
        return new Proxy({ useComboboxAnchor: () => ({}) }, {
          get: (components, name) => components[name] ?? name,
        });
      }
      throw new Error(`Unexpected client import ${id}`);
    },
  }, { filename });
  return {
    states,
    render(props) {
      cursor = 0;
      return (exports.default ?? exports.useExtractPackage)(props);
    },
  };
}

function* elements(value) {
  if (Array.isArray(value)) {
    for (const child of value) yield* elements(child);
  } else if (value && typeof value === "object" && value.props) {
    yield value;
    yield* elements(typeof value.type === "function" ? value.type(value.props) : value.props.children);
  }
}

function directText(children) {
  return [children].flat()
    .filter(child => typeof child === "string" || typeof child === "number")
    .join("");
}

function button(view, label) {
  const action = Array.from(elements(view.render())).find(node =>
    node.type === "Button" && directText(node.props.children) === label);
  assert.ok(action, `Expected button "${label}"`);
  assert.ok(!action.props.disabled, `Expected button "${label}" to be enabled`);
  return action.props.onClick;
}

test("hotel backfill retains a saved type and inserts each missing type only once", async () => {
  const s = state();
  const packageId = await create(s, form());
  const existingHotel = structuredClone(s.tables.package_hotels[0]);
  assert.equal(typeof existingHotel.package_id, "string");
  await s.ctx.db.insert("hotel_templates", { hotel_type: "makkah", name: "Template Makkah", enabled: true, placeholder: "" });
  await s.ctx.db.insert("hotel_templates", { hotel_type: "MADINAH", name: "Template Madinah", enabled: true, placeholder: "" });

  const backfill = () => packages.backfillMissingHotelsFromTemplates._handler(s.ctx, {});
  assert.equal((await backfill()).insertedCount, 1);
  assert.deepEqual(s.tables.package_hotels[0], existingHotel);
  assert.equal(s.tables.package_hotels[1].package_id, packageId);
  assert.equal(s.tables.package_hotels[1].hotel_type, "MADINAH");
  const afterFirstRun = structuredClone(s.tables.package_hotels);
  assert.equal((await backfill()).insertedCount, 0);
  assert.deepEqual(s.tables.package_hotels, afterFirstRun);
});

test("schedule import preserves file matches but creates and updates by target year", async () => {
  const s = state();
  for (const [name, season, year] of [
    ["MENARA JAM", "PS - DEC", "2027/2028"],
    ["MAWADDAH", "PS - DEC", "2026/2027"],
    ["MAWADDAH", "MS - NOV", "2027/2028"],
  ]) {
    await s.ctx.db.insert("packages", { name, season, year });
  }
  let parsing;
  const requests = [];
  const view = clientModule("src/hooks/useExtractPackage.tsx", {
    "convex/react": {
      useConvex: () => ({
        query: (reference, args) => {
          requests.push([getFunctionName(reference), structuredClone(args)]);
          return packages.checkExistingPackagesForYear._handler(s.ctx, args);
        },
      }),
    },
    papaparse: {
      parse(file, { complete, ...options }) {
        parsing = file.text().then(text => complete(Papa.parse(text, options)));
      },
    },
  });
  const csv = [
    "Month,Season,Package,Departure,Return,Departure Sector,Return Sector,Code",
    "JAN,PS - DEC,UMJ,1-Jan-2028,12-Jan-2028,KUL-JED,JED-KUL,MH",
    "JAN,MS - NOV,UMJ,1-Jan-2028,12-Jan-2028,KUL-JED,JED-KUL,MH",
    "JAN,PS - DEC,MAWADDAH,2-Jan-2028,13-Jan-2028,KUL-JED,JED-KUL,MH",
  ].join("\n");
  view.render().handleFileUpload(new File([csv], "MFF 2027-2028.csv"));
  await parsing;

  const groups = Array.from(view.render().packageData);
  assert.deepEqual(groups.map(group => [group.name, group.season, group.already_exists]), [
    ["MENARA JAM", "PS - DEC", true], ["MENARA JAM", "MS - NOV", false], ["MAWADDAH", "PS - DEC", false],
  ]);
  assert.deepEqual(requests, ["2027/2028", "2026/2027"].map(year => [
    "packages:checkExistingPackagesForYear",
    { year, packages: groups.map(({ name, season }) => ({ name, season })) },
  ]));
  const [sourceOnly, targetOnly] = s.tables.packages;
  assert.deepEqual(groups.map(group => group.targetPackageId), [null, null, targetOnly._id]);
  const selected = [groups[0], groups[2]].map(({name, season, flights, targetPackageId}) => ({
    name, season, flights, expectedPackageId: targetPackageId,
  }));
  assert(selected.every(group => group.flights[0].year_key === "2027/2028"));
  const result = await packages.createPackageWithFlight._handler(s.ctx, {
    payload: { year: "2026/2027", packages: selected },
  });
  assert.equal(result.createdCount, 1);
  assert.equal(result.updatedCount, 1);
  assert.equal(result.packages[1].packageId, targetOnly._id);
  assert.notEqual(result.packages[0].packageId, sourceOnly._id);
  assert.equal(s.tables.packages.at(-1).year, "2026/2027");
  assert.deepEqual(s.tables.package_flights.map(row => row.package_id), Array.from(result.packages, row => row.packageId));
});

test("failed target lookup and superseded schedule reads cannot expose selectable groups", async () => {
  const pending = [];
  const view = clientModule("src/hooks/useExtractPackage.tsx", {
    "convex/react": { useConvex: () => ({
      query: (_, { year }) => year === "2026/2027"
        ? new Promise((resolve, reject) => pending.push({ resolve, reject })) : Promise.resolve([]),
    }) },
    papaparse: {
      parse(file, { complete }) {
        const done = complete({ data: [{ month: "JAN", season: "Peak", package: file.name, departure: "1-Jan-2027", return: "8-Jan-2027" }] });
        pending.at(-1).done = done;
      },
    },
  });
  const upload = view.render().handleFileUpload;
  upload(new File([], "old-2025-2026.csv"));
  upload(new File([], "new-2026-2027.csv"));
  assert.equal(view.render().packageData, null);
  assert.equal(pending.length, 2);
  pending[1].reject(new Error("Target lookup failed"));
  await pending[1].done;
  pending[0].resolve([]);
  await pending[0].done;
  assert.equal(view.render().packageData, null);
  assert.match(view.render().uploadError, /Could not check/);
  upload(new File([], "retry-2026-2027.csv"));
  pending[2].resolve([]);
  await pending[2].done;
  assert.equal(view.render().uploadError, null);
  assert.equal(view.render().packageData[0].targetPackageId, null);
});

for (const change of ["appeared", "disappeared", "replaced"]) {
  test(`schedule target ${change} after review rejects every group before writing`, async () => {
    const s = state();
    const year = "2026/2027";
    const target = { name: "Target", season: "Peak", year };
    const expectedPackageId = change === "appeared" ? null : await s.ctx.db.insert("packages", target);
    if (expectedPackageId) await s.ctx.db.delete(expectedPackageId);
    if (change !== "disappeared") await s.ctx.db.insert("packages", target);
    const before = structuredClone(s.tables);
    s.operations.length = 0;
    await assert.rejects(packages.createPackageWithFlight._handler(s.ctx, { payload: { year, packages: [
      { name: "Other", expectedPackageId: null, flights: [] },
      { name: target.name, season: target.season, expectedPackageId, flights: [] },
    ] } }), error => error.data?.code === "SCHEDULE_TARGET_CHANGED");
    assert.deepEqual(s.tables, before);
    assert(!s.operations.some(([op]) => ["insert", "patch", "delete"].includes(op)));
  });
}

test("package preview and clipboard use the same occupancy for sync codes and manual room names", () => {
  const rooms = [
    ["Family Suite", 1900], ["SGL", 1100], ["Single", 1150], ["DBL", 1200], ["Double", 1250],
    ["TPL", 1300], ["Triple", 1350], ["QDP", 1400], ["Quad", 1450],
  ].map(([room_type, price], index) => ({ _id: String(index), room_type, price, enabled: true }));
  rooms.push({ _id: "disabled", room_type: "Quad", price: 9900, enabled: false });
  const flight = {
    _id: "flight", month: "JAN", departure_date: "2027-01-01", return_date: "2027-01-12",
    departure_sector: "KULJED", return_sector: "JEDKUL",
  };
  const props = { pkg: { name: "MENARA JAM", duration: "12 days", rooms, flights: [flight] }, open: true };
  const copied = [];
  const view = clientModule("src/features/packages/PackagePreviewModal.tsx", {
    "~/hooks/use-mobile": { useIsMobile: () => false },
  }, {
    navigator: { clipboard: { writeText: text => copied.push(text) } },
  });
  const render = () => view.render(props);
  const initial = Array.from(elements(render()));
  initial.find(node => node.type === "Combobox").props.onValueChange([flight._id]);

  const roomLine = /^Bilik /;
  const displayLines = Array.from(elements(render()), node => node.props.children)
    .filter(line => typeof line === "string" && roomLine.test(line));
  button({ render }, "Copy Preview")();
  const expected = [
    "Bilik 4 : RM 1,400", "Bilik 4 : RM 1,450", "Bilik 3 : RM 1,300", "Bilik 3 : RM 1,350",
    "Bilik 2 : RM 1,200", "Bilik 2 : RM 1,250", "Bilik 1 : RM 1,100", "Bilik 1 : RM 1,150",
    "Bilik Family Suite : RM 1,900",
  ];
  assert.deepEqual(displayLines.map(line => line.replaceAll("\u00a0", " ")), expected);
  assert.equal(copied.length, 1);
  assert.deepEqual(copied[0].split("\n").filter(line => roomLine.test(line)).map(line => line.replaceAll("\u00a0", " ")), expected);
});

function csvRow(width, cells) {
  return Object.assign(Array(width).fill(""), cells).join(",");
}

for (const kind of ["package", "flight"]) {
  test(`${kind}-only promotion can be reviewed and applied from the sync page`, async () => {
    const s = state();
    const packageId = await create(s, form());
    const flightId = s.tables.package_flights[0]._id;
    await s.ctx.db.patch(packageId, { name: "MENARA JAM", season: "PS - DEC", source: kind === "package" ? "manual" : "sync" });
    await s.ctx.db.patch(flightId, { source: "manual" });
    const queries = {
      "packages:listWithHotelsAndMeals": await packages.listWithHotelsAndMeals._handler(s.ctx, {}),
      "packageFlights:listAll": await flights.listAll._handler(s.ctx, {}),
    };
    const target = kind === "package" ? packageId : flightId;
    const [mutationName, mutation] = kind === "package"
      ? ["packages:promotePackageToSync", packages.promotePackageToSync]
      : ["packageFlights:promoteToSync", flights.promoteToSync];
    const calls = [];
    const batch = Promise.withResolvers();
    const view = clientModule("src/app/(protected)/packages/sync/page.tsx", {
      "convex/react": {
        useQuery: reference => queries[getFunctionName(reference)],
        useMutation: reference => async args => {
          calls.push([getFunctionName(reference), structuredClone(args)]);
          assert.equal(getFunctionName(reference), mutationName);
          await batch.promise;
          return mutation._handler(s.ctx, args);
        },
      },
    }, {
      FileReader: class {
        readAsText(file) {
          file.text().then(result => this.onload({ target: { result } }), this.onerror);
        }
      },
    });

    const upload = (label, content) => {
      const zone = Array.from(elements(view.render())).find(node => node.props.label === label);
      assert.ok(zone, `Expected upload for ${label}`);
      return zone.props.onFile(new File([content], "fixture.csv"));
    };
    await upload("Master Price List CSV", [
      csvRow(33, { 1: "FINAL", 2: "SUPER PEAK SEASON" }),
      csvRow(33, { 2: "MENARA JAM", 5: "1200", 13: "12 days" }),
    ].join("\n"));
    if (kind === "flight") {
      const flight = csvRow(36, {
        1: "MH", 8: "MH123", 9: "1-Jan-2027", 11: "KUL-JED",
        14: "MH124", 15: "12-Jan-2027", 17: "JED-KUL", 35: "UMJ",
      });
      await upload("MFF Flight Schedule CSV", [...Array(10).fill(""), flight].join("\n"));
    }

    button(view, "Parse & Continue →")();
    button(view, "Looks correct — Continue →")();
    button(view, "Continue to Review →")();
    const review = Array.from(elements(view.render()));
    const label = kind === "package" ? "Packages to classify as sync" : "Flights to classify as sync";
    assert.ok(review.some(node => directText(node.props.children) === "Review 1 change"));
    assert.ok(review.some(node => node.props.children === label));
    const apply = button(view, "Apply 1 change")();
    try {
      assert.deepEqual(calls, [[mutationName, { ids: [target] }]]);
      assert.ok(Array.from(elements(view.render())).some(node => directText(node.props.children) === "0 / 1"));
    } finally {
      batch.resolve();
      await apply;
    }

    assert.ok(Array.from(elements(view.render())).some(node => directText(node.props.children) === "Sync complete"));
    assert.ok(view.states.some(value => value?.phase === "done" && value.done === 1 && value.total === 1));
    assert.equal(s.tables.packages[0].source, "sync");
    assert.equal(s.tables.package_flights[0].source, kind === "flight" ? "sync" : "manual");
  });
}
