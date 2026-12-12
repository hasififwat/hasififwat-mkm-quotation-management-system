"use client";

import { api } from "convex/_generated/api";
import { useQueries } from "convex/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { ListStatus } from "~/components/ui/list-controls";
import { ListPageLayout } from "~/components/ui/list-page-layout";
import { Skeleton } from "~/components/ui/skeleton";
import { TableToolbar } from "~/components/ui/table-toolbar";
import { TooltipProvider } from "~/components/ui/tooltip";
import FlightListings, { type SavedFlights } from "~/features/flights/FlightListings";

const auditQuery = { flights: { query: api.packageFlights.listAll, args: {} } };
const SOURCE_OPTIONS = ["all", "sync", "manual"] as const;
type SourceFilter = (typeof SOURCE_OPTIONS)[number];

export default function FlightAuditPage() {
  const result: SavedFlights | Error | undefined = useQueries(auditQuery).flights;
  const packageId = useSearchParams().get("package_id");
  const flights = useMemo(() => {
    if (result instanceof Error) return undefined;
    return packageId ? result?.filter(flight => flight.package_id === packageId) : result;
  }, [packageId, result]);
  const [search, setSearch] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [seasonFilter, setSeasonFilter] = useState("all");

  const seasons = useMemo(() => {
    const s = new Set(flights?.map((f) => f.package_season).filter(Boolean));
    return ["all", ...Array.from(s).sort()];
  }, [flights]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return flights?.filter((f) => {
      if (sourceFilter !== "all" && (f.source ?? "manual") !== sourceFilter) return false;
      if (seasonFilter !== "all" && f.package_season !== seasonFilter) return false;
      if (q) {
        return (
          f.package_name.toLowerCase().includes(q) ||
          f.departure_sector.toLowerCase().includes(q) ||
          f.return_sector.toLowerCase().includes(q) ||
          (f.flight ?? "").toLowerCase().includes(q) ||
          f.departure_date.includes(q)
        );
      }
      return true;
    }) ?? [];
  }, [flights, search, sourceFilter, seasonFilter]);

  const sources = {
    all: { label: "All flights", count: flights?.length },
    sync: { label: "Synced", count: flights?.filter(f => f.source === "sync").length },
    manual: { label: "Manual", count: flights?.filter(f => (f.source ?? "manual") === "manual").length },
  };

  return (
    <ListPageLayout title="Flight Audit" description="Review saved flights added manually or synced from MFF.">
      {result instanceof Error ? (
        <Card className="py-0">
          <ListStatus kind="error">Could not load saved flights. Reload to try again.</ListStatus>
        </Card>
      ) : (
        <>
          {packageId && (
            <p className="wrap-anywhere text-sm">
              Package · {flights?.[0]?.package_name || "Selected package"}{" "}
              <Link className="font-medium text-primary underline" href="/flights/audit">Show all packages</Link>
            </p>
          )}
          <div role="group" aria-label="Filter by source" className="flex flex-wrap gap-2">
            {SOURCE_OPTIONS.map(source => (
              <Button
                key={source}
                variant="ghost"
                aria-pressed={sourceFilter === source}
                className="scroll-mt-24 px-2 tabular-nums aria-pressed:bg-accent aria-pressed:text-accent-foreground"
                onClick={() => setSourceFilter(source)}
              >
                {sources[source].label}
                {flights ? <span>{sources[source].count}</span> : <Skeleton className="h-4 w-5" />}
              </Button>
            ))}
          </div>
          <Card className="@container min-w-0 gap-0 overflow-hidden py-0 [&_input]:scroll-mt-24">
            <TableToolbar search={{
              label: "Search saved flights by package, sector, airline or departure date",
              placeholder: "Search saved flights",
              value: search,
              onChange: event => setSearch(event.target.value),
              isLoading: !flights,
            }}>
              <select
                aria-label="Season"
                value={seasonFilter}
                onChange={event => setSeasonFilter(event.target.value)}
                className="h-9 max-w-full scroll-mt-24 rounded-md border border-input bg-card px-3 text-sm @lg:max-w-48"
              >
                {seasons.map(season => (
                  <option key={season} value={season}>{season === "all" ? "All seasons" : season}</option>
                ))}
              </select>
            </TableToolbar>
            {!flights ? (
              <>
                <ListStatus kind="loading">Loading flight audit…</ListStatus>
                <Skeleton className="m-4 h-20" />
              </>
            ) : (
              <>
                {filtered.length ? (
                  <TooltipProvider>
                    <FlightListings preview={false} data={filtered.toSorted((a, b) =>
                      a.package_name.localeCompare(b.package_name) || a.departure_date.localeCompare(b.departure_date)
                    )} />
                  </TooltipProvider>
                ) : (
                  <div className="p-8 text-center text-sm text-muted-foreground">
                    <ListStatus kind="empty">{flights.length ? "No flights match these filters." : "No saved flights."}</ListStatus>
                  </div>
                )}
                <p role="status" className="border-t px-4 py-3 text-right text-xs text-muted-foreground tabular-nums">
                  Showing {filtered.length} of {flights.length} flights
                </p>
              </>
            )}
          </Card>
        </>
      )}
    </ListPageLayout>
  );
}
