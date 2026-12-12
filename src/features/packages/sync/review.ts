import { packageSyncKey } from "../../../domain/package-sync-intent";
import {
  buildSyncPlan,
  EXCLUDED_FROM_SYNC,
  parseMffCsv,
  parsePriceListCsv,
  SYNC_YEAR,
  type ExistingPackage,
} from "./parsers";
import type { DbFlight } from "./types";

export function prepareSync(
  prices: string | null,
  schedule: string | null,
  packages: ExistingPackage[],
  flights: DbFlight[],
  scopes: string[],
) {
  const errors: string[] = [];
  const mapping = prices === null ? null : parsePriceListCsv(prices, packages, errors);
  if (mapping?.length === 0)
    errors.push("No supported prices found. Check the Master Price List and its season headings.");
  const mff = schedule === null ? null : parseMffCsv(schedule, mapping, packages, flights, scopes);
  const plan = buildSyncPlan(mapping ?? [], mff?.rows ?? [], packages);
  const kept: string[] = [];
  const skipped = mff?.diagnostics.map((d) => `${d.row ? "Row " + d.row : "Schedule"} · ${d.message}`) ?? [];
  const targets = new Map<string, ExistingPackage[]>();
  for (const pkg of packages) {
    const key = packageSyncKey(pkg.name, pkg.season ?? "");
    targets.set(key, [...(targets.get(key) ?? []), pkg]);
  }
  function target(name: string, season: string) {
    const matches = targets.get(packageSyncKey(name, season)) ?? [];
    if (matches.length > 1)
      errors.push(`${name} · ${season} matches multiple saved packages. Resolve the duplicates first.`);
    const pkg = matches[0];
    if (pkg && pkg.year !== SYNC_YEAR)
      errors.push(`${name} · ${season} belongs to ${pkg.year || "an unknown year"}. Check the target year.`);
    return pkg;
  }

  for (const row of mapping ?? []) {
    const label = `${row.canonical_name} · ${row.season_code}`;
    if (EXCLUDED_FROM_SYNC.has(row.canonical_name.toUpperCase())) {
      kept.push(`${label} · Excluded from price sync.`);
      continue;
    }
    const pkg = target(row.canonical_name, row.season_code);
    if (pkg && pkg._id !== row.db_id) errors.push(`${label} · Check the saved season spelling.`);
    if (pkg?.source === "unsync")
      kept.push(`${label} · Manually edited package. Prices and hotels stay saved.`);
    else
      for (const room of pkg?.rooms ?? []) {
        if (!room.enabled) kept.push(`${label} · Disabled ${room.room_type} stays at RM ${room.price}.`);
      }
  }

  const savedDates = new Set<string>();
  const duplicates = new Set<string>();
  const seen = new Set<string>();
  const dateKey = (id: string, dep: string, ret: string) => JSON.stringify([id, dep, ret]);
  for (const f of flights) {
    const key = dateKey(f.package_id, f.departure_date, f.return_date);
    if (savedDates.has(key)) duplicates.add(key);
    savedDates.add(key);
  }
  for (const row of mff?.rows ?? []) {
    target(row.package_name, row.season);
    const key = dateKey(row.db_package_id || row.package_name, row.departure_date, row.return_date);
    if (seen.has(key) || duplicates.has(key))
      errors.push(
        `${row.package_name} · ${row.departure_date} to ${row.return_date} has duplicate flights. Check both files and saved departures.`,
      );
    seen.add(key);
  }
  plan.flightsToAdd = plan.flightsToAdd.filter((f) => {
    if (!f.unresolvable) return true;
    skipped.push(
      `Row ${f.row.line} · ${f.package_name} · ${f.season} · ${f.departure_date} has no saved or proposed package.`,
    );
    return false;
  });
  if (skipped.length) plan.flightsToRemove = [];
  const affected = new Set(mff?.rows.map((row) => row.db_package_id));
  for (const scope of mff?.removalScopes ?? [])
    if (scopes.includes(scope.key)) affected.add(scope.package_id);
  const changed = new Set([...plan.flightsToUpdate, ...plan.flightsToRemove].map((f) => f.db_flight_id));
  for (const f of flights) {
    if (!affected.has(f.package_id) || changed.has(f._id)) continue;
    const label = `${f.package_name} · ${f.package_season} · ${f.departure_date}`;
    if (f.source === "manual") kept.push(`${label} · Manual flight details stay saved.`);
    else kept.push(`${label} · Saved flight retained.`);
  }
  plan.errors.push(...new Set(errors));
  const packageIds = [...new Set(plan.flightsToRemove.map((f) => f.row.db_package_id))];
  return { plan, mff, skipped, kept, packageIds, mapping: mapping ?? [] };
}

export function reviewSync(input: ReturnType<typeof prepareSync>, linkedIds: string[]) {
  const kept = [...input.kept];
  const linked = new Set(linkedIds);
  const flightsToRemove = input.plan.flightsToRemove.filter((f) => {
    if (!linked.has(f.db_flight_id)) return true;
    kept.push(
      `${f.package_name} · ${f.season} · ${f.departure_date} is linked to a quotation. Cannot remove.`,
    );
    return false;
  });
  return { ...input, kept, plan: { ...input.plan, flightsToRemove } };
}
