import type { api } from "convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { ChevronDown, ExternalLink } from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { formatCurrency } from "~/features/quotation/utils";

type SavedPackage = NonNullable<FunctionReturnType<typeof api.packages.getById>>;

const sources = { manual: "Manual", sync: "Synced", unsync: "Manually edited after sync" };

export default function SavedPackageDetails({ pkg }: { pkg: SavedPackage }) {
	const filter = new URLSearchParams({ package_id: pkg._id });
	return (
		<section aria-label="Saved package" className="@container mb-6 min-w-0 space-y-3 wrap-anywhere text-sm">
			<div className="flex flex-wrap items-center gap-2">
				<h2 className="text-xl font-bold tracking-tight md:text-2xl">{pkg.name}</h2>
				<Badge variant="outline" className={pkg.status === "published" ? "bg-accent text-accent-foreground capitalize" : "capitalize"}>{pkg.status}</Badge>
			</div>
			<p className="text-muted-foreground">
				Season {pkg.season?.trim() || "Not recorded"} · Umrah year {pkg.year} · Source · {sources[pkg.source ?? "manual"]}
			</p>
			<details className="group rounded-xl border bg-card text-card-foreground shadow-(--shadow-card)">
				<summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-4 py-3 font-semibold hover:bg-surface-raised">
					Saved rates and flights
					<ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
				</summary>
				<p className="border-t px-4 py-3 text-muted-foreground">Saved when you opened this page. Draft changes appear in Preview.</p>
				<div className="grid divide-y border-t tabular-nums @3xl:grid-cols-2 @3xl:divide-x @3xl:divide-y-0">
					<div className="min-w-0 p-4">
						<h3 className="font-semibold">Room rates per person</h3>
						{!pkg.rooms.length && <p className="mt-2 text-muted-foreground">No rooms recorded.</p>}
						<dl className="mt-1 divide-y">
							{pkg.rooms.map(room => (
								<div key={room._id} className="flex flex-wrap justify-between gap-2 py-2">
									<dt>{room.room_type}</dt>
									<dd className={room.enabled ? "font-medium" : "text-muted-foreground"}>
										{room.enabled ? formatCurrency(room.price) : "Disabled"}
									</dd>
								</div>
							))}
						</dl>
					</div>
					<div className="min-w-0 p-4">
						<h3 className="font-semibold">Linked flights ({pkg.flights.length})</h3>
						{!pkg.flights.length && <p className="mt-2 text-muted-foreground">No linked flights.</p>}
						<ul className="mt-1 divide-y">
							{pkg.flights.map(flight => (
								<li key={flight._id} className="space-y-1 py-2">
									<div className="flex flex-wrap items-center justify-between gap-2 font-medium">
										{flight.flight || "Airline not recorded"}
										<Badge variant="outline">{sources[flight.source ?? "manual"]}</Badge>
									</div>
									<p>Departure · {flight.departure_date || "No date"} · {flight.departure_sector || "No sector"}</p>
									<p>Return · {flight.return_date || "No date"} · {flight.return_sector || "No sector"} {flight.return_flight}</p>
								</li>
							))}
						</ul>
					</div>
				</div>
				<div className="flex flex-wrap gap-x-5 gap-y-3 border-t px-4 py-3">
					{[["View quotations", "/quotations"], ["Flight audit", "/flights/audit"]].map(([label, path]) => (
						<a key={path} href={`${path}?${filter}`} target="_blank" rel="noopener noreferrer"
							className="inline-flex items-center gap-1 rounded-sm font-medium text-primary hover:underline">
							{label}<ExternalLink aria-hidden className="size-4" /><span className="sr-only"> (opens in a new tab)</span>
						</a>
					))}
				</div>
			</details>
		</section>
	);
}
