"use client";

import { ArrowLeft, Calendar, ChevronDown, Eye, FileText, History, Layers, PencilIcon, Phone, Plus, User } from "lucide-react";
import Link from "next/link";
import type { Id } from "convex/_generated/dataModel";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader } from "~/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible";
import { StaffPageColumn } from "~/components/ui/list-page-layout";
import { formatClientRecordDate, formatQuotationAmount } from "./ClientExpandedQuotations";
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

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
	draft:      "secondary",
	sent:       "outline",
	accepted:   "default",
	revised:    "outline",
	superseded: "secondary",
	rejected:   "destructive",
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
						<Link href="/clients" className="inline-flex items-center gap-2 rounded-sm text-muted-foreground hover:text-primary">
							<ArrowLeft aria-hidden="true" className="size-4" />
							Clients
						</Link>
					</li>
					<li aria-hidden="true" className="text-muted-foreground">/</li>
					<li aria-current="page" className="min-w-0 font-medium wrap-anywhere">{client.name}</li>
				</ol>
			</nav>

			<section className="space-y-4" aria-label="Client summary">
				<div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
					<div className="flex min-w-0 items-center gap-3">
						<div aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-sm font-semibold tracking-wide sm:size-12 sm:text-base">
							{initials || <User className="size-5 text-muted-foreground" />}
						</div>
						<div className="min-w-0">
							<h1 className="text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">{client.name}</h1>
							{client.phone_number && (
								<div className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
									<Phone aria-hidden="true" className="size-3.5 shrink-0" />
									<span className="wrap-anywhere">{client.phone_number}</span>
								</div>
							)}
						</div>
					</div>
					<Button asChild className="w-full md:w-auto">
						<Link href={createQuotationHref}>
							<Plus aria-hidden="true" className="size-4" />
							Create Quotation
						</Link>
					</Button>
				</div>
				<Card className="py-0 sm:py-3">
					<dl className="grid grid-cols-1 divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
						{metrics.map(({ label, icon: Icon, value }) => (
							<div key={label} className="relative min-w-0 py-3 pr-4 pl-13 sm:py-1 sm:pr-5 sm:pl-14">
								<dt className="text-xs text-muted-foreground">
									<Icon aria-hidden="true" className="absolute top-1/2 left-4 size-5 -translate-y-1/2 sm:left-5" />
									{label}
								</dt>
								<dd className="mt-0.5 text-lg font-bold tracking-tight wrap-anywhere tabular-nums sm:text-xl">{value}</dd>
							</div>
						))}
					</dl>
				</Card>
			</section>

			<InquiryComparison key={client.id} clientId={client.id as Id<"clients">} />

			{(standaloneQuotations.length > 0 || client.quotations.length === 0) && <Card className="gap-4 py-4 sm:py-5">
				<CardHeader className="px-4 sm:px-5">
					<h2 className="text-lg font-semibold tracking-tight">Current Quotations ({standaloneQuotations.length})</h2>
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
						<ol role="list" className="divide-y divide-border/50 rounded-lg border border-border/50 bg-surface-raised/70">
							{standaloneQuotations.map((q) => (
								<li key={q.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-2 px-3.5 py-3.5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:px-4">
									<span className="flex size-9 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
										<FileText aria-hidden="true" className="size-4" />
									</span>
									<div className="min-w-0 space-y-1">
										<p className="text-sm font-semibold wrap-anywhere">{q.package_name}</p>
										<div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
											<Link href={`/quotations/review/${q.id}`} className="rounded-sm font-mono font-semibold text-primary wrap-anywhere hover:underline">
												{q.quotation_number}
											</Link>
											{q.package_year && <><span aria-hidden="true">·</span><span>{q.package_year}</span></>}
										</div>
										<p className="text-xs text-muted-foreground wrap-anywhere">
											PIC: {q.pic_name} <span aria-hidden="true">·</span>{" "}
											<time dateTime={q.created_at} className="tabular-nums">{formatClientRecordDate(q.created_at)}</time>
										</p>
									</div>
									<div className="col-span-2 flex flex-wrap items-center justify-end gap-2.5 sm:col-span-1">
										<div className="flex flex-col items-end gap-1 text-right">
											<Badge variant={STATUS_VARIANT[q.status] ?? "secondary"}>
												{q.status.charAt(0).toUpperCase() + q.status.slice(1)}
											</Badge>
											<p className="text-sm font-bold tabular-nums sm:text-base">{formatQuotationAmount(q.total_amount)}</p>
										</div>
										<div className="flex gap-1.5">
											<Button variant="outline" size="icon-sm" asChild>
												<Link href={`/quotations/review/${q.id}`} aria-label={`Preview quotation ${q.quotation_number}`} title="Preview quotation">
													<Eye aria-hidden="true" />
												</Link>
											</Button>
											<Button variant="outline" size="icon-sm" asChild>
												<Link href={`/quotations/edit/${q.id}`} aria-label={`Edit quotation ${q.quotation_number}`} title="Edit quotation">
													<PencilIcon aria-hidden="true" />
												</Link>
											</Button>
										</div>
									</div>
								</li>
							))}
						</ol>
					)}
				</CardContent>
			</Card>}
			<Collapsible asChild>
				<Card className="gap-0 py-0">
					<h2>
						<CollapsibleTrigger className="group flex w-full cursor-pointer items-center gap-3 rounded-xl px-4 py-4 text-left hover:bg-muted/40 sm:px-5">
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
												<p className="text-xs text-muted-foreground wrap-anywhere">{formatQuotationAmount(q.total_amount)} · {formatClientRecordDate(q.created_at)}{q.archived ? " · Family archived" : " · Historical revision"}</p>
											</div>
											<Button variant="outline" size="sm" asChild><Link href={`/quotations/review/${q.id}`}>View saved revision</Link></Button>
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
