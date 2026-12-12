"use client";

import { PAGE_SIZE } from "convex/constants";
import type { Id } from "convex/_generated/dataModel";
import { Plus, Users } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { ListDetailRow, ListDisclosure, ListPagination, ListStatus } from "~/components/ui/list-controls";
import { ListPageLayout } from "~/components/ui/list-page-layout";
import { ListChoices } from "~/components/ui/list-choices";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { TableToolbar } from "~/components/ui/table-toolbar";
import { ClientExpandedQuotations, formatClientRecordDate } from "./ClientExpandedQuotations";
import { ClientInquiryPreview } from "./InquiryComparison";

type ClientQuotation = {
	client_name: string;
	inquiry_id?: string;
	id: string;
	quotation_number: string;
	status: string;
	total_amount: number;
	package_name: string;
	package_year: string | null;
	pic_name: string;
	branch?: string;
	created_at: string;
	updated_at?: string;
};

export type ClientWithStats = {
	id: string;
	name: string;
	phone_number?: string;
	created_at: string;
	quotation_count: number;
	historical_quotation_count: number;
	last_quotation_at: string | null;
	quotations: ClientQuotation[];
};

export type ClientLoadStatus = "loading" | "loaded" | "failed";

interface Props {
	clients: ClientWithStats[];
	isDone: boolean;
	isFirstPage: boolean;
	continueCursor: string | null;
	searchTerm: string;
	picFilters: string[];
	allPics: string[];
	offset: number;
	total: number;
	loadStatus: ClientLoadStatus;
}

export default function ClientsListingPage({
	clients,
	isDone,
	isFirstPage,
	continueCursor,
	searchTerm,
	picFilters,
	allPics,
	offset,
	total,
	loadStatus,
}: Props) {
	const router = useRouter();
	const searchParams = useSearchParams();
	const navigate = (url: string) => router.push(url, { scroll: false });
	const queryString = searchParams.toString();
	const isLoading = loadStatus === "loading";

	const isFiltered = !!searchTerm || picFilters.length > 0;
	const emptyMessage = loadStatus === "loaded" && clients.length === 0
		? isFiltered ? "No clients match the current filters." : "No clients yet."
		: undefined;

	const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
	const [expandedQuery, setExpandedQuery] = useState(queryString);
	if (expandedQuery !== queryString) {
		setExpandedQuery(queryString);
		setExpandedClientId(null);
	}

	const [searchDraft, setSearchDraft] = useState({ searchTerm, value: searchTerm });
	const localSearch = searchDraft.searchTerm === searchTerm ? searchDraft.value : searchTerm;
	if (searchDraft.searchTerm !== searchTerm) {
		setSearchDraft({ searchTerm, value: searchTerm });
	}

	useEffect(() => {
		if (localSearch === searchTerm) return;
		const timer = setTimeout(() => {
			const params = new URLSearchParams(queryString);
			params.delete("cursor");
			params.delete("offset");
			if (localSearch.trim()) params.set("q", localSearch.trim());
			else params.delete("q");
			const qs = params.toString();
			router.push(`/clients${qs ? `?${qs}` : ""}`, { scroll: false });
		}, 400);
		return () => clearTimeout(timer);
	}, [localSearch, searchTerm, queryString, router]);

	useEffect(() => {
		function restoreSearch() {
			const value = new URLSearchParams(window.location.search).get("q") ?? "";
			setSearchDraft({ searchTerm: value, value });
		}
		window.addEventListener("popstate", restoreSearch);
		return () => window.removeEventListener("popstate", restoreSearch);
	}, []);

	function buildUrl(params: URLSearchParams) {
		const qs = params.toString();
		return `/clients${qs ? `?${qs}` : ""}`;
	}

	function handleTogglePic(pic: string) {
		const params = new URLSearchParams(searchParams.toString());
		const current = params.getAll("pic");
		params.delete("pic");
		params.delete("cursor");
		params.delete("offset");
		const next = current.includes(pic)
			? current.filter((p) => p !== pic)
			: [...current, pic];
		next.forEach((p) => params.append("pic", p));
		navigate(buildUrl(params));
	}

	function handleClearPics() {
		const params = new URLSearchParams(searchParams.toString());
		params.delete("pic");
		params.delete("cursor");
		params.delete("offset");
		navigate(buildUrl(params));
	}

	function handleNextPage() {
		const params = new URLSearchParams(searchParams.toString());
		params.delete("cursor");
		params.delete("offset");
		if (isFiltered) {
			const next = offset + PAGE_SIZE;
			if (next < total) params.set("offset", String(next));
		} else {
			if (isDone || !continueCursor) return;
			params.set("cursor", continueCursor);
		}
		navigate(buildUrl(params));
	}

	function handlePreviousPage() {
		if (isFiltered) {
			const params = new URLSearchParams(searchParams.toString());
			params.delete("cursor");
			const prev = Math.max(0, offset - PAGE_SIZE);
			if (prev > 0) params.set("offset", String(prev));
			else params.delete("offset");
			navigate(buildUrl(params));
		} else {
			router.back();
		}
	}

	return (
		<ListPageLayout
			title="Clients"
			description="Browse clients and their inquiries."
			primaryAction={
				<Button asChild>
					<Link href="/clients/create">
						<Plus className="w-4 h-4" /> Create Client
					</Link>
				</Button>
			}
		>
			<Card className="min-w-0 gap-0 overflow-hidden py-0" role="region" aria-label="Client directory">
				<TableToolbar
					search={{
						label: "Search clients",
						placeholder: "Name or phone number",
						value: localSearch,
						onChange: (event) => setSearchDraft({ searchTerm, value: event.target.value }),
						isLoading,
					}}
				>
					<ListChoices
						label="Agent"
						searchLabel="Search agents"
						activeCount={picFilters.length}
						choices={allPics.map(pic => ({
							id: pic,
							label: pic,
							accessibleLabel: `Filter by ${pic}`,
							checked: picFilters.includes(pic),
						}))}
						onToggle={handleTogglePic}
						actions={picFilters.length ? [{ label: "Clear filter", onClick: handleClearPics }] : []}
					/>
				</TableToolbar>
				<ListStatus kind="loading">{isLoading ? "Loading clients…" : ""}</ListStatus>
				{loadStatus === "failed" && <ListStatus kind="error">Unable to load clients.</ListStatus>}
				<Table aria-label="Clients" aria-busy={isLoading} className="min-w-full">
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead />
							<TableHead scope="col">Name</TableHead>
							<TableHead scope="col">Phone</TableHead>
							<TableHead scope="col" className="text-center">Quotations</TableHead>
							<TableHead scope="col">Last Quotation</TableHead>
							<TableHead scope="col" className="pr-4">Client Since</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{emptyMessage && <TableRow className="hover:bg-transparent">
							<TableCell colSpan={6} className="whitespace-normal">
								<div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-muted-foreground">
									<Users aria-hidden="true" className="size-8 opacity-30" />
									<ListStatus kind="empty">{emptyMessage}</ListStatus>
								</div>
							</TableCell>
						</TableRow>}
						{clients.map((client) => {
							const isExpanded = expandedClientId === client.id;
							const detailId = `client-${client.id}-details`;
							const standaloneQuotations = isExpanded ? client.quotations.filter((quotation) => !quotation.inquiry_id) : [];
							const recordInfoById = isExpanded ? new Map(client.quotations.map(quotation => [quotation.id, {
								created_at: quotation.created_at,
								updated_at: quotation.updated_at,
							}])) : undefined;
							const lastQuotation = client.last_quotation_at
								? <time dateTime={client.last_quotation_at}>{formatClientRecordDate(client.last_quotation_at)}</time>
								: "—";
							return <Fragment key={client.id}>
								<TableRow>
									<TableCell className="py-2 pl-3 pr-1">
										<ListDisclosure
											label={isExpanded ? `Collapse quotations for ${client.name}` : `Expand quotations for ${client.name}`}
											expanded={isExpanded}
											detailId={detailId}
											onToggle={() => setExpandedClientId(isExpanded ? null : client.id)}
										/>
									</TableCell>
									<TableHead scope="row" className="h-auto py-2 font-normal text-foreground">
										<div className="flex flex-col gap-1">
											<span className="font-semibold text-sm">{client.name}</span>
											<div className="flex items-center gap-2 min-h-3">
												<Button variant="ghost" size="sm" className="h-auto p-0 text-xs text-muted-foreground w-fit hover:text-primary" asChild>
													<Link href={`/clients/${client.id}`}>View client and history</Link>
												</Button>
											</div>
										</div>
									</TableHead>
									<TableCell className="py-2">{client.phone_number || "—"}</TableCell>
									<TableCell className="py-2 text-center tabular-nums" aria-label={`${client.quotation_count} current quotations`}>{client.quotation_count}</TableCell>
									<TableCell className="py-2">{lastQuotation}</TableCell>
									<TableCell className="py-2 pr-4"><time dateTime={client.created_at}>{formatClientRecordDate(client.created_at)}</time></TableCell>
								</TableRow>
								{isExpanded && (
									<ListDetailRow id={detailId} columns={6}>
										<ClientInquiryPreview clientId={client.id as Id<"clients">} recordInfoById={recordInfoById}>
											{standaloneQuotations.length > 0 && <ClientExpandedQuotations items={standaloneQuotations.map(quotation => ({
												...quotation,
												kind: "standalone",
												canEdit: true,
											}))} />}
										</ClientInquiryPreview>
									</ListDetailRow>
								)}
							</Fragment>;
						})}
					</TableBody>
				</Table>
				<ListPagination
					hideControls={isFirstPage && isDone}
					previous={{ label: "Previous", onClick: isFirstPage || isLoading ? undefined : handlePreviousPage }}
					next={{ label: "Next", onClick: isDone || loadStatus !== "loaded" ? undefined : handleNextPage }}
					summary={loadStatus === "loaded"
						? isFiltered && total > 0
							? `Showing ${offset + 1}–${Math.min(offset + PAGE_SIZE, total)} of ${total}`
							: `${total} ${total === 1 ? "client" : "clients"}`
						: isLoading ? "Loading…" : "Unavailable"}
				/>
			</Card>
		</ListPageLayout>
	);
}
