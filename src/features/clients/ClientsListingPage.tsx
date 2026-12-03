"use client";

import { PAGE_SIZE } from "convex/constants";
import type { Id } from "convex/_generated/dataModel";
import { ChevronDown, ChevronLeft, ChevronRight, Search, SlidersHorizontal, Plus, Users } from "lucide-react";
import { Fragment, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { ListPageLayout } from "~/components/ui/list-page-layout";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "~/components/ui/table";
import { TableToolbar } from "~/components/ui/table-toolbar";
import { cn } from "~/lib/utils";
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

	const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
	const [expandedQuery, setExpandedQuery] = useState(queryString);
	if (expandedQuery !== queryString) {
		setExpandedQuery(queryString);
		setExpandedClientId(null);
	}
	const [agentFilterOpen, setAgentFilterOpen] = useState(false);
	const [agentSearch, setAgentSearch] = useState("");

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

	const isFiltered = !!searchTerm || picFilters.length > 0;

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
					<Popover open={agentFilterOpen} onOpenChange={setAgentFilterOpen}>
						<PopoverTrigger asChild>
							<Button
								variant="outline"
								className={cn(
									"gap-2",
									picFilters.length > 0 && "border-primary text-primary",
								)}
							>
								<SlidersHorizontal className="h-3.5 w-3.5" />
								Agent
								{picFilters.length > 0 && (
									<Badge variant="secondary" className="h-4 px-1 text-[10px]">
										{picFilters.length}
									</Badge>
								)}
							</Button>
						</PopoverTrigger>
						<PopoverContent className="w-56 p-0" align="start">
							<div className="flex items-center gap-2 px-3 py-2 border-b">
								<Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
								<input
									type="text"
									placeholder="Search agents..."
									value={agentSearch}
									onChange={(e) => setAgentSearch(e.target.value)}
									aria-label="Search agents"
									className="min-w-0 flex-1 text-sm bg-transparent outline-none placeholder:text-muted-foreground"
								/>
							</div>
							<div className="max-h-64 overflow-y-auto py-1">
								{allPics
									.filter((pic) =>
										pic.toLowerCase().includes(agentSearch.toLowerCase()),
									)
									.map((pic) => {
										const isActive = picFilters.includes(pic);
										return (
											<label
												key={pic}
												className="flex items-center justify-between px-3 py-1.5 text-sm cursor-pointer hover:bg-muted/50 select-none"
											>
												<span>{pic}</span>
												<button
													type="button"
													role="switch"
													aria-checked={isActive}
													aria-label={`Filter by ${pic}`}
													onClick={() => handleTogglePic(pic)}
													className={cn(
														"relative inline-flex h-5 w-9 items-center rounded-full transition-colors focus:outline-none",
														isActive ? "bg-primary" : "bg-muted-foreground/30",
													)}
												>
													<span
														className={cn(
															"inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform",
															isActive ? "translate-x-4" : "translate-x-0.5",
														)}
													/>
												</button>
											</label>
										);
									})}
							</div>
							{picFilters.length > 0 && (
								<div className="border-t">
									<button
										type="button"
										onClick={handleClearPics}
										className="w-full py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors"
									>
										Clear filter
									</button>
								</div>
							)}
						</PopoverContent>
					</Popover>
				</TableToolbar>
				<p role="status" className="sr-only">{isLoading ? "Loading clients…" : ""}</p>
				{loadStatus === "failed" && (
					<p role="alert" className="px-4 py-3 text-sm text-muted-foreground">Unable to load clients.</p>
				)}
				<Table aria-label="Clients" aria-busy={isLoading} className="table-fixed">
					<TableHeader>
						<TableRow className="hover:bg-transparent">
							<TableHead className="w-[12%] sm:w-[7%] lg:w-[5%]" />
							<TableHead scope="col" className="w-[62%] sm:w-[47%] lg:w-[29%]">Name</TableHead>
							<TableHead scope="col" className="hidden sm:table-cell sm:w-[28%] lg:w-[16%]">Phone</TableHead>
							<TableHead scope="col" className="w-[26%] text-center whitespace-normal wrap-anywhere sm:w-[18%] lg:w-[14%]">Quotations</TableHead>
							<TableHead scope="col" className="hidden lg:table-cell lg:w-[18%] whitespace-normal">Last Quotation</TableHead>
							<TableHead scope="col" className="hidden lg:table-cell lg:w-[18%] pr-4 whitespace-normal">Client Since</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{clients.length === 0 && loadStatus === "loaded" && <TableRow className="hover:bg-transparent">
							<TableCell colSpan={6} className="whitespace-normal">
								<div className="flex flex-col items-center gap-3 px-4 py-10 text-center text-muted-foreground">
									<Users aria-hidden="true" className="size-8 opacity-30" />
									<p>{isFiltered ? "No clients match the current filters." : "No clients yet."}</p>
								</div>
							</TableCell>
						</TableRow>}
						{clients.map((client) => {
							const isExpanded = expandedClientId === client.id;
							const detailId = `client-${client.id}-details`;
							const standaloneQuotations = isExpanded ? client.quotations.filter((quotation) => !quotation.inquiry_id) : [];
							const lastQuotation = client.last_quotation_at
								? <time dateTime={client.last_quotation_at}>{formatClientRecordDate(client.last_quotation_at)}</time>
								: "—";
							return <Fragment key={client.id}>
								<TableRow>
									<TableCell className="pt-2.5 pb-2 pl-3 pr-1 align-top lg:py-2 lg:align-middle">
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="h-7 w-7"
											aria-label={isExpanded ? `Collapse quotations for ${client.name}` : `Expand quotations for ${client.name}`}
											aria-expanded={isExpanded}
											aria-controls={detailId}
											onClick={() => setExpandedClientId(isExpanded ? null : client.id)}
										>
											<ChevronDown aria-hidden="true" className={cn(
												"h-4 w-4 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none",
												isExpanded && "rotate-180",
											)} />
										</Button>
									</TableCell>
									<TableHead scope="row" className="h-auto py-3 font-normal whitespace-normal text-foreground lg:py-2">
										<div className="flex flex-col gap-1 min-w-0">
											<span className="font-semibold text-sm wrap-anywhere">{client.name}</span>
											<div className="flex items-center gap-2 min-h-3">
												<Button variant="ghost" size="sm" className="h-auto p-0 text-xs text-muted-foreground w-fit max-w-full whitespace-normal hover:text-primary" asChild>
													<Link href={`/clients/${client.id}`}>View client and history</Link>
												</Button>
											</div>
											<div className="mt-1 space-y-1 text-xs text-muted-foreground wrap-anywhere lg:hidden">
												<p className="sm:hidden">{client.phone_number || "No phone number"}</p>
												<p>Last quotation {lastQuotation}</p>
												<p>Client since <time dateTime={client.created_at}>{formatClientRecordDate(client.created_at)}</time></p>
											</div>
										</div>
									</TableHead>
									<TableCell className="hidden py-4 whitespace-normal wrap-anywhere sm:table-cell lg:py-2">{client.phone_number || "—"}</TableCell>
									<TableCell className="py-4 text-center tabular-nums lg:py-2" aria-label={`${client.quotation_count} current quotations`}>{client.quotation_count}</TableCell>
									<TableCell className="hidden py-4 lg:table-cell lg:py-2">{lastQuotation}</TableCell>
									<TableCell className="hidden py-4 pr-4 lg:table-cell lg:py-2"><time dateTime={client.created_at}>{formatClientRecordDate(client.created_at)}</time></TableCell>
								</TableRow>
								{isExpanded && <TableRow id={detailId} className="hover:bg-transparent">
									<TableCell colSpan={6} className="p-0 border-b whitespace-normal wrap-anywhere">
										<ClientInquiryPreview clientId={client.id as Id<"clients">}>
											{standaloneQuotations.length > 0 && <ClientExpandedQuotations items={standaloneQuotations.map(quotation => ({
												...quotation,
												kind: "standalone",
												canEdit: true,
											}))} />}
										</ClientInquiryPreview>
									</TableCell>
								</TableRow>}
							</Fragment>;
						})}
					</TableBody>
				</Table>
				<div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-t p-3">
					{(!isFirstPage || !isDone) && (
						<Button variant="outline" size="sm" onClick={handlePreviousPage} disabled={isFirstPage || isLoading} className="gap-1 px-2">
							<ChevronLeft className="size-4" />Previous
						</Button>
					)}
					<span className="col-start-2 min-w-0 text-center text-xs text-muted-foreground tabular-nums">
						{loadStatus === "loaded"
							? isFiltered && total > 0
								? `Showing ${offset + 1}–${Math.min(offset + PAGE_SIZE, total)} of ${total}`
								: `${total} ${total === 1 ? "client" : "clients"}`
							: isLoading ? "Loading…" : "Unavailable"}
					</span>
					{(!isFirstPage || !isDone) && (
						<Button variant="outline" size="sm" onClick={handleNextPage} disabled={isDone || loadStatus !== "loaded"} className="gap-1 px-2">
							Next<ChevronRight className="size-4" />
						</Button>
					)}
				</div>
			</Card>
		</ListPageLayout>
	);
}
