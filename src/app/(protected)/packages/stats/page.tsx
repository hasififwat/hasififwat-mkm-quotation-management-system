"use client";

import { api } from "convex/_generated/api";
import { useQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { TableSkeletonRows } from "~/components/loading/TableSkeletonRows";
import { Badge } from "~/components/ui/badge";
import { Card } from "~/components/ui/card";
import { ListPageLayout } from "~/components/ui/list-page-layout";
import { ListStatus } from "~/components/ui/list-controls";
import { Skeleton } from "~/components/ui/skeleton";
import { QUOTATION_STATUSES } from "~/domain/quotation-status";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "~/components/ui/table";

type Status = typeof QUOTATION_STATUSES[number];

const STATUS_VARIANT: Record<Status, "default" | "secondary" | "destructive" | "outline"> = {
	draft:      "secondary",
	active:     "secondary",
	sent:       "outline",
	accepted:   "default",
	closed:     "secondary",
	rejected:   "destructive",
	revised:    "outline",
	superseded: "secondary",
};

function StatusPill({ count, status }: { count: number; status: Status }) {
	if (count === 0) return null;
	const label = status.charAt(0).toUpperCase() + status.slice(1);
	return (
		<Badge variant={STATUS_VARIANT[status]}>
			{count} {label}
		</Badge>
	);
}

const queries = { usage: { query: api.packages.listWithQuotationCounts, args: {} } };
type Usage = FunctionReturnType<typeof api.packages.listWithQuotationCounts>;

export default function PackageStatsPage() {
	const data: Usage | Error | undefined = useQueries(queries).usage;

	return (
		<ListPageLayout
			title="Package Usage"
			description="Current counts include one quotation per active family. History includes earlier revisions and all quotations from archived families."
		>
			{data instanceof Error ? (
				<ListStatus kind="error">Could not load package usage. Reload to try again.</ListStatus>
			) : (
				<UsageReport data={data} />
			)}
		</ListPageLayout>
	);
}

function UsageReport({ data }: { data: Usage | undefined }) {
	return (
		<div className="@container space-y-4 md:space-y-6">
			{!data && <ListStatus kind="loading">Loading package usage…</ListStatus>}
			<div className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
				<SummaryCard label="Packages" value={data?.length} />
				<SummaryCard label="Published" value={data?.filter(pkg => pkg.status === "published").length} />
				<SummaryCard label="Current quotations" value={data?.reduce((sum, pkg) => sum + pkg.total, 0)} />
				<SummaryCard label="Historical revisions" value={data?.reduce((sum, pkg) => sum + pkg.historical_total, 0)} />
			</div>
			<Card className="gap-0 overflow-hidden py-0 [&_a]:scroll-mt-24">
				{data?.length === 0 ? (
					<div className="p-4 text-sm"><ListStatus kind="empty">No packages found.</ListStatus></div>
				) : (
					<>
						<h3 className="border-b p-4 text-sm font-semibold">
							{data ? `${data.filter(pkg => pkg.total > 0).length} of ${data.length} packages with current quotations` : "All packages"}
						</h3>
						<Table aria-label="Package usage" aria-busy={!data} className="block @2xl:table @2xl:table-fixed">
							<TableHeader className="@max-2xl:sr-only">
								<TableRow>
									<TableHead scope="col" className="w-2/5 pl-4">Package</TableHead>
									<TableHead scope="col" aria-sort="descending" className="w-1/6">Current</TableHead>
									<TableHead scope="col" className="w-1/5">History</TableHead>
									<TableHead scope="col">Current status</TableHead>
								</TableRow>
							</TableHeader>
							<TableBody className="block @2xl:table-row-group">
								{!data && <TableSkeletonRows columns={4} />}
								{data?.map(pkg => <UsageRow key={pkg.id} pkg={pkg} />)}
							</TableBody>
						</Table>
					</>
				)}
			</Card>
		</div>
	);
}

function UsageRow({ pkg }: { pkg: Usage[number] }) {
	const current = `/quotations?package_id=${pkg.id}`;
	return (
		<TableRow className="grid grid-cols-2 gap-2 p-4 @2xl:table-row">
			<th scope="row" className="col-span-2 text-left font-normal @2xl:p-4">
				<Link href={current} className="block wrap-anywhere font-semibold text-primary hover:underline">
					{pkg.name}
				</Link>
				<div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
					<span className="wrap-anywhere">Year {pkg.year}</span>
					<span className="wrap-anywhere">{pkg.season?.trim() ? `Season ${pkg.season}` : "No season"}</span>
					<Badge variant="outline">{pkg.status === "published" ? "Published" : "Unpublished"}</Badge>
				</div>
			</th>
			<TableCell className="p-0 @2xl:p-2">
				<span aria-hidden className="block text-xs text-muted-foreground @2xl:hidden">Current</span>
				<Link href={current} aria-label={`${pkg.total} current quotations for ${pkg.name}`}
					className="inline-flex min-h-8 min-w-8 items-center font-semibold text-primary tabular-nums hover:underline">
					{pkg.total}
				</Link>
			</TableCell>
			<TableCell className="p-0 whitespace-normal @2xl:p-2">
				<span aria-hidden className="block text-xs text-muted-foreground @2xl:hidden">History</span>
				<Link href={`${current}&visibility=history`} aria-label={`${pkg.historical_total} historical revisions for ${pkg.name}`}
					className="inline-flex min-h-8 min-w-8 items-center font-semibold text-primary tabular-nums hover:underline">
					{pkg.historical_total}
				</Link>
				{pkg.historical_total > 0 && (
					<Link href={`${current}&visibility=archived`} className="block py-1 text-xs text-primary hover:underline">
						View archived<span className="sr-only"> for {pkg.name}</span>
					</Link>
				)}
			</TableCell>
			<TableCell className="col-span-2 p-0 whitespace-normal @2xl:p-2">
				<span aria-hidden className="mb-1 block text-xs text-muted-foreground @2xl:hidden">Current status</span>
				{pkg.total === 0 ? (
					<span className="text-xs text-muted-foreground">
						{pkg.historical_total ? "No current quotations" : "No quotations yet"}
					</span>
				) : (
					<div className="flex flex-wrap gap-1">
						{QUOTATION_STATUSES.map(status => (
							<StatusPill key={status} count={pkg.by_status[status]} status={status} />
						))}
					</div>
				)}
			</TableCell>
		</TableRow>
	);
}

function SummaryCard({ label, value }: { label: string; value: number | undefined }) {
	return (
		<Card className="gap-1 p-4">
			<p className="text-xs text-muted-foreground">{label}</p>
			{value === undefined ? (
				<Skeleton aria-hidden="true" className="h-8 w-14" />
			) : (
				<p className="text-2xl font-bold tabular-nums">{value}</p>
			)}
		</Card>
	);
}
