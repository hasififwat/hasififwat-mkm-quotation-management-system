"use client";

import { api } from "convex/_generated/api";
import { useConvex, useConvexAuth } from "convex/react";
import { PAGE_SIZE } from "convex/constants";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import ClientsListingPage, {
	type ClientLoadStatus,
	type ClientWithStats,
} from "~/features/clients/ClientsListingPage";

export default function ClientsPage() {
	const http = useConvex();
	const { isAuthenticated } = useConvexAuth();
	const searchParams = useSearchParams();
	const searchTerm = searchParams.get("q") || "";
	const picFilters = searchParams.getAll("pic");
	const queryString = searchParams.toString();
	const cursor = searchParams.get("cursor");
	const offsetParam = Number.parseInt(searchParams.get("offset") ?? "0", 10);
	const offset = Number.isNaN(offsetParam) || offsetParam < 0 ? 0 : offsetParam;

	const isFiltered = !!searchTerm || picFilters.length > 0;

	const [clients, setClients] = useState<unknown[]>([]);
	const [isDone, setIsDone] = useState(false);
	const [previousCursor, setPreviousCursor] = useState<string | null>(null);
	const [continueCursor, setContinueCursor] = useState<string | null>(null);
	const [allPics, setAllPics] = useState<string[]>([]);
	const [total, setTotal] = useState(0);
	const [response, setResponse] = useState<{ query: string; status: ClientLoadStatus }>();
	const loadStatus = response?.query === queryString && isAuthenticated ? response.status : "loading";

	useEffect(() => {
		if (!isAuthenticated) return;
		let cancelled = false;

		const load = async () => {
			setResponse(undefined);
			try {
				const [allPicsResult, rawClients] = await Promise.all([
					http.query(api.clients.getAgentNames, {}),
					isFiltered
						? http.query(api.clients.listWithStats, {})
						: http.query(api.clients.listWithStatsPaginated, {
								paginationOpts: { cursor, numItems: PAGE_SIZE },
							}),
				]);

				if (cancelled) return;
				setAllPics(allPicsResult as string[]);

				if (isFiltered) {
					const all = rawClients as ClientWithStats[];
					const filterPics = new URLSearchParams(queryString).getAll("pic");
					const filtered = all.filter((c) => {
						if (searchTerm) {
							const q = searchTerm.toLowerCase();
							if (
								!(c.name ?? "").toLowerCase().includes(q) &&
								!(c.phone_number ?? "").toLowerCase().includes(q)
							) {
								return false;
							}
						}
						if (filterPics.length > 0) {
							if (!c.quotations.some((q) => filterPics.includes(q.pic_name))) {
								return false;
							}
						}
						return true;
					});
					setClients(filtered.slice(offset, offset + PAGE_SIZE));
					setIsDone(offset + PAGE_SIZE >= filtered.length);
					setPreviousCursor(null);
					setContinueCursor(null);
					setTotal(filtered.length);
				} else {
					const result = rawClients as {
						page: unknown[];
						isDone: boolean;
						continueCursor: string;
						previousCursor: string | null;
						total: number;
					};
					setClients(result.page);
					setIsDone(result.isDone);
					setPreviousCursor(result.previousCursor);
					setContinueCursor(result.isDone ? null : (result.continueCursor ?? null));
					setTotal(result.total);
				}
				setResponse({ query: queryString, status: "loaded" });
			} catch {
				if (!cancelled) setResponse({ query: queryString, status: "failed" });
			}
		};

		void load();
		return () => {
			cancelled = true;
		};
	}, [http, isAuthenticated, searchTerm, queryString, cursor, offset, isFiltered]);

	return (
		<ClientsListingPage
			clients={loadStatus === "loaded" ? clients as ClientWithStats[] : []}
			isDone={isDone}
			isFirstPage={isFiltered ? offset === 0 : !cursor}
			previousCursor={previousCursor}
			continueCursor={continueCursor}
			searchTerm={searchTerm}
			picFilters={picFilters}
			allPics={allPics}
			offset={offset}
			total={total}
			loadStatus={loadStatus}
		/>
	);
}
