"use client";

import { api } from "convex/_generated/api";
import type { Id } from "convex/_generated/dataModel";
import { useMutation, useQuery } from "convex/react";
import { FileSpreadsheet, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { isPackageReferenceConflict } from "~/domain/package-reference-conflict";
import { airlineName, SYNC_YEAR } from "~/features/packages/sync/parsers";
import { prepareSync, reviewSync } from "~/features/packages/sync/review";
import { countSyncPlanWrites, type ApplyProgress, type ApplyResult } from "~/features/packages/sync/types";

function syncErrorMessage(error: unknown): string {
  if (error && typeof error === "object" && "data" in error) {
    if (isPackageReferenceConflict(error.data)) return error.data.message;
    const data = error.data;
    if (
      data &&
      typeof data === "object" &&
      "code" in data && "message" in data &&
      (data.code === "PACKAGE_SYNC_CONFLICT" || data.code === "FLIGHT_SYNC_CONFLICT") &&
      typeof data.message === "string"
    )
      return data.message;
  }
  return "Could not confirm this change. Check saved records before retrying.";
}

type Upload = { name: string; text: string } | { error: string } | "reading" | null;
type Review = ReturnType<typeof reviewSync>;

function FileField({
  label,
  file,
  onFile,
  clear,
}: {
  label: string;
  file: Upload;
  onFile: (file: File) => Promise<void>;
  clear: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const reading = file === "reading";
  const selected = file && !reading && "name" in file;
  function choose(f?: File) {
    if (reading || !f) return;
    void onFile(f).then(() => action.current?.focus());
  }
  return (
    <div>
      <input
        hidden
        type="file"
        ref={input}
        accept=".csv"
        aria-label={label}
        onChange={(e) => {
          choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        ref={action}
        aria-disabled={reading}
        className="flex w-full items-center gap-3 rounded-lg border border-input p-4 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onClick={() => {
          if (selected) clear();
          else if (!reading) input.current?.click();
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          choose(e.dataTransfer.files[0]);
        }}
      >
        <FileSpreadsheet className="size-5 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium">
            {selected && <span className="sr-only">Remove </span>}
            {label}
          </span>
          <span className="text-muted-foreground">
            {selected ? file.name : reading ? "Reading file…" : "Choose a file or drop it here"}
          </span>
        </span>
        {selected && <X className="size-4 shrink-0" />}
      </button>
      {file && !reading && "error" in file && (
        <p role="alert" className="mt-1 text-destructive">
          {file.error}
        </p>
      )}
      {file && !reading && "error" in file && (
        <Button variant="outline" onClick={clear}>
          Clear file
        </Button>
      )}
    </div>
  );
}

function Messages({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <section className="rounded-lg bg-muted p-4">
      <h3 className="font-semibold">
        {title} ({items.length})
      </h3>
      <ul className="mt-2 list-disc space-y-1 pl-4">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

function Changes({ review }: { review: Review }) {
  const { plan, mapping, mff } = review;
  const promotions = new Set(plan.packagesToPromote);
  return (
    <div className="divide-y *:py-3">
      {plan.packagesToCreate.map((p, i) => (
        <div key={i}>
          <h3 className="font-semibold">
            Create {p.name} · {p.season}
          </h3>
          <p>
            {p.duration} · {p.transport || "No transport listed"}
          </p>
          {p.rooms.map((r) => (
            <p key={r.room_type}>
              {r.room_type} · RM {r.price.toLocaleString("en-MY")}
            </p>
          ))}
          {p.hotels.map((h) => (
            <p key={h.hotel_type}>
              {h.hotel_type} · {h.name || "No hotel"} · {h.meals.join(", ") || "No meals"}
            </p>
          ))}
          {p.clone_from_label && <p>Copy inclusions and exclusions from {p.clone_from_label}.</p>}
        </div>
      ))}
      {plan.packagesToUpdate.map((p, i) => (
        <div key={i}>
          <h3 className="font-semibold">
            Update {p.db_name} · {p.row.season_code}
          </h3>
          {p.changes.map((c) => (
            <p key={c.field} className="tabular-nums">
              {c.field} · {c.old} → <strong>{c.new}</strong>
            </p>
          ))}
        </div>
      ))}
      {promotions.size > 0 && (
        <div>
          <h3 className="font-semibold">Packages to classify as sync</h3>
          {mapping
            .filter((p) => promotions.has(p.db_id))
            .map((p, i) => (
              <p key={i}>
                {p.db_name} · {p.season_code}
              </p>
            ))}
        </div>
      )}
      {[...plan.flightsToAdd, ...plan.flightsToUpdate, ...plan.flightsToRemove].map((f, i) => (
        <div key={i}>
          <h3 className="font-semibold">
            {f.kind === "add" ? "Add" : f.kind === "remove" ? "Remove" : "Update"} flight · {f.package_name} ·{" "}
            {f.season}
          </h3>
          <p>
            {f.departure_date} to {f.return_date}
          </p>
          {f.kind === "update" && (
            <p>
              Saved · {f.row.db_airline || "No airline"} · {f.row.db_dep_sector} / {f.row.db_ret_sector}
            </p>
          )}
          <p>
            {f.kind === "remove" ? "Saved" : "Proposed"} ·{" "}
            {(f.kind === "remove" ? f.row.dep_flight : airlineName(f.row.airline)) || "No airline"} ·{" "}
            {f.row.departure_sector} / {f.row.return_sector}
          </p>
        </div>
      ))}
      {plan.flightsToPromote.length > 0 && (
        <div>
          <h3 className="font-semibold">Flights to classify as sync</h3>
          {mff?.rows
            .filter((f) => f.notes === "promote")
            .map((f) => (
              <p key={f.db_flight_id}>
                {f.package_name} · {f.season} · {f.departure_date} to {f.return_date}
              </p>
            ))}
        </div>
      )}
    </div>
  );
}

export default function PackageSyncPage() {
  const packages = useQuery(api.packages.listWithHotelsAndMeals);
  const flights = useQuery(api.packageFlights.listAll);
  const syncPackage = useMutation(api.packages.syncPackageFromCsv);
  const promotePackageToSync = useMutation(api.packages.promotePackageToSync);
  const addFlight = useMutation(api.packageFlights.addFlight);
  const updateFlight = useMutation(api.packageFlights.updateFlight);
  const deleteFlight = useMutation(api.packageFlights.deleteFlight);
  const promoteToSync = useMutation(api.packageFlights.promoteToSync);
  const [prices, setPrices] = useState<Upload>(null);
  const [schedule, setSchedule] = useState<Upload>(null);
  const [scopes, setScopes] = useState<string[]>([]);
  const [complete, setComplete] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [progress, setProgress] = useState<ApplyProgress | null>(null);
  const [result, setResult] = useState<ApplyResult | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const applying = progress !== null && progress.phase !== "done";
  const step = result ? "Result" : review ? "Review" : "Files";
  const title = applying ? "Applying changes" : step;
  const previous = useRef(title);
  useEffect(() => {
    if (previous.current !== title) {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "start" });
      previous.current = title;
    }
  }, [title]);

  function resetScopes() {
    setScopes([]);
    setComplete(false);
  }
  async function read(file: File, set: (value: Upload) => void) {
    resetScopes();
    set("reading");
    try {
      const text = await file.text();
      set(
        text.trim()
          ? { name: file.name, text }
          : { error: "Empty file. Choose a CSV with data or clear this file." },
      );
    } catch {
      set({ error: "Could not read this file. Choose it again or clear this file." });
    }
  }

  const input = useMemo(() => {
    if (!packages || !flights || (!prices && !schedule)) return null;
    if (
      prices === "reading" ||
      schedule === "reading" ||
      (prices && "error" in prices) ||
      (schedule && "error" in schedule)
    )
      return null;
    return prepareSync(
      prices?.text ?? null,
      schedule?.text ?? null,
      packages,
      flights,
      complete ? scopes : [],
    );
  }, [packages, flights, prices, schedule, complete, scopes]);
  const linked = useQuery(
    api.packageFlights.linkedFlightIds,
    input?.packageIds.length ? { packageIds: input.packageIds as Id<"packages">[] } : "skip",
  );
  const current = useMemo(
    () => (input && (!input.packageIds.length || linked) ? reviewSync(input, linked ?? []) : null),
    [input, linked],
  );
  const stale = review && !applying && !result && JSON.stringify(review) !== JSON.stringify(current);
  const plan = review?.plan;
  const totalChanges = plan ? countSyncPlanWrites(plan) : 0;
  const changeLabel = totalChanges === 1 ? "change" : "changes";

  function back() {
    setReview(null);
    setResult(null);
    setProgress(null);
    resetScopes();
  }
  async function handleApply() {
    if (!plan || totalChanges === 0 || plan.errors.length > 0) return;
    setResult(null);

    const total = totalChanges;

    let done = 0;
    const errors: string[] = [];
    let packagesPromoted = 0,
      flightsPromoted = 0;
    let created = 0,
      updated = 0,
      flightsAdded = 0,
      flightsUpdated = 0,
      flightsRemoved = 0;
    const newPackageIdMap = new Map<string, string>();

    setProgress({ phase: "packages", done: 0, total, current: "Starting…" });

    for (const spec of plan.packagesToCreate) {
      setProgress({ phase: "packages", done, total, current: `Creating ${spec.name} (${spec.season})…` });
      try {
        const res = await syncPackage({
          name: spec.name,
          season: spec.season,
          year: spec.year,
          duration: spec.duration,
          transport: spec.transport,
          hotels: spec.hotels,
          rooms: spec.rooms,
          clone_from_id: spec.clone_from_id ? (spec.clone_from_id as Id<"packages">) : undefined,
        });
        newPackageIdMap.set(`${spec.name.trim().toUpperCase()}|${spec.season.trim().toUpperCase()}`, res.id);
        created++;
      } catch (e) {
        errors.push(`Create ${spec.name} (${spec.season}): ${syncErrorMessage(e)}`);
        setProgress({ phase: "done", done, total, current: "Stopped" });
        setResult({
          created,
          updated,
          flightsAdded,
          flightsUpdated,
          flightsRemoved,
          packagesPromoted,
          flightsPromoted,
          errors,
        });
        return;
      }
      done++;
    }

    for (const spec of plan.packagesToUpdate) {
      setProgress({ phase: "packages", done, total, current: `Updating ${spec.db_name}…` });
      try {
        await syncPackage({
          db_id: spec.db_id as Id<"packages">,
          expected_edit_token: spec.expected_edit_token,
          name: spec.row.canonical_name,
          season: spec.row.season_code,
          year: spec.year,
          duration: spec.row.duration,
          transport: spec.transport,
          hotels: (spec.hotel_updates ?? spec.hotels).map(({ hotel_type, name, meals }) => ({
            hotel_type,
            name,
            meals,
          })),
          rooms: spec.rooms,
        });
        updated++;
      } catch (e) {
        errors.push(`Update ${spec.db_name}: ${syncErrorMessage(e)}`);
        setProgress({ phase: "done", done, total, current: "Stopped" });
        setResult({
          created,
          updated,
          flightsAdded,
          flightsUpdated,
          flightsRemoved,
          packagesPromoted,
          flightsPromoted,
          errors,
        });
        return;
      }
      done++;
    }

    if (plan.packagesToPromote.length > 0) {
      setProgress({
        phase: "packages",
        done,
        total,
        current: `Classifying ${plan.packagesToPromote.length} packages as sync…`,
      });
      try {
        packagesPromoted = await promotePackageToSync({ ids: plan.packagesToPromote });
        if (packagesPromoted !== plan.packagesToPromote.length) {
          errors.push("Some packages were no longer eligible for classification. Check their saved source.");
        }
      } catch (e) {
        errors.push(`Promote packages: ${syncErrorMessage(e)}`);
      }
      done += plan.packagesToPromote.length;
    }

    const packagesWithFailedFlightWrites = new Set<string>();

    for (const spec of plan.flightsToAdd) {
      setProgress({
        phase: "flights",
        done,
        total,
        current: `Adding flight ${spec.package_name} ${spec.departure_date}…`,
      });
      let packageId = spec.db_package_id;
      if (spec.needs_new_package) {
        packageId =
          newPackageIdMap.get(
            `${spec.package_name.trim().toUpperCase()}|${spec.season.trim().toUpperCase()}`,
          ) ?? "";
      }
      if (!packageId) {
        errors.push(`Flight ${spec.package_name} ${spec.departure_date}: package not found`);
        done++;
        continue;
      }
      try {
        await addFlight({
          reviewedPackage: { name: spec.package_name, season: spec.season, year: spec.year },
          package_id: packageId as Id<"packages">,
          month: spec.month,
          dep_flight: airlineName(spec.row.airline) || undefined,
          departure_date: spec.departure_date,
          departure_sector: spec.departure_sector,
          return_date: spec.return_date,
          return_sector: spec.return_sector,
          source: "sync",
        });
        flightsAdded++;
      } catch (e) {
        packagesWithFailedFlightWrites.add(packageId);
        errors.push(`Add flight ${spec.package_name} ${spec.departure_date}: ${syncErrorMessage(e)}`);
      }
      done++;
    }

    for (const spec of plan.flightsToUpdate) {
      setProgress({
        phase: "flights",
        done,
        total,
        current: `Updating flight ${spec.package_name} ${spec.departure_date}…`,
      });
      try {
        await updateFlight({
          id: spec.db_flight_id as Id<"package_flights">,
          expected_edit_token: spec.expected_edit_token,
          package_id: spec.db_package_id as Id<"packages">,
          month: spec.month,
          dep_flight: airlineName(spec.row.airline) || undefined,
          departure_date: spec.departure_date,
          departure_sector: spec.departure_sector,
          return_date: spec.return_date,
          return_sector: spec.return_sector,
        });
        flightsUpdated++;
      } catch (e) {
        packagesWithFailedFlightWrites.add(spec.db_package_id);
        errors.push(`Update flight ${spec.package_name} ${spec.departure_date}: ${syncErrorMessage(e)}`);
      }
      done++;
    }

    for (const spec of plan.flightsToRemove) {
      if (packagesWithFailedFlightWrites.has(spec.row.db_package_id)) {
        errors.push(
          `Skipped removal of ${spec.package_name} (${spec.season}) flight on ${spec.departure_date} because adding or updating a flight for this package failed.`,
        );
        done++;
        continue;
      }
      setProgress({
        phase: "flights",
        done,
        total,
        current: `Removing flight ${spec.package_name} ${spec.departure_date}…`,
      });
      try {
        await deleteFlight({
          expected_edit_token: spec.row.removalToken,
          id: spec.db_flight_id as Id<"package_flights">,
        });
        flightsRemoved++;
      } catch (e) {
        errors.push(`Remove flight ${spec.package_name} ${spec.departure_date}: ${syncErrorMessage(e)}`);
      }
      done++;
    }

    if (plan.flightsToPromote.length > 0) {
      setProgress({
        phase: "flights",
        done,
        total,
        current: `Classifying ${plan.flightsToPromote.length} flights as sync…`,
      });
      try {
        flightsPromoted = await promoteToSync({ ids: plan.flightsToPromote });
        if (flightsPromoted !== plan.flightsToPromote.length) {
          errors.push("Some flights were no longer eligible for classification. Check their saved source.");
        }
      } catch (e) {
        errors.push(`Promote flights: ${syncErrorMessage(e)}`);
      }
      done += plan.flightsToPromote.length;
    }

    setProgress({ phase: "done", done, total, current: "Done" });
    setResult({
      created,
      updated,
      flightsAdded,
      flightsUpdated,
      flightsRemoved,
      packagesPromoted,
      flightsPromoted,
      errors,
    });
  }

  const files = [prices, schedule].filter(
    (f): f is { name: string; text: string } => !!f && f !== "reading" && "name" in f,
  );
  const summary = review ?? current;
  return (
    <div className="workspace-page max-w-6xl space-y-5 wrap-anywhere text-sm">
      <header>
        <h1 className="text-xl font-bold tracking-tight md:text-2xl">Package sync</h1>
        <p className="mt-1 text-muted-foreground">
          Review prices and departures for {SYNC_YEAR} before updating the catalogue.
        </p>
      </header>
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Card className="min-w-0 gap-4 p-4 sm:p-6">
          <ol aria-label="Sync steps" className="grid grid-cols-3 text-center text-xs font-medium sm:text-sm">
            {["Files", "Review", "Result"].map((name, i) => (
              <li
                key={name}
                aria-current={step === name ? "step" : undefined}
                className="border-b-2 pb-3 text-muted-foreground aria-[current=step]:border-primary aria-[current=step]:text-primary"
              >
                {i + 1} {name}
              </li>
            ))}
          </ol>
          <h2 ref={heading} tabIndex={-1} className="scroll-mt-24 text-lg font-semibold outline-none">
            {result
              ? result.errors.length
                ? "Sync finished with errors"
                : "Sync complete"
              : applying
                ? title
                : review
                  ? `Review ${totalChanges} ${changeLabel}`
                  : "Choose CSV files"}
          </h2>
          {!review && (
            <>
              <p>
                Choose either file or both. A schedule alone can update flights for existing packages. It
                cannot remove flights.
              </p>
              <FileField
                label="Master Price List CSV"
                file={prices}
                onFile={(f) => read(f, setPrices)}
                clear={() => {
                  resetScopes();
                  setPrices(null);
                }}
              />
              <FileField
                label="MFF Flight Schedule CSV"
                file={schedule}
                onFile={(f) => read(f, setSchedule)}
                clear={() => {
                  resetScopes();
                  setSchedule(null);
                }}
              />
              {input?.mff &&
                !input.skipped.length &&
                !input.plan.errors.length &&
                input.mff.removalScopes.length > 0 && (
                  <fieldset className="min-w-0 space-y-3 rounded-lg border p-4">
                    <legend className="px-1 font-semibold">Optional flight removals</legend>
                    <p>
                      Leave unchecked for partial schedules. Select only the dates and packages this file
                      fully replaces.
                    </p>
                    {input.mff.removalScopes.map((s) => (
                      <label key={s.key} className="flex items-start gap-2">
                        <input
                          className="mt-1"
                          type="checkbox"
                          checked={scopes.includes(s.key)}
                          onChange={(e) => {
                            setComplete(false);
                            setScopes(
                              e.target.checked ? [...scopes, s.key] : scopes.filter((k) => k !== s.key),
                            );
                          }}
                        />
                        {s.package_name} · {s.season} · {s.start} to {s.end}
                      </label>
                    ))}
                    <label className="flex items-start gap-2 font-medium">
                      <input
                        className="mt-1"
                        type="checkbox"
                        checked={complete}
                        disabled={!scopes.length}
                        onChange={(e) => setComplete(e.target.checked)}
                      />
                      I confirm the schedule is complete. Include missing sync flights for removal in these
                      ranges.
                    </label>
                  </fieldset>
                )}
              {(!packages || !flights || (input && !current)) && <p role="status">Checking saved records…</p>}
              <div className="flex justify-end">
                <Button disabled={!current} onClick={() => setReview(current)}>
                  Preview changes
                </Button>
              </div>
            </>
          )}
          {review && plan && !applying && !result && (
            <>
              <p>
                Nothing has been saved.{" "}
                {review.skipped.length > 0 || !complete
                  ? "Missing flights will stay saved."
                  : "Only the removals below will apply."}
              </p>
              {complete &&
                review.mff?.removalScopes
                  .filter((s) => scopes.includes(s.key))
                  .map((s) => (
                    <p key={s.key}>
                      Confirmed complete · {s.package_name} · {s.season} · {s.start} to {s.end}
                    </p>
                  ))}
              {stale && (
                <p role="alert" className="text-destructive">
                  Saved data changed. Return to Files and preview again.
                </p>
              )}
              {plan.errors.length > 0 && (
                <div role="alert" className="text-destructive">
                  <Messages title="Resolve before applying" items={plan.errors} />
                </div>
              )}
              <Messages title="Skipped rows" items={review.skipped} />
              <Messages title="Protected and retained records" items={review.kept} />
              {totalChanges ? <Changes review={review} /> : <p>No changes to apply.</p>}
              <div className="flex flex-wrap justify-between gap-3">
                <Button variant="outline" onClick={back}>
                  Back to files
                </Button>
                {totalChanges > 0 && (
                  <Button disabled={!!stale || !!plan.errors.length} onClick={handleApply}>
                    Apply {totalChanges} {changeLabel}
                  </Button>
                )}
              </div>
            </>
          )}
          {applying && progress && (
            <div role="status" className="space-y-3">
              <p>{progress.current}</p>
              <Progress aria-label="Changes processed" value={(progress.done / progress.total) * 100} />
              <p>
                {progress.done} / {progress.total}
              </p>
            </div>
          )}
          {result && (
            <>
              <p>
                Packages · {result.created} created, {result.updated} updated, {result.packagesPromoted}{" "}
                classified as sync
              </p>
              <p>
                Flights · {result.flightsAdded} added, {result.flightsUpdated} updated,{" "}
                {result.flightsRemoved} removed, {result.flightsPromoted} classified as sync
              </p>
              {result.errors.length > 0 && (
                <div role="alert" className="space-y-3">
                  <Messages title="Could not apply" items={result.errors} />
                  <p>
                    Earlier changes may already be saved. Review the retained files against the latest records
                    before trying again.
                  </p>
                  <Button variant="outline" onClick={back}>
                    Review retained files
                  </Button>
                </div>
              )}
              <div>
                <Button
                  onClick={() => {
                    back();
                    setPrices(null);
                    setSchedule(null);
                  }}
                >
                  Start over
                </Button>
              </div>
            </>
          )}
        </Card>
        <Card className="min-w-0 gap-3 p-4 sm:p-6">
          <h2 className="font-semibold">Import summary</h2>
          <dl className="space-y-3 border-y py-3 tabular-nums">
            <div className="flex justify-between">
              <dt>Files</dt>
              <dd>{files.length}</dd>
            </div>
            {files.map((file, i) => (
              <div key={i} className="text-xs text-muted-foreground">
                <dt>{file === prices ? "Prices" : "Schedule"}</dt>
                <dd>{file.name}</dd>
              </div>
            ))}
            <div className="flex justify-between">
              <dt>Proposed changes</dt>
              <dd>{review ? totalChanges : "Pending"}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Skipped rows</dt>
              <dd>{review ? review.skipped.length : "Pending"}</dd>
            </div>
          </dl>
          <p className="text-muted-foreground">
            Saved quotations keep their original prices. Blank prices and disabled rooms keep their saved
            rates.
          </p>
          {summary?.mff && (
            <p className="text-muted-foreground">
              {summary.mff.rows.filter((f) => f.status !== "removed").length} recognized schedule rows.{" "}
              {summary.skipped.length > 0 && "Missing-flight removals are disabled."}
            </p>
          )}
        </Card>
      </div>
    </div>
  );
}
