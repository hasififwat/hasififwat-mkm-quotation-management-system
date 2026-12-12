"use client";

import { api } from "convex/_generated/api";
import { useQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ChevronRight, CopyCheck, FileText, Plane, Plus, UserPlus } from "lucide-react";
import Link from "next/link";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { ListStatus } from "~/components/ui/list-controls";
import { savedAmount } from "~/features/quotation/components/QuotationTable/QuotationExpandedRow";
import { revisionDate } from "~/features/quotation/revision-display";

const queries = {
	recent: {
		query: api.quotations.listPaginated,
		args: { paginationOpts: { cursor: null, numItems: 5 }, visibility: "current" },
	},
	duplicates: { query: api.quotations.countDuplicateGroups, args: {} },
	flights: { query: api.packageFlights.count, args: {} },
} as const;

type Read<T> = T | Error | undefined;
type Recent = FunctionReturnType<typeof api.quotations.listPaginated>;

function RecentQuotations({ result }: { result: Read<Recent> }) {
	if (result instanceof Error) {
		return <ListStatus kind="error">Recent quotations unavailable. Reload to try again.</ListStatus>;
	}
	if (!result || !result.page.length) {
		return (
			<p role="status" className="p-6 text-sm text-muted-foreground">
				{result ? "No current quotations." : "Loading recent quotations…"}
			</p>
		);
	}
	return (
		<ul className="divide-y">
			{result.page.map(row => (
				<li key={row.id} className="grid gap-3 p-4 text-sm @3xl:grid-cols-[1fr_1fr_10rem_9rem] @3xl:items-center @3xl:px-6">
					<div className="flex flex-col items-start gap-1">
						<Link className="font-semibold text-accent-foreground hover:underline" href={`/clients/${row.client_id}`}>
							{row.client_name || "Name unavailable"}
						</Link>
						<Link className="font-medium underline underline-offset-2" href={`/quotations/review/${row.id}`}>
							{row.quotation_number}
						</Link>
					</div>
					<div>
						<p className="text-xs text-muted-foreground">Package</p>
						{row.package_provenance === "saved" && row.package.name ? row.package.name : "Package not recorded"}
						{row.is_stale && <p className="text-xs text-amber-800 dark:text-amber-300">Review saved details</p>}
					</div>
					<div>
						<p className="text-xs text-muted-foreground">Updated</p>
						{revisionDate(row.updated_at)}
					</div>
					<div className="flex flex-wrap items-center justify-between gap-2 @3xl:flex-col @3xl:items-end">
						<Badge variant="outline" className="capitalize transition-none">{row.status}</Badge>
						<span className="font-semibold tabular-nums">{savedAmount(row.total_amount)}</span>
					</div>
				</li>
			))}
		</ul>
	);
}

export function Dashboard() {
	const { recent, duplicates, flights }: {
		recent?: Read<Recent>;
		duplicates?: Read<number>;
		flights?: Read<number>;
	} = useQueries(queries);
	const links = [
		{ title: "Current quotations", href: "/quotations", icon: FileText, count: recent instanceof Error ? recent : recent?.total },
		{ title: "Duplicate groups", href: "/quotations/duplicates", icon: CopyCheck, count: duplicates },
		{ title: "Saved flights", href: "/flights/audit", icon: Plane, count: flights },
	];

	return (
		<div className="workspace-page @container max-w-7xl space-y-4 wrap-anywhere md:space-y-6 [&_a]:scroll-mt-24">
			<div className="relative overflow-hidden rounded-xl bg-linear-to-br from-blue-950 to-indigo-700 p-5 text-white sm:p-8">
				<Plane aria-hidden="true" className="absolute right-4 -top-6 hidden size-52 text-white/15 @2xl:block" strokeWidth={1} />
				<h1 className="text-xl font-bold tracking-tight md:text-2xl">Overview</h1>
				<div className="mt-4 flex flex-wrap gap-3 [&_a]:focus-visible:outline-white">
					<Button asChild className="bg-white text-blue-950 hover:bg-blue-50">
						<Link href="/quotations/create"><Plus />New quotation</Link>
					</Button>
					<Button asChild variant="outline" className="border-white/70 bg-transparent hover:bg-white/15 hover:text-white dark:bg-transparent">
						<Link href="/clients/create"><UserPlus />Add client</Link>
					</Button>
				</div>
			</div>
			<div className="grid gap-3 @3xl:grid-cols-3">
				{links.map(({ title, href, icon: Icon, count }) => (
					<Link key={href} href={href} className="flex items-center gap-3 rounded-xl border bg-card p-4 text-sm font-medium shadow-(--shadow-card) hover:bg-surface-hover">
						<Icon aria-hidden="true" className="size-9 shrink-0 rounded-lg bg-accent p-2 text-accent-foreground" />
						<div>
							{title}
							<p className="text-base font-semibold tabular-nums" aria-live="polite">
								{count instanceof Error ? "Unavailable" : count ?? "Loading…"}
							</p>
						</div>
						<ChevronRight aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground" />
					</Link>
				))}
			</div>
			<Card className="gap-0 py-0">
				<div className="flex flex-wrap items-center justify-between gap-2 border-b p-4 @3xl:px-6">
					<h2 className="font-semibold">Recent quotations</h2>
					<Link className="py-2 text-sm font-medium text-accent-foreground hover:underline" href="/quotations?status=draft">
						View saved drafts
					</Link>
				</div>
				<RecentQuotations result={recent} />
			</Card>
		</div>
	);
}
