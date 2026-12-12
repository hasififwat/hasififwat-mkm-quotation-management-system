"use client";

import { ArrowLeft, Calendar, ChevronDown, FileText, History, Layers, Phone, Plus, User } from "lucide-react";
import Link from "next/link";
import type { Id } from "convex/_generated/dataModel";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader } from "~/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible";
import { StaffPageColumn } from "~/components/ui/list-page-layout";
import { ClientExpandedQuotations, formatClientRecordDate, formatQuotationAmount } from "./ClientExpandedQuotations";
import InquiryComparison from "./InquiryComparison";

type ClientQuotation = {
	id: string;
	quotation_number: string;
	status: string;
	total_amount: number;
	package_name: string;
	package_year: string | null;
	pic_name: string;
	branch: string;
	created_at: string;
	updated_at: string;
	client_name: string;
	archived: boolean;
	current_revision_id: string | null;
	inquiry_id?: Id<"inquiries">;
};

type ClientDetail = {
	id: string;
	name: string;
	phone_number?: string;
	created_at: string;
	updated_at: string;
	quotations: ClientQuotation[];
	historical_quotations: ClientQuotation[];
	total_quoted_value: number;
};

const clientSinceDate = new Intl.DateTimeFormat("en-GB", {
	day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
});

export default function ClientDetailPage({ client }: { client: ClientDetail }) {
	const initials = client.name.trim().split(/\s+/).slice(0, 2)
		.map(part => Array.from(part.toUpperCase())[0]).join("");
	const createQuotationHref = `/quotations/create?client_id=${client.id}`;
	const standaloneQuotations = client.quotations.filter(quotation => !quotation.inquiry_id);
	const createdAt = new Date(client.created_at);
	const metrics = [
		{ label: "Quotations", icon: FileText, value: client.quotations.length },
		{ label: "Current Quoted Value", icon: Layers, value: formatQuotationAmount(client.total_quoted_value) },
		{
			label: "Client Since",
			icon: Calendar,
			value: Number.isFinite(createdAt.getTime())
				? <time dateTime={client.created_at}>{clientSinceDate.format(createdAt)}</time>
				: "Not recorded",
		},
	];

	return (
		<StaffPageColumn>
			<nav aria-label="Breadcrumb">
				<ol className="flex items-center gap-2.5 text-sm">
					<li className="shrink-0">
						<Link href="/clients" className="inline-flex scroll-mt-24 items-center gap-2 rounded-sm text-muted-foreground hover:text-primary">
							<ArrowLeft aria-hidden="true" className="size-4" />
							Clients
						</Link>
					</li>
					<li aria-hidden="true" className="text-muted-foreground">/</li>
					<li aria-current="page" className="min-w-0 font-medium wrap-anywhere">{client.name}</li>
				</ol>
			</nav>

			<section className="@container space-y-4" aria-label="Client summary">
				<div className="flex flex-col justify-between gap-4 @lg:flex-row @lg:items-center">
					<div className="flex min-w-0 items-center gap-3">
						<div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-sm font-semibold tracking-wide sm:size-12 sm:text-base">
							{initials || <User className="size-5 text-muted-foreground" />}
						</div>
						<div className="min-w-0">
							<h1 className="text-xl font-bold tracking-tight wrap-anywhere md:text-2xl">{client.name}</h1>
							{client.phone_number && (
								<div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
									<Phone aria-hidden="true" className="size-3.5 shrink-0" />
									<span className="wrap-anywhere">{client.phone_number}</span>
								</div>
							)}
						</div>
					</div>
					<Button asChild className="w-full scroll-mt-24 @lg:w-auto">
						<Link href={createQuotationHref}>
							<Plus aria-hidden="true" className="size-4" />
							Create Quotation
						</Link>
					</Button>
				</div>
				<Card className="py-0 @min-[40rem]:py-3">
					<dl className="grid grid-cols-1 divide-y divide-border @min-[40rem]:grid-cols-3 @min-[40rem]:divide-x @min-[40rem]:divide-y-0">
						{metrics.map(({ label, icon: Icon, value }) => (
							<div key={label} className="relative flex min-w-0 flex-wrap items-center justify-between gap-x-3 py-3 pr-4 pl-13 @min-[40rem]:block @min-[40rem]:py-1 @min-[40rem]:pr-5 @min-[40rem]:pl-14">
								<dt className="text-xs text-muted-foreground">
									<Icon aria-hidden="true" className="absolute top-1/2 left-4 size-5 -translate-y-1/2 @min-[40rem]:left-5" />
									{label}
								</dt>
								<dd className="mt-0.5 text-base font-bold tracking-tight wrap-anywhere tabular-nums @min-[40rem]:text-xl">{value}</dd>
							</div>
						))}
					</dl>
				</Card>
			</section>

			<InquiryComparison key={client.id} clientId={client.id as Id<"clients">} />

			{(standaloneQuotations.length > 0 || client.quotations.length === 0) && <Card className="gap-4 py-4 sm:py-5">
				<CardHeader className="px-4 sm:px-5">
					<h2 className="text-lg font-semibold tracking-tight">Standalone Quotations ({standaloneQuotations.length})</h2>
				</CardHeader>
				<CardContent className="px-4 sm:px-5">
					{standaloneQuotations.length === 0 ? (
						<div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border/50 bg-surface-raised/70 px-4 py-8 text-center text-muted-foreground">
							<p className="text-sm">No current quotations for this client.</p>
							<Button asChild size="sm" variant="outline">
								<Link href={createQuotationHref}>Create first quotation</Link>
							</Button>
						</div>
					) : (
						<ol role="list" className="@container space-y-3 [&_a]:scroll-mt-24">
							{standaloneQuotations.map(quotation => (
								<li key={quotation.id}>
									<ClientExpandedQuotations items={[{ ...quotation, kind: "standalone", canEdit: true }]} />
								</li>
							))}
						</ol>
					)}
				</CardContent>
			</Card>}
			<Collapsible asChild>
				<Card className="gap-0 py-0 [&_a]:scroll-mt-24">
					<h2>
						<CollapsibleTrigger className="group flex w-full scroll-mt-24 data-[state=open]:bg-accent cursor-pointer items-center gap-3 rounded-xl px-4 py-4 text-left hover:bg-surface-hover sm:px-5">
							<span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
								<History aria-hidden="true" className="size-4" />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block text-base font-semibold tracking-tight">Historical and Archived Revisions ({client.historical_quotations.length})</span>
								<span className="mt-0.5 block text-sm text-muted-foreground">These revisions are excluded from current quoted value.</span>
							</span>
							<ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
						</CollapsibleTrigger>
					</h2>
					<CollapsibleContent>
						<CardContent className="border-t px-4 py-4 sm:px-5">
							{client.historical_quotations.length === 0 ? <p className="text-sm text-muted-foreground">No historical revisions.</p> : (
								<ul role="list" className="divide-y divide-border">
									{client.historical_quotations.map(q => (
										<li key={q.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
											<div className="min-w-0 space-y-1">
												<Link href={`/quotations/review/${q.id}`} className="rounded-sm font-mono text-sm font-semibold text-primary wrap-anywhere hover:underline">{q.quotation_number}</Link>
												<p className="text-sm wrap-anywhere">{q.client_name} · {q.package_name}</p>
												<p className="text-xs text-muted-foreground tabular-nums">{formatClientRecordDate(q.created_at)}</p>
											</div>
											<div className="flex flex-wrap items-center gap-3">
												<div className="min-w-0 space-y-1">
													<Badge variant="outline">{q.archived ? "Family archived" : "Historical revision"}</Badge>
													<p className="text-sm font-semibold tabular-nums wrap-anywhere">{formatQuotationAmount(q.total_amount)}</p>
												</div>
												<Button variant="outline" size="sm" asChild>
													<Link href={`/quotations/review/${q.id}`} aria-label={`View saved revision ${q.quotation_number}`}>View saved revision</Link>
												</Button>
											</div>
										</li>
									))}
								</ul>
							)}
						</CardContent>
					</CollapsibleContent>
				</Card>
			</Collapsible>
		</StaffPageColumn>
	);
}
