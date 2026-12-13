"use client";

import type { SortingState, VisibilityState } from "@tanstack/react-table";
import { api } from "convex/_generated/api";
import { useQueries, useConvexAuth } from "convex/react";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { ListStatus } from "~/components/ui/list-controls";
import { PAGE_SIZE } from "convex/constants";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ListChoices } from "~/components/ui/list-choices";
import { TableToolbar } from "~/components/ui/table-toolbar";
import { COLUMN_LABELS } from "~/features/quotation/components/QuotationTable/columns";
import QuotationListing from "~/features/quotation/QuotationListing";
import { useListingSearch } from "~/hooks/useListingSearch";

const statuses = ["active", "closed", "draft", "sent", "accepted", "rejected", "revised", "superseded"];

export default function QuotationsPage() {
	const { isAuthenticated } = useConvexAuth();
	const router = useRouter();
	const searchParams = useSearchParams();
	const searchTerm = searchParams.get("q") ?? "";
	const safeSort = searchParams.get("sort") === "created_at" ? "created_at" : "updated_at";
	const safeDir = searchParams.get("dir") === "asc" ? "asc" : "desc";
	const packageId = searchParams.get("package_id") || "";
	const status = statuses.find(value => value === searchParams.get("status")) ?? "";
	const cursor = searchParams.get("cursor");
	const view = searchParams.get("visibility");
	const visibility = view === "history" || view === "archived" ? view : "current";

	const queries = useMemo(() => ({
		list: {
			query: api.quotations.listPaginated,
			args: {
				paginationOpts: { cursor, numItems: PAGE_SIZE }, sortBy: safeSort, sortDir: safeDir,
				searchTerm, ...(packageId && { package_id: packageId }), ...(status && { status }), visibility,
			} satisfies FunctionArgs<typeof api.quotations.listPaginated>,
		},
	}), [cursor, safeSort, safeDir, searchTerm, packageId, status, visibility]);
	const response: FunctionReturnType<typeof api.quotations.listPaginated> | Error | undefined = useQueries(isAuthenticated ? queries : {}).list;
	const result = response instanceof Error ? undefined : response;
	const isLoading = response === undefined;
	const packageChoices = result?.packageChoices.map(pkg => ({
		id: String(pkg.id), label: `${pkg.name} (${pkg.year})`, checked: pkg.id === packageId,
	})) ?? [];
	if (packageId && !packageChoices.some(choice => choice.checked)) {
		packageChoices.unshift({ id: packageId, label: isLoading ? "Loading package…" : "Unavailable package", checked: true });
	}
	const searchProps = useListingSearch("/quotations");
	const sorting: SortingState = [{ id: safeSort, desc: safeDir === "desc" }];
	const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
	const allColumnIds = Object.keys(COLUMN_LABELS);

	function buildUrl(changes: Record<string, string | null> = {}, queryString = searchParams.toString()) {
		const params = new URLSearchParams(queryString);
		params.delete("cursor");
		for (const [key, value] of Object.entries(changes)) {
			if (value) params.set(key, value);
			else params.delete(key);
		}
		const query = params.toString();
		return query ? `/quotations?${query}` : "/quotations";
	}

	function changeFilter(key: "status" | "package_id", value: string) {
		window.history.pushState(null, "", buildUrl({ [key]: value }, window.location.search));
	}

	function handleSortChange([sort]: SortingState) {
		if (sort) router.push(buildUrl({ sort: sort.id, dir: sort.desc ? "desc" : "asc" }));
	}

	return (
		<div className="workspace-page max-w-7xl space-y-4 md:space-y-6 animate-fadeIn [&_:is(a,button,input,select)]:scroll-mt-20">
			<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
				<div>
					<h2 className="wrap-anywhere text-xl font-bold tracking-tight md:text-2xl">
						Travel Quotations
					</h2>
					<p className="text-muted-foreground text-xs md:text-sm">
						View current quotations, archived quotations and saved revisions.
					</p>
				</div>
				<Button asChild className="w-full md:w-auto gap-2">
					<Link href="/quotations/create">
						<Plus className="w-4 h-4" /> Create Quotation
					</Link>
				</Button>
			</div>

			<nav aria-label="Quotation views" className="flex flex-wrap gap-1 text-sm">
				{[
					["current", "Current"],
					["archived", "Archived"],
					["history", "History"],
				].map(([view, label]) => (
					<Link key={view} href={buildUrl({ visibility: view === "current" ? null : view })}
						aria-current={visibility === view ? "page" : undefined}
						className="rounded-md px-3 py-2 font-medium text-muted-foreground hover:bg-surface-hover aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground">
						{label}
					</Link>
				))}
				<Link href="/quotations/duplicates" className="rounded-md px-3 py-2 font-medium text-accent-foreground hover:bg-surface-hover">
					Duplicates
				</Link>
			</nav>
			<Card className="gap-0 overflow-hidden py-0">
				<TableToolbar
					wideFilters
					search={{
						...searchProps,
						label: "Search quotations",
						placeholder: "Ref, client or package",
						isLoading: isLoading && !!searchTerm,
					}}
				>
					<ListChoices
						compact
						single
						label="Status"
						searchLabel="Find status"
						choices={statuses.map(id => ({ id, label: id[0].toUpperCase() + id.slice(1), checked: id === status }))}
						onToggle={id => changeFilter("status", id === status ? "" : id)}
						actions={status ? [{ label: "Clear filter", onClick: () => changeFilter("status", "") }] : []}
					/>
					<ListChoices
						compact
						single
						label="Package"
						searchLabel="Find package"
						choices={packageChoices}
						onToggle={id => changeFilter("package_id", id === packageId ? "" : id)}
						actions={packageId ? [{ label: "Clear filter", onClick: () => changeFilter("package_id", "") }] : []}
					/>
					<ListChoices
						compact
						label="Fields"
						searchLabel="Search fields"
						choices={allColumnIds.map(id => ({
							id,
							label: COLUMN_LABELS[id],
							checked: columnVisibility[id] !== false,
						}))}
						onToggle={id => setColumnVisibility(prev => ({ ...prev, [id]: prev[id] === false }))}
						actions={[
							{
								label: "Hide All",
								onClick: () => setColumnVisibility(Object.fromEntries(allColumnIds.map(id => [id, false]))),
							},
							{ label: "Show All", onClick: () => setColumnVisibility({}) },
						]}
					/>
					{cursor && <Button variant="outline" size="sm" asChild>
						<Link href={buildUrl()}>First page</Link>
					</Button>}
				</TableToolbar>
				<CardContent className="p-0">
					{response instanceof Error ? (
						<ListStatus kind="error">Could not load quotations. Reload to try again.</ListStatus>
					) : <QuotationListing
						data={result?.page ?? []}
						archived={visibility !== "current"}
						isLoading={isLoading}
						isDone={result?.isDone ?? true}
						isFirstPage={!cursor}
						onPreviousPage={() => router.push(buildUrl({ cursor: result?.previousCursor ?? null }))}
						onNextPage={() => result?.continueCursor && router.push(buildUrl({ cursor: result.continueCursor }))}
						sorting={sorting}
						onSortChange={handleSortChange}
						columnVisibility={columnVisibility}
						onColumnVisibilityChange={setColumnVisibility}
					/>}
				</CardContent>
			</Card>
		</div>
	);
}
