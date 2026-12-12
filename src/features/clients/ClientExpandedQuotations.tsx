import Link from "next/link";
import { Check } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Separator } from "~/components/ui/separator";
import { inquiryStatusLabel } from "~/features/quotation/inquiry-display";
import { cn } from "~/lib/utils";

type QuotationSummary = {
	id: string;
	quotation_number: string;
	package_name: string;
	package_year: string | null;
	total_amount: number;
	canEdit: boolean;
	created_at?: string;
	updated_at?: string;
	hijri_year?: string | null;
};

type InquiryStatus = keyof typeof inquiryStatusLabel;

export type ClientExpandedQuotation = QuotationSummary & (
	| {
		kind: "standalone";
		pic_name: string;
		branch?: string;
		status: string;
		created_at: string;
	}
	| {
		kind: "inquiry";
		departure_date: string | null;
		return_date: string | null;
		status: InquiryStatus;
		closureLabel: string | null;
	}
);

const STATUS_VARIANT: Record<string, "default" | "secondary" | "destructive" | "outline"> = {
	active: "secondary",
	closed: "outline",
	draft: "secondary",
	sent: "outline",
	accepted: "default",
	revised: "outline",
	superseded: "secondary",
	rejected: "destructive",
};

export type Tone = "open" | "accepted" | "closed";

const toneClass: Record<Tone, string> = {
	open: "border-emerald-600/25 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:text-emerald-300",
	accepted: "border-primary/30 bg-primary/10 text-primary",
	closed: "border-border bg-muted text-muted-foreground",
};

export const optionTone: Record<InquiryStatus, Tone> = {
	active: "open", accepted: "accepted", closed: "closed",
};

export function StatusPill({ tone, children }: { tone: Tone; children: string }) {
	return <Badge variant="outline" className={cn("gap-1.5", toneClass[tone])}>
		{tone === "accepted" ? <Check aria-hidden="true" strokeWidth={3} />
			: <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
		{children}
	</Badge>;
}

const currency = new Intl.NumberFormat("ms-MY", { style: "currency", currency: "MYR" });
const umrahMonthFormatter = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

export function formatQuotationAmount(amount: number) {
	return currency.format(amount).replaceAll("\u00a0", " ");
}

export function formatClientRecordDate(iso: string) {
	const date = new Date(iso);
	return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}`;
}

function quotationHijriYear(reference: string): string | null {
	return /^([^-]+)-\d{4}(?:-R\d+)?$/.exec(reference)?.[1] ?? null;
}

function formatUmrahDate(value: string) {
	const date = new Date(`${value}T00:00:00Z`);
	if (!Number.isFinite(date.getTime())) return value;
	const day = String(date.getUTCDate()).padStart(2, "0");
	const month = umrahMonthFormatter.format(date).toUpperCase();
	return `${day} ${month} ${date.getUTCFullYear()}`;
}

function UmrahDates({ departure, returnDate }: { departure: string | null; returnDate: string | null }) {
	if (!departure || !returnDate) {
		if (departure) return <>Departure {formatUmrahDate(departure)}</>;
		if (returnDate) return <>Return {formatUmrahDate(returnDate)}</>;
		return <>Dates not recorded</>;
	}

	return <>{formatUmrahDate(departure)} <span className="text-muted-foreground">–</span> {formatUmrahDate(returnDate)}</>;
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
	return <p className={cn("text-[11px] font-semibold uppercase tracking-wide text-muted-foreground mb-1.5", className)}>
		{children}
	</p>;
}

function ExpandedQuotation({ item }: { item: ClientExpandedQuotation }) {
	const closed = item.kind === "inquiry" && item.status === "closed";
	const reviewUrl = `/quotations/review/${item.id}`;
	const hijriYear = item.hijri_year ?? quotationHijriYear(item.quotation_number);

	return <div className="grid grid-cols-2 gap-4 rounded-lg border bg-card p-3 wrap-anywhere @lg:grid-cols-4 @2xl:grid-cols-[1.55fr_1.5fr_1.15fr_0.8fr_1fr] @2xl:p-4">
		<div className="col-span-2 @lg:col-span-4 @2xl:col-span-1">
			<SectionLabel>Quotation</SectionLabel>
			<p className={cn("text-sm font-medium wrap-anywhere", closed && "text-muted-foreground")}>
				{item.package_name}
			</p>
			<div className="flex flex-wrap items-baseline gap-x-2">
				<Link href={reviewUrl} className="font-mono text-xs font-semibold text-primary wrap-anywhere hover:underline">
					{item.quotation_number}
				</Link>
				{item.package_year && <span className="text-xs text-muted-foreground">{item.package_year}</span>}
			</div>
			<div className="mt-2 flex flex-wrap items-center gap-2">
				<Button variant="outline" size="sm" className="text-xs" asChild>
					<Link href={reviewUrl} aria-label={`Preview quotation ${item.quotation_number}`}>Preview</Link>
				</Button>
				{item.canEdit && (
					<Button variant="outline" size="sm" className="text-xs" asChild>
						<Link href={`/quotations/edit/${item.id}`} aria-label={`Edit quotation ${item.quotation_number}`}>Edit</Link>
					</Button>
				)}
			</div>
		</div>
		{item.kind === "standalone" ? <div className="wrap-anywhere">
			<SectionLabel>PIC &amp; Branch</SectionLabel>
			<div className="space-y-0.5">
				<p className="text-sm">{item.pic_name}</p>
				{item.branch && <p className="text-xs text-muted-foreground">{item.branch}</p>}
			</div>
		</div> : <div>
			<SectionLabel>Umrah Dates</SectionLabel>
			<div className="space-y-0.5">
				<p className="text-sm text-balance wrap-anywhere">
					<UmrahDates departure={item.departure_date} returnDate={item.return_date} />
				</p>
				{item.closureLabel && <p className="text-xs text-muted-foreground">{item.closureLabel}</p>}
			</div>
		</div>}
		<div>
			<SectionLabel>Record Info</SectionLabel>
			<div className="space-y-0.5">
				{item.created_at && <p className="text-xs text-muted-foreground">
					Created: <span className="text-foreground">{formatClientRecordDate(item.created_at)}</span>
				</p>}
				{item.updated_at && <p className="text-xs text-muted-foreground">
					Updated: <span className="text-foreground">{formatClientRecordDate(item.updated_at)}</span>
				</p>}
				{hijriYear && <p className="text-xs text-muted-foreground">
					Year: <span className="text-foreground">{hijriYear}</span>
				</p>}
				{!item.created_at && !item.updated_at && !hijriYear && <p className="text-xs text-muted-foreground">—</p>}
			</div>
		</div>
		<div>
			<SectionLabel>Status</SectionLabel>
			{item.kind === "standalone" ? <Badge variant={STATUS_VARIANT[item.status] ?? "secondary"}>
				{item.status.charAt(0).toUpperCase() + item.status.slice(1)}
			</Badge> : <StatusPill tone={optionTone[item.status]}>{inquiryStatusLabel[item.status]}</StatusPill>}
		</div>
		<div className="text-right">
			<SectionLabel>Amount</SectionLabel>
			<p className={cn("text-sm font-mono font-semibold tabular-nums wrap-anywhere", closed && "font-medium text-muted-foreground")}>
				{formatQuotationAmount(item.total_amount)}
			</p>
		</div>
	</div>;
}

export function ClientExpandedQuotations({ items }: { items: ClientExpandedQuotation[] }) {
	return items.map((item, index) => <Fragment key={item.id}>
		{index > 0 && <Separator />}
		<ExpandedQuotation item={item} />
	</Fragment>);
}
