"use client";

import { api } from "convex/_generated/api";
import { useQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useMemo } from "react";
import { ListStatus } from "~/components/ui/list-controls";
import { Skeleton } from "~/components/ui/skeleton";
import { formatQuotationAmount } from "~/features/clients/ClientExpandedQuotations";
import { revisionDate } from "../../revision-display";
import type { Quotation } from "./columns";

const travelDate = new Intl.DateTimeFormat("en-MY", { dateStyle: "medium", timeZone: "UTC" });

function formatDate(value?: string) {
	if (!value) return "Not recorded";
	const date = new Date(value + "T00:00:00Z");
	return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value)
		? travelDate.format(date) : value;
}

export function savedAmount(amount: number) {
	return Number.isFinite(amount) ? formatQuotationAmount(amount) : "Unavailable";
}

const groups = [
	["room", "Rooms", "No rooms recorded"],
	["addon", "Add-ons", "None"],
	["discount", "Discounts", "None"],
] as const;

function SavedItems({ id }: { id: string }) {
	const queries = useMemo(() => ({ items: { query: api.quotations.getItemsByQuotationId, args: { id } } }), [id]);
	const items: FunctionReturnType<typeof api.quotations.getItemsByQuotationId> | Error | undefined = useQueries(queries).items;
	if (items instanceof Error) {
		return <ListStatus kind="error">Could not load rooms and adjustments.</ListStatus>;
	}
	if (items === undefined) {
		return <>
			<ListStatus kind="loading">Loading quotation items…</ListStatus>
			<Skeleton className="h-16 w-full" />
		</>;
	}

	return groups.map(([type, title, empty]) => {
		const lines = items.filter(item => item.item_type === type);
		return (
			<div key={type} className="space-y-1">
				<h4 className="text-xs font-medium text-muted-foreground">{title}</h4>
				{!lines.length && <p>{empty}</p>}
				{lines.map(item => {
					const price = item.original_price ?? item.unit_price;
					const rate = type === "discount" ? Math.abs(price) : price;
					return (
						<div key={item._id} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
							<div>
								<p>{item.description.trim() || "Not recorded"}</p>
								<p className="text-xs text-muted-foreground">{item.quantity} pax × {savedAmount(rate)}</p>
							</div>
							<span className="font-medium">
								{type === "discount" && "−"}{savedAmount(rate * item.quantity)}
							</span>
						</div>
					);
				})}
			</div>
		);
	});
}

export function QuotationExpandedRow({ quotation }: { quotation: Quotation }) {
	const flight = quotation.flight_snapshot;
	const fields = [
		["Airline", flight?.flight],
		["Departure", formatDate(flight?.departure_date)],
		["Outbound sector", flight?.departure_sector],
		["Return", formatDate(flight?.return_date)],
		["Return sector", flight?.return_sector],
		["PIC", quotation.pic_name],
		["Branch", quotation.branch],
		["Created", revisionDate(quotation.created_at)],
		["Updated", revisionDate(quotation.updated_at)],
		["Hijri year", quotation.hijri_year],
	];

	return (
		<div className="grid gap-4 border-l-4 border-primary/40 bg-surface p-4 wrap-anywhere @4xl:grid-cols-[1.4fr_1fr] @4xl:p-5">
			<div className="space-y-3">
				<h3 className="font-semibold">Saved itinerary and record</h3>
				<dl className="grid grid-cols-2 gap-3 @xl:grid-cols-3">
					{fields.map(([label, value]) => (
						<div key={label}>
							<dt className="text-xs text-muted-foreground">{label}</dt>
							<dd>{value?.trim() || "Not recorded"}</dd>
						</div>
					))}
					<div className="col-span-full">
						<dt className="text-xs text-muted-foreground">Notes</dt>
						<dd className="whitespace-pre-wrap">{quotation.notes.trim() ? quotation.notes : "Not recorded"}</dd>
					</div>
				</dl>
			</div>
			<div className="space-y-3 rounded-xl border bg-card p-4">
				<h3 className="font-semibold">Price breakdown</h3>
				<SavedItems id={quotation.id} />
				<div className="flex flex-wrap justify-between gap-2 border-t pt-3 font-semibold">
					<span>Saved total</span>
					<span>{savedAmount(quotation.total_amount)}</span>
				</div>
			</div>
		</div>
	);
}
