"use client";

import Link from "next/link";
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ArrowUpRight, Building2, Calendar, CalendarDays, CheckCircle2,
  ChevronDown, Clock, ContactRound, FileText, History, Layers, Link2, Minus, Pencil, TrendingDown, TrendingUp,
  UserRound,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Tabs } from "radix-ui";
import { useQuery } from "convex/react";
import { api } from "convex/_generated/api";

import type { QuotationFullDetails } from "~/app/(protected)/quotations/review/[qid]/types";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader } from "~/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "~/components/ui/collapsible";
import { formatQuotationAmount, optionTone, StatusPill } from "~/features/clients/ClientExpandedQuotations";

import { inquiryClosureLabel, inquiryStatusLabel } from "../inquiry-display";
import { revisionDate, savedByLabel } from "../revision-display";
import { issuedPdfSectionId, SavedQuotationPdf } from "./SavedQuotationPdf";
import { SavedRevisionHistory, type RevisionHistory } from "./SavedRevisionHistory";

type ReviewTab = "overview" | "history";
type SourceRevision = { id: string | null; reference: string | null };

const tabClassName = "relative rounded-t-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-surface-hover hover:text-foreground data-[state=active]:bg-surface-raised data-[state=active]:text-primary data-[state=active]:after:absolute data-[state=active]:after:inset-x-2.5 data-[state=active]:after:bottom-0 data-[state=active]:after:h-0.5 data-[state=active]:after:rounded-full data-[state=active]:after:bg-primary sm:px-4";

const travelDateFormatter = new Intl.DateTimeFormat("en-MY", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function travelDate(value: string) {
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) ? travelDateFormatter.format(date) : value;
}

function QuotationTravelDates({ flight }: { flight: QuotationFullDetails["saved_document"]["flight_snapshot"] }) {
  const departure = flight?.departure_date;
  const returnDate = flight?.return_date;

  if (!departure) return returnDate ? <>Return {travelDate(returnDate)}</> : <>Travel dates not recorded</>;
  if (!returnDate) return <>Departure {travelDate(departure)}</>;

  return (
    <span className="inline-flex flex-wrap gap-x-1">
      <span className="whitespace-nowrap">{travelDate(departure)}</span>
      <span aria-hidden="true">→</span>
      <span className="sr-only">to</span>
      <span className="whitespace-nowrap">{travelDate(returnDate)}</span>
    </span>
  );
}

export function QuotationRevisionHeader({ details }: { details: QuotationFullDetails }) {
  const { revision_context: context, saved_document: doc } = details;
  const inquiry = context.inquiry;

  return (
    <header className="min-w-0 space-y-4">
      <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
        <ol role="list" className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <li>
            <Link href="/quotations" className="inline-flex items-center gap-2 rounded-sm hover:text-foreground">
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Quotations
            </Link>
          </li>
          <li aria-hidden="true">/</li>
          <li aria-current="page" className="min-w-0 font-mono font-semibold text-foreground wrap-anywhere">{details.reference_number}</li>
        </ol>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
            <FileText aria-hidden="true" className="size-5" />
          </span>
          <div className="min-w-0 space-y-1">
            {!context.is_current && (
              <p className="text-xs font-medium text-muted-foreground">Historical Revision</p>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 font-mono text-2xl font-bold tracking-tight wrap-anywhere sm:text-3xl">
                {details.reference_number}
              </h1>
              {context.is_current && inquiry ? (
                <StatusPill tone={optionTone[inquiry.status]}>{inquiryStatusLabel[inquiry.status]}</StatusPill>
              ) : (
                <Badge variant="outline" className="bg-surface-raised text-muted-foreground">
                  Saved status <span className="capitalize">{details.status}</span>
                </Badge>
              )}
            </div>
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-sm text-muted-foreground">
              <span className="min-w-0 wrap-anywhere">{doc.package_snapshot?.name || "Package not recorded"}</span>
              <span aria-hidden="true">·</span>
              <QuotationTravelDates flight={doc.flight_snapshot} />
            </p>
          </div>
        </div>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          {inquiry && (
            <Button variant="outline" asChild className={context.is_current && !context.can_append ? "col-span-2 sm:col-span-1" : undefined}>
              <Link href={`/clients/${inquiry.client_id}#inquiry-${inquiry.inquiry_id}`}>
                <ArrowUpRight aria-hidden="true" />
                View Inquiry
              </Link>
            </Button>
          )}
          {!context.is_current ? (
            <Button asChild className={!inquiry ? "col-span-2 sm:col-span-1" : undefined}>
              <Link href={`/quotations/review/${context.current_revision_id}`}>
                <ArrowRight aria-hidden="true" />
                View current revision
              </Link>
            </Button>
          ) : context.can_append && (
            <Button asChild className={!inquiry ? "col-span-2 sm:col-span-1" : undefined}>
              <Link href={`/quotations/edit/${details.id}`}>
                <Pencil aria-hidden="true" />
                Edit Revision
              </Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}

function QuotationRevisionNotice({ children, saved }: { children: ReactNode; saved?: boolean }) {
  return (
    <p role={saved ? "status" : undefined} className="flex items-start gap-2.5 rounded-lg border border-border/60 bg-surface-raised px-4 py-3 text-sm">
      {saved && <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />}
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}

export function SavedRevisionReview({
  details,
  saved = false,
  source,
  initialHistory,
  initialTab = "overview",
}: {
  details: QuotationFullDetails;
  saved?: boolean;
  source: SourceRevision;
  initialHistory?: RevisionHistory;
  initialTab?: ReviewTab;
}) {
  const [activeTab, setActiveTab] = useState<ReviewTab>(initialTab);
  const [overviewVisited, setOverviewVisited] = useState(initialTab === "overview");
  const overviewTab = useRef<HTMLButtonElement>(null);
  const { revision_context: context } = details;
  const queriedHistory = useQuery(
    api.quotationFamilies.history,
    !initialHistory && context.family_id ? { family_id: context.family_id } : "skip",
  );
  const history = initialHistory ?? queriedHistory;
  const inquiry = context.inquiry;
  const readOnlyNotice = inquiry?.status === "closed"
    ? `${inquiryClosureLabel[inquiry.reason]}. This option is read-only.`
    : inquiry?.status === "accepted"
      ? "This accepted option is read-only."
      : history?.family.archived ? "This archived quotation is read-only." : null;

  function activateTab(tab: ReviewTab) {
    if (tab === "overview") setOverviewVisited(true);
    setActiveTab(tab);
  }

  function showOverview(section?: "pdf") {
    flushSync(() => activateTab("overview"));
    if (section === "pdf") {
      const pdf = document.getElementById(issuedPdfSectionId);
      pdf?.focus({ preventScroll: true });
      pdf?.scrollIntoView();
    } else {
      overviewTab.current?.focus();
    }
  }

  return (
    <Tabs.Root
      asChild
      value={activeTab}
      onValueChange={value => activateTab(value === "history" ? "history" : "overview")}
    >
      <article className="workspace-page max-w-7xl space-y-6">
        <div className="space-y-4">
          <QuotationRevisionHeader details={details} />
          <Tabs.List aria-label="Quotation review" className="flex flex-wrap gap-x-1 gap-y-1 border-b border-border/50 sm:gap-x-2">
            <Tabs.Trigger value="overview" ref={overviewTab} className={tabClassName}>Overview</Tabs.Trigger>
            <Tabs.Trigger value="history" className={tabClassName}>Revision History</Tabs.Trigger>
          </Tabs.List>
        </div>
        {(saved || !context.is_current || readOnlyNotice) && (
          <div className="space-y-2">
            {saved && <QuotationRevisionNotice saved>Revision {details.reference_number} saved. PDF preparation has its own status in Overview.</QuotationRevisionNotice>}
            {!context.is_current && <QuotationRevisionNotice>This is an exact saved revision. A newer revision exists. This view is read-only.</QuotationRevisionNotice>}
            {readOnlyNotice && <QuotationRevisionNotice>{readOnlyNotice}</QuotationRevisionNotice>}
          </div>
        )}

        <Tabs.Content value="overview" forceMount={overviewVisited || undefined} hidden={activeTab !== "overview"}>
          <SavedRevisionOverview details={details} source={source} history={history} />
        </Tabs.Content>
        <Tabs.Content value="history">
          <SavedRevisionHistory
            history={history}
            familyCreatedAt={context.family_created_at}
            revisionId={details.id}
            showOverview={showOverview}
          />
        </Tabs.Content>
      </article>
    </Tabs.Root>
  );
}

function SavedRevisionOverview({ details, source, history }: {
  details: QuotationFullDetails;
  source: SourceRevision;
  history?: RevisionHistory;
}) {
  const { revision_context: context, saved_document: doc, items } = details;
  const pdfStatus = useQuery(api.quotationPdfArtifacts.status, { revision_id: context.source_revision_id });
  const pdfState = pdfStatus?.kind ?? "pending";
  const pdfReady = pdfState === "ready";
  const inquiry = context.inquiry;
  const selectedRooms = items.selected_rooms;
  const firstRoomType = selectedRooms[0]?.room_type;
  const pax = selectedRooms.reduce((total, room) => total + room.pax, 0);
  const roomSummary = selectedRooms.length > 1
    ? `${selectedRooms.length} room selections`
    : firstRoomType
      ? /\brooms?\b/i.test(firstRoomType) ? firstRoomType : `${firstRoomType} room`
      : "Room type not recorded";
  const total = formatQuotationAmount(details.total_amount);
  const previousRevision = source.id
    ? history?.revisions.find(revision => revision._id === source.id) ?? null
    : null;
  const priceDelta = previousRevision ? details.total_amount - previousRevision.total_amount : null;
  const priceDeltaPercent = previousRevision && previousRevision.total_amount > 0 && priceDelta !== null
    ? (priceDelta / previousRevision.total_amount) * 100
    : null;
  const TrendIcon = priceDelta === null || priceDelta === 0
    ? Minus
    : priceDelta > 0
      ? TrendingUp
      : TrendingDown;
  const rows = [
    ...selectedRooms.map(item => ({ ...item, name: item.room_type, kind: "Room" })),
    ...items.adds_ons.map(item => ({ ...item, kind: "Add-on" })),
    ...items.discounts.map(item => ({ ...item, kind: "Discount", subtotal: -item.subtotal })),
  ];
  const flight = doc.flight_snapshot;
  const sectors = [
    flight?.departure_sector && `Departure ${flight.departure_sector}`,
    flight?.return_sector && `Return ${flight.return_sector}`,
  ].filter(Boolean).join(" · ");
  const clientName = doc.client_name || "Not recorded";
  const detailFields = [
    {
      icon: UserRound,
      label: "Client",
      value: inquiry?.client_id ? (
        <Link href={`/clients/${inquiry.client_id}`} className="rounded-sm text-primary underline-offset-4 hover:underline">
          {clientName}
        </Link>
      ) : clientName,
    },
    { icon: Layers, label: "Package", value: doc.package_snapshot?.name || "Not recorded" },
    {
      icon: CalendarDays,
      label: "Travel Dates",
      value: (
        <>
          <QuotationTravelDates flight={flight} />
          {sectors && <p className="mt-0.5 text-xs font-normal text-muted-foreground">{sectors}</p>}
        </>
      ),
    },
    { icon: ContactRound, label: "Person in Charge (PIC)", value: doc.pic_name || "Not recorded" },
    { icon: Building2, label: "Branch", value: doc.branch || "Not recorded" },
  ];
  const revisionFields = [
    {
      icon: Link2,
      label: "Source revision",
      value: source.id ? (
        <Link href={`/quotations/review/${source.id}`} className="rounded-sm font-mono text-primary underline-offset-4 hover:underline">
          {source.reference ?? "View source revision"}
        </Link>
      ) : doc.provenance === "legacy_unknown" ? "Not recorded" : "Initial revision",
    },
    { icon: Clock, label: "Revision issued", value: revisionDate(context.revision_issue_date) },
    { icon: Calendar, label: "Earliest retained quotation", value: revisionDate(context.family_created_at) },
    { icon: UserRound, label: "Saved by", value: savedByLabel(details.saved_by_name, doc.saved_by, doc.pic_name) },
  ];

  const totalCard = (
    <Card className="gap-2.5 px-4 py-4 sm:px-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 className="text-xs font-medium text-muted-foreground">Quotation Total</h2>
          <p className="text-2xl font-bold tracking-tight tabular-nums sm:text-3xl">{total}</p>
        </div>
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
          <TrendIcon aria-hidden="true" className="size-4" />
        </span>
      </div>
      {previousRevision && priceDelta !== null ? (
        <div className="space-y-1">
          {priceDelta !== 0 ? (
            <div className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-500/10 px-2 py-0.5 text-xs font-medium text-emerald-700 tabular-nums dark:border-emerald-400/25 dark:text-emerald-300">
              {priceDelta > 0 ? <ArrowUp aria-hidden="true" className="size-3" /> : <ArrowDown aria-hidden="true" className="size-3" />}
              <span>
                {priceDelta > 0 ? "+" : "-"}{formatQuotationAmount(Math.abs(priceDelta))}
                {priceDeltaPercent !== null && ` (${priceDelta > 0 ? "+" : ""}${priceDeltaPercent.toFixed(1)}%)`}
              </span>
            </div>
          ) : (
            <p className="text-xs font-medium text-muted-foreground">No price change</p>
          )}
          <p className="text-xs text-muted-foreground tabular-nums">
            vs previous revision ({formatQuotationAmount(previousRevision.total_amount)})
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground wrap-anywhere">
          {selectedRooms.length > 0 ? `${pax} pax · ${roomSummary}` : "No rooms recorded"}
        </p>
      )}
    </Card>
  );

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_21rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="lg:hidden">{totalCard}</div>

      <div className="min-w-0 space-y-6 lg:col-start-1 lg:row-start-1">
        <SavedQuotationPdf revisionId={details.id} pdfState={pdfState} referenceNumber={details.reference_number} />

        <section aria-labelledby="saved-quotation-items" className={pdfReady ? "md:hidden" : undefined}>
          <Card className="gap-4 py-4 sm:py-5">
            <CardHeader className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-5">
              <h2 id="saved-quotation-items" className="font-semibold">Saved Quotation Items</h2>
              <Badge variant="outline" className="bg-surface-raised text-muted-foreground">
                {rows.length} {rows.length === 1 ? "item" : "items"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4 px-4 sm:px-5">
              {rows.length > 0 ? (
                <ul role="list" className="divide-y divide-border/50 rounded-lg border border-border/50 bg-surface-raised/70">
                  {rows.map(row => (
                    <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-3 py-3 text-sm sm:px-4">
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-medium wrap-anywhere">{row.name || "Not recorded"}</p>
                        <p className="text-xs text-muted-foreground">
                          {row.kind} <span aria-hidden="true">·</span>{" "}
                          <span className="inline-block tabular-nums">{formatQuotationAmount(row.price)} × {row.pax}</span>
                        </p>
                      </div>
                      <span className="ml-auto text-right font-semibold whitespace-nowrap tabular-nums">
                        {formatQuotationAmount(row.subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-sm text-muted-foreground">No items recorded.</p>}
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 font-semibold">
                <span>Total</span>
                <span className="ml-auto text-lg tabular-nums">{total}</span>
              </div>
              <div className="space-y-1 border-t border-border/60 pt-3">
                <h3 className="text-sm font-medium">Notes</h3>
                <p className="text-sm whitespace-pre-wrap text-muted-foreground wrap-anywhere">{details.notes || "No notes saved."}</p>
              </div>
            </CardContent>
          </Card>
        </section>
      </div>

      <aside aria-label="Quotation summary" className="min-w-0 space-y-4 lg:col-start-2 lg:row-start-1">
        <div className="hidden lg:block">{totalCard}</div>

        {pdfReady && details.notes.trim() && (
          <Card className="hidden gap-2 px-4 py-4 sm:px-5 md:flex">
            <h2 className="font-semibold">Notes</h2>
            <p className="text-sm whitespace-pre-wrap text-muted-foreground wrap-anywhere">{details.notes}</p>
          </Card>
        )}

        <Card className="gap-2 py-4">
          <CardHeader className="px-4 sm:px-5">
            <h2 className="font-semibold">Quotation Details</h2>
          </CardHeader>
          <CardContent className="px-4 sm:px-5">
            <dl className="divide-y divide-border/50 text-sm">
              {detailFields.map(({ icon: Icon, label, value }) => (
                <div key={label} className="relative py-2.5 pl-6.5 last:pb-0">
                  <dt className="text-xs text-muted-foreground">
                    <Icon aria-hidden="true" className="absolute top-3 left-0 size-4" />
                    {label}
                  </dt>
                  <dd className="mt-0.5 font-medium wrap-anywhere">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        <Collapsible asChild>
          <Card className="gap-0 py-0">
            <h2 className="font-semibold">
              <CollapsibleTrigger className="group flex w-full items-center gap-2.5 rounded-xl px-4 py-3.5 text-left text-sm transition-colors hover:bg-surface-hover sm:px-5">
                <History aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                Revision Information
                <ChevronDown aria-hidden="true" className="ml-auto size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none" />
              </CollapsibleTrigger>
            </h2>
            <CollapsibleContent className="space-y-3 border-t border-border/50 px-4 py-3.5 sm:px-5">
              <p className="text-xs text-muted-foreground">All times in Kuala Lumpur (MYT)</p>
              <dl className="divide-y divide-border/40 text-sm">
                {revisionFields.map(({ icon: Icon, label, value }) => (
                  <div key={label} className="group/field relative py-2.5 pl-6.5 first:pt-0 last:pb-0">
                    <dt className="text-xs text-muted-foreground">
                      <Icon aria-hidden="true" className="absolute top-3 left-0 size-4 group-first/field:top-0.5" />
                      {label}
                    </dt>
                    <dd className="mt-0.5 font-medium wrap-anywhere">{value}</dd>
                  </div>
                ))}
              </dl>
              {doc.provenance === "legacy_unknown" && (
                <QuotationRevisionNotice>
                  Legacy provenance is unknown. This retained history does not establish a complete history before migration. Missing values remain not recorded.
                </QuotationRevisionNotice>
              )}
            </CollapsibleContent>
          </Card>
        </Collapsible>
      </aside>
    </div>
  );
}
