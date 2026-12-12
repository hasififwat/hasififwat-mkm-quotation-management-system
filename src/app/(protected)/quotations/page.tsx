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
import { useCallback, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ListChoices } from "~/components/ui/list-choices";
import { TableToolbar } from "~/components/ui/table-toolbar";
import { COLUMN_LABELS } from "~/features/quotation/components/QuotationTable/columns";
import QuotationListing from "~/features/quotation/QuotationListing";
import { useDebouncedSearch } from "~/hooks/useDebounce";


export default function QuotationsPage() {

	const { isAuthenticated } = useConvexAuth();
	const router = useRouter();
	const searchParams = useSearchParams();

	const searchTerm = (searchParams.get("q")?.toLowerCase() || "") as string;
	const sort = (searchParams.get("sort") ?? "updated_at") as
		| "updated_at"
		| "created_at";
	const dir = (searchParams.get("dir") ?? "desc") as "asc" | "desc";
	const packageId = searchParams.get("package_id");
	const cursor = searchParams.get("cursor");


    const safeSort = sort === "created_at" ? "created_at" : "updated_at";
    const safeDir = dir === "asc" ? "asc" : "desc";
    const visibility = searchParams.get("visibility") === "history" ? "history" : searchParams.get("visibility") === "archived" ? "archived" : "current";
	const queries = useMemo(() => ({
		list: {
			query: api.quotations.listPaginated,
			args: {
				paginationOpts: { cursor, numItems: PAGE_SIZE }, sortBy: safeSort, sortDir: safeDir,
				searchTerm, ...(packageId !== null && { package_id: packageId }), visibility,
			} satisfies FunctionArgs<typeof api.quotations.listPaginated>,
		},
	}), [cursor, safeSort, safeDir, searchTerm, packageId, visibility]);
	const response: FunctionReturnType<typeof api.quotations.listPaginated> | Error | undefined = useQueries(isAuthenticated ? queries : {}).list;
	const result = response instanceof Error ? undefined : response;
	const quotations = result?.page;
    const continueCursor = result?.continueCursor ?? null;
    const isDone = result?.isDone ?? true;
    const isLoading = response === undefined;
    const isSearching = !!searchTerm || !!packageId;
    const isFirstPage = !cursor;

	const navigate = useCallback(
		(url: string) => {
			router.push(url);
		},
		[router],
	);

	const searchProps = useDebouncedSearch(searchTerm);

	const isSearchLoading = isLoading && isSearching;
	const isTableLoading = isLoading;

	const sorting: SortingState = [{ id: safeSort, desc: safeDir === "desc" }];
	const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({});
	const allColumnIds = Object.keys(COLUMN_LABELS);


	const displayQuotations = useMemo(() => {
		return quotations ?? [];
	}, [quotations]);

	const buildUrl = (
		targetCursor: string | null,
		newSort?: string,
		newDir?: string,
	) => {
		const params = new URLSearchParams();
		if (searchTerm) params.set("q", searchTerm);
		if (packageId) params.set("package_id", packageId);
        if (visibility !== "current") params.set("visibility", visibility);
		if (targetCursor) params.set("cursor", targetCursor);
		const s = newSort ?? safeSort;
		const d = newDir ?? safeDir;
		if (s !== "updated_at" || d !== "desc") {
			params.set("sort", s);
			params.set("dir", d);
		}
		const qs = params.toString();
		return `/quotations${qs ? `?${qs}` : ""}`;
	};

    const handlePreviousPage = () => router.back();
    const handleNextPage = () => {
        if (!isDone && continueCursor) navigate(buildUrl(continueCursor));
    };

	const handleSortChange = (newSorting: SortingState) => {
		if (newSorting.length === 0) return;
		const { id, desc } = newSorting[0];
		navigate(buildUrl(null, id, desc ? "desc" : "asc"));
	};

	return (
		<div className="workspace-page max-w-7xl space-y-4 md:space-y-6 animate-fadeIn [&_:is(a,button,input)]:scroll-mt-20">
			<div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
				<div>
					<h2 className="wrap-anywhere text-xl font-bold tracking-tight md:text-2xl">
						Travel Quotations
					</h2>
					<p className="text-muted-foreground text-xs md:text-sm">
						Current quotation families and saved history.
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
					["current", "Current families"],
					["archived", "Archived families"],
					["history", "History"],
				].map(([view, label]) => (
					<Link key={view} href={view === "current" ? "/quotations" : `/quotations?visibility=${view}`}
						aria-current={visibility === view ? "page" : undefined}
						className="rounded-md px-3 py-2 font-medium text-muted-foreground hover:bg-surface-hover aria-[current=page]:bg-accent aria-[current=page]:text-accent-foreground">
						{label}
					</Link>
				))}
			</nav>
			<Card className="gap-0 overflow-hidden py-0">
				<TableToolbar
					search={{
						...searchProps,
						label: "Search quotations",
						placeholder: "Ref, client or package",
						isLoading: isSearchLoading,
					}}
				>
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
				</TableToolbar>
				<CardContent className="p-0">
					{response instanceof Error ? (
						<ListStatus kind="error">Could not load quotations. Reload to try again.</ListStatus>
					) : <QuotationListing
						data={displayQuotations}
                        archived={visibility !== "current"}
						isLoading={isTableLoading}
						isDone={isDone}
						isFirstPage={isFirstPage}
						onPreviousPage={handlePreviousPage}
						onNextPage={handleNextPage}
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
