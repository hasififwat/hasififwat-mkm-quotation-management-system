import type { api } from "convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { ReactNode } from "react";
import { Badge } from "~/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "~/components/ui/tooltip";
import type { PreviewFlight } from "./preview";

export type SavedFlights = FunctionReturnType<typeof api.packageFlights.listAll>;

type Props = { preview: true; data: PreviewFlight[] } | { preview: false; data: SavedFlights };

function Field({ label, children }: { label: string; children: ReactNode }) {
	return (
		<TableCell className="min-w-0 p-0 whitespace-normal @2xl:table-cell @2xl:px-3 @2xl:py-4">
			<span aria-hidden="true" className="mb-1 block text-xs text-muted-foreground @2xl:hidden">{label}</span>
			{children}
		</TableCell>
	);
}

function Leg({ label, date, sector }: { label: string; date: string; sector: string }) {
	return (
		<Field label={label}>
			<div className="font-medium">{date || "No date"}</div>
			<div className="text-muted-foreground">{sector || "No sector"}</div>
		</Field>
	);
}

export default function FlightListings({ preview, data }: Props) {
	const carrier = preview ? "Code" : "Airline";
	const last = preview ? "Month" : "Source";
	return (
		<Table aria-label={preview ? "CSV preview" : "Saved flights"} className="block tabular-nums @2xl:table @2xl:table-fixed">
			<TableHeader className="sr-only bg-surface-raised text-xs @2xl:not-sr-only">
				<TableRow className="hover:bg-transparent">
					<TableHead scope="col" className="w-[26%] pl-4">Package</TableHead>
					{["Departure", "Return", carrier, last].map(label => (
						<TableHead key={label} scope="col" className="px-3">{label}</TableHead>
					))}
				</TableRow>
			</TableHeader>
			<TableBody className="block @2xl:table-row-group">
				{data.map((flight, index) => {
					const csv = "pakej" in flight;
					const synced = !csv && flight.source === "sync";
					return (
						<TableRow key={csv ? index : flight._id} className="grid grid-cols-2 gap-3 p-4 wrap-anywhere @2xl:table-row">
							<th scope="row" className="col-span-2 min-w-0 text-left font-medium @2xl:py-4 @2xl:pr-3 @2xl:pl-4">
								{flight.package_name || "Unknown package"}
								<div className="text-xs font-normal text-muted-foreground">
									{csv ? `Row ${flight.row} · ${flight.pakej} · ${flight.year_key}` : flight.package_season || "No season"}
								</div>
							</th>
							<Leg label="Departure" date={csv ? flight.departure : flight.departure_date} sector={csv ? flight.sector_departure : flight.departure_sector} />
							<Leg label="Return" date={csv ? flight.return : flight.return_date} sector={csv ? flight.sector_return : flight.return_sector} />
							<Field label={carrier}>
								{csv ? flight.code : flight.flight || "Not recorded"}
								{!csv && flight.return_flight && (
									<div className="text-xs text-muted-foreground">Return · {flight.return_flight}</div>
								)}
							</Field>
							<Field label={last}>
								{csv ? flight.month : (
									<Tooltip>
										<TooltipTrigger className="scroll-mt-24 rounded-full">
											<Badge variant="outline" className={synced ? "border-transparent bg-accent text-accent-foreground" : "bg-surface-raised"}>
												{synced ? "Synced" : "Manual"}
											</Badge>
										</TooltipTrigger>
										<TooltipContent>
											{synced ? "MFF sync manages this flight automatically." : "MFF sync leaves this manual flight unchanged."}
										</TooltipContent>
									</Tooltip>
								)}
							</Field>
						</TableRow>
					);
				})}
			</TableBody>
		</Table>
	);
}
