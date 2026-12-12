"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { BellRing, Calendar, CalendarDays, Check, Clock, Eye, FileText, Info, MoreHorizontal, Pencil, Undo2, XCircle } from "lucide-react";
import { useMutation, useQueries, useQuery } from "convex/react";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { api } from "convex/_generated/api";
import type { Id } from "convex/_generated/dataModel";
import { Button } from "~/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "~/components/ui/card";
import { Checkbox } from "~/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "~/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "~/components/ui/dropdown-menu";
import { ListStatus } from "~/components/ui/list-controls";
import { Separator } from "~/components/ui/separator";
import { Skeleton } from "~/components/ui/skeleton";
import { inquiryClosureLabel, inquiryStatusLabel } from "~/features/quotation/inquiry-display";
import { revisionDate } from "~/features/quotation/revision-display";
import { cn } from "~/lib/utils";
import { ClientExpandedQuotations, formatQuotationAmount, optionTone, SectionLabel, StatusPill, type Tone } from "./ClientExpandedQuotations";

type Inquiry = FunctionReturnType<typeof api.inquiries.forClient>["inquiries"][number];
type Option = Inquiry["options"][number];
type Command = FunctionArgs<typeof api.inquiries.act>["command"];
type Intent = { inquiry: Inquiry; command: Command; option?: Option; requestKey: string };

const actionCopy = {
  accept: { title: "Accept quotation", description: "This accepts the saved revision below and closes the other active options.", success: "Quotation accepted" },
  close_option: { title: "Close option", description: "This quotation becomes read-only. The Inquiry stays open.", success: "Option closed" },
  close: { title: "Close Inquiry", description: "This closes all remaining options without accepting a quotation.", success: "Inquiry closed" },
  undo_acceptance: { title: "Undo acceptance", description: "This reopens the Inquiry and restores the accepted quotation and the options closed by its acceptance.", success: "Inquiry reopened" },
  follow_up: { title: "Record follow-up", description: "This restarts the 14-day inactivity countdown.", success: "Follow-up recorded" },
};

const currency = new Intl.NumberFormat("ms-MY", { style: "currency", currency: "MYR" });

function Countdown({ deadline, serverNow }: { deadline: number; serverNow: number }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const tick = window.setInterval(() => setElapsed(performance.now() - started), 1000);
    return () => window.clearInterval(tick);
  }, []);

  const minutes = Math.ceil((deadline - serverNow - elapsed) / 60_000);
  const urgent = minutes <= 3 * 1440;
  const [amount, unit] = minutes >= 1440 ? [Math.ceil(minutes / 1440), "day"]
    : minutes >= 60 ? [Math.ceil(minutes / 60), "hour"] : [minutes, "minute"];
  return <span className={cn("inline-flex items-center gap-1", urgent && "text-amber-700 dark:text-amber-400")}>
    <Clock aria-hidden="true" className="size-3 shrink-0" />
    {minutes <= 0 ? "Closing due to inactivity…" : `Closes in ${amount} ${unit}${amount === 1 ? "" : "s"}`}
  </span>;
}

function InquiryAction({ intent, onDismiss }: { intent: Intent; onDismiss: () => void }) {
  const act = useMutation(api.inquiries.act);
  const [verified, setVerified] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<{ text: string; rejected: boolean } | null>(null);
  const sending = useRef(false);
  const copy = actionCopy[intent.command.type];
  const accepting = intent.command.type === "accept";
  const terms = useQuery(api.quotations.getQuotationFullDetails, accepting && intent.option
    ? { target_quotation_id: intent.option.revision_id } : "skip");
  const reviewable = terms?.revision_context.is_current && terms.revision_context.inquiry?.status === "active" &&
    terms.revision_context.inquiry.cycle === intent.inquiry.cycle;

  async function confirm() {
    if (sending.current) return;
    sending.current = true;
    setPending(true);
    setError(null);
    try {
      await act({
        inquiry_id: intent.inquiry.id, expected_cycle: intent.inquiry.cycle,
        request_key: intent.requestKey, command: intent.command,
      });
      toast.success(copy.success);
      onDismiss();
    } catch (failure) {
      const message = failure instanceof ConvexError && typeof failure.data === "object" &&
        typeof failure.data?.message === "string" ? failure.data.message : null;
      setError(message ? { text: message, rejected: true } : {
        text: "Could not confirm the Inquiry action. Retry to recover the same action.", rejected: false,
      });
    } finally {
      setPending(false);
      sending.current = false;
    }
  }

  return <Dialog open onOpenChange={open => { if (!open && !pending) onDismiss(); }}>
    <DialogContent className="max-h-[85dvh] overflow-y-auto wrap-anywhere sm:max-w-xl" showCloseButton={false}>
      <DialogHeader>
        <DialogTitle>{copy.title}{intent.option ? ` ${intent.option.reference}` : ""}</DialogTitle>
        <DialogDescription>{copy.description}</DialogDescription>
      </DialogHeader>
      {accepting && <>
        {terms === undefined ? <p role="status">Loading the saved terms…</p>
          : !reviewable || !terms ? <p role="alert">This option changed. Close this dialog and review the current option.</p>
            : <div className="grid gap-3">
              <div className="space-y-1 rounded-md border p-3">
                <p className="font-medium">{terms.saved_document.package_snapshot?.name ?? "Package unavailable"}</p>
                {terms.selected_flight && <p>{terms.selected_flight.departure_date} {terms.selected_flight.departure_sector} to {terms.selected_flight.return_date} {terms.selected_flight.return_sector}</p>}
                <ul className="divide-y">
                  {terms.saved_document.items.map((item, index) => <li key={index} className="flex flex-wrap justify-between gap-x-3 py-1">
                    <span>{item.description} × {item.quantity}</span><span>{currency.format(item.unit_price * item.quantity)}</span>
                  </li>)}
                </ul>
                <p className="font-medium">Total {currency.format(terms.total_amount)}</p>
                {terms.notes && <p className="whitespace-pre-wrap break-words">{terms.notes}</p>}
              </div>
              <Link className="underline" href={`/quotations/review/${terms.id}`} target="_blank" rel="noreferrer">View full saved terms and PDF in a new tab</Link>
              <label className="flex items-start gap-2">
                <Checkbox checked={verified} onCheckedChange={value => setVerified(value === true)} />
                <span>I verified that the client accepted these exact saved terms.</span>
              </label>
            </div>}
      </>}
      {error && <p role="alert" className="text-destructive">{error.text}</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDismiss} disabled={pending}>{error?.rejected ? "Close" : "Cancel"}</Button>
        <Button type="button" onClick={confirm} disabled={pending || error?.rejected || (accepting && !error && (!verified || !reviewable))}>
          {pending ? "Saving…" : error && !error.rejected ? "Retry this action" : copy.title}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

function InquiryOptionActions({ option, canManage, onReview }: {
  option: Option;
  canManage: boolean;
  onReview: (command: Command) => void;
}) {
  const reviewAfterClose = useRef<(() => void) | null>(null);

  function select(type: "accept" | "close_option") {
    reviewAfterClose.current = () => onReview({
      type, family_id: option.family_id, expected_revision_id: option.revision_id,
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="icon-sm" aria-label={`Actions for ${option.reference}`}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={() => {
        const review = reviewAfterClose.current;
        reviewAfterClose.current = null;
        review?.();
      }}>
        <DropdownMenuItem asChild>
          <Link href={`/quotations/review/${option.revision_id}`}><Eye aria-hidden="true" />View quotation</Link>
        </DropdownMenuItem>
        {canManage && <>
          <DropdownMenuItem asChild>
            <Link href={`/quotations/edit/${option.revision_id}`}><Pencil aria-hidden="true" />Edit quotation</Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => select("accept")}><Check aria-hidden="true" />Review to accept</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => select("close_option")}><XCircle aria-hidden="true" />Close option</DropdownMenuItem>
        </>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const travelDateFormatter = new Intl.DateTimeFormat("en-MY", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

function travelDate(value: string | null | undefined) {
  if (!value) return "Not recorded";
  const date = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(date.getTime())) return value;
  return travelDateFormatter.format(date);
}

function TravelDates({ departure, returnDate }: { departure?: string | null; returnDate?: string | null }) {
  if (!departure || !returnDate) {
    if (departure) return <>Departure {travelDate(departure)}</>;
    if (returnDate) return <>Return {travelDate(returnDate)}</>;
    return <>Dates not recorded</>;
  }

  return <span className="inline-flex flex-wrap gap-x-1">
    <span className="whitespace-nowrap">{travelDate(departure)}</span>
    <span aria-hidden="true">→</span>
    <span className="sr-only">to</span>
    <span className="whitespace-nowrap">{travelDate(returnDate)}</span>
  </span>;
}

function InquiryQuotationList({ options, actionsEnabled, onReview }: {
  options: Option[];
  actionsEnabled: boolean;
  onReview: (option: Option, command: Command) => void;
}) {
  if (options.length === 0) return <p className="text-sm text-muted-foreground">No quotations in this Inquiry.</p>;

  return <ul role="list" aria-label="Quotations" className="@container divide-y divide-border/50 overflow-hidden rounded-lg border border-border/50 bg-surface-raised/70">
    {options.map(option => {
      const canManage = actionsEnabled && option.status === "active";
      const closed = option.status === "closed";
      const closureLabel = closed ? inquiryClosureLabel[option.reason] : null;

      return <li key={option.family_id} className={cn(
        "relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-2.5 gap-y-2 px-3.5 py-3.5 sm:px-4 @min-[23rem]:grid-cols-[auto_minmax(0,1fr)_auto_auto] @min-[23rem]:gap-x-3",
        option.status === "accepted" && "bg-primary/5 before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary",
      )}>
        <span className="hidden @min-[23rem]:flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-muted/50 text-muted-foreground">
          <FileText aria-hidden="true" className="size-4" />
        </span>

        <div className="col-span-3 min-w-0 space-y-1 @min-[23rem]:col-span-1">
          <p className={cn("text-sm font-semibold wrap-anywhere", closed && "text-muted-foreground")}>
            {option.package_name || "Package unavailable"}
          </p>
          <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground">
            <Link href={`/quotations/review/${option.revision_id}`} aria-label={`Preview quotation ${option.reference}`}
              className="rounded-sm font-mono font-semibold text-primary wrap-anywhere hover:underline">
              {option.reference}
            </Link>
            {option.package_year && <><span aria-hidden="true">·</span><span>{option.package_year}</span></>}
          </div>
          <div className="flex items-start gap-1.5 text-xs text-muted-foreground tabular-nums">
            <CalendarDays aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            <TravelDates departure={option.departure_date} returnDate={option.return_date} />
          </div>
          {closureLabel && <p className="flex items-start gap-1.5 text-xs text-muted-foreground wrap-anywhere">
            <Info aria-hidden="true" className="mt-px size-3.5 shrink-0" />
            {closureLabel}
          </p>}
        </div>

        <div className="col-span-2 flex min-w-0 flex-wrap items-center justify-between gap-1 wrap-anywhere @min-[23rem]:col-span-1 @min-[23rem]:col-start-3 @min-[23rem]:flex-col @min-[23rem]:items-end">
          <StatusPill tone={optionTone[option.status]}>{inquiryStatusLabel[option.status]}</StatusPill>
          <p className={cn("text-sm font-bold tabular-nums sm:text-base", closed && "text-muted-foreground")}>
            {formatQuotationAmount(option.total_amount)}
          </p>
        </div>

        <div className="self-center justify-self-end">
          <InquiryOptionActions option={option} canManage={canManage} onReview={command => onReview(option, command)} />
        </div>
      </li>;
    })}
  </ul>;
}

function selectPreviewInquiry(inquiries: Inquiry[]): Inquiry | null {
  let latestClosed: Inquiry | null = null;
  for (const inquiry of inquiries) {
    if (!inquiry.outcome) return inquiry;
    if (!latestClosed?.outcome || inquiry.outcome.at > latestClosed.outcome.at) latestClosed = inquiry;
  }
  return latestClosed;
}

function useClientInquiries(clientId: Id<"clients">): FunctionReturnType<typeof api.inquiries.forClient> | Error | undefined {
  const queries = useMemo(() => ({
    clientInquiries: { query: api.inquiries.forClient, args: { client_id: clientId } },
  }), [clientId]);
  return useQueries(queries).clientInquiries;
}

export function ClientInquiryPreview({ clientId, children, recordInfoById }: {
  clientId: Id<"clients">;
  children?: ReactNode;
  recordInfoById?: ReadonlyMap<string, { created_at: string; updated_at?: string }>;
}) {
  const result = useClientInquiries(clientId);
  const failed = result instanceof Error;
  const data = failed ? undefined : result;
  const inquiry = data ? selectPreviewInquiry(data.inquiries) : null;
  const outcome = inquiry?.outcome;

  return <div role="region" aria-label="Client quotations" className="@container border-l-2 border-primary bg-surface p-3 space-y-3 @md:p-4">
    {failed ? <p role="alert" className="text-sm text-muted-foreground">Unable to load Inquiries.</p>
      : !data ? <>
        <p role="status" className="sr-only">Loading Inquiries…</p>
        <div aria-hidden="true" className="grid grid-cols-2 gap-4 @2xl:grid-cols-5">
          <div className="space-y-2">
            <Skeleton className="h-3 w-20 max-w-full" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-24 max-w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-24 max-w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-16 max-w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
          <div className="space-y-2">
            <Skeleton className="h-3 w-16 max-w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        </div>
      </> : inquiry ? <>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <SectionLabel className="mb-0">{outcome ? "Last closed Inquiry" : "Open Inquiry"}</SectionLabel>
          {outcome?.type === "accepted" ? <StatusPill tone="accepted">Accepted</StatusPill>
            : outcome ? <span>{inquiryClosureLabel[outcome.type]}</span>
              : <Countdown key={`${inquiry.deadline}:${data.server_now}`} deadline={inquiry.deadline} serverNow={data.server_now} />}
        </div>
        {inquiry.options.length > 0 ? <ClientExpandedQuotations items={inquiry.options.map(option => ({
          kind: "inquiry",
          id: option.revision_id,
          ...recordInfoById?.get(option.revision_id),
          quotation_number: option.reference,
          package_name: option.package_name || "Package unavailable",
          package_year: option.package_year,
          departure_date: option.departure_date,
          return_date: option.return_date,
          status: option.status,
          closureLabel: option.status === "closed" ? inquiryClosureLabel[option.reason] : null,
          total_amount: option.total_amount,
          canEdit: data.actions_enabled && option.status === "active",
        }))} /> : <p className="text-sm text-muted-foreground">No quotations in this Inquiry.</p>}
      </> : !children && <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">No current quotations for this client.</p>
        <Button asChild size="sm" variant="outline">
          <Link href={`/quotations/create?client_id=${clientId}`}>Create quotation</Link>
        </Button>
      </div>}
    {children && (failed || data) && <>
      {(failed || inquiry) && <Separator />}
      <SectionLabel>Standalone quotations</SectionLabel>
      {children}
    </>}
  </div>;
}

const timelineDateFormatter = new Intl.DateTimeFormat("en-MY", {
  dateStyle: "medium", timeZone: "Asia/Kuala_Lumpur",
});
const timelineTimeFormatter = new Intl.DateTimeFormat("en-MY", {
  timeStyle: "short", timeZone: "Asia/Kuala_Lumpur",
});

function formatTimelineDateTime(value: string | null | undefined) {
  if (!value || !Number.isFinite(Date.parse(value))) return { date: "Not recorded", time: null };
  const date = new Date(value);
  return {
    date: timelineDateFormatter.format(date),
    time: timelineTimeFormatter.format(date),
  };
}

function inquiryTone(inquiry: Inquiry): Tone {
  return !inquiry.outcome ? "open" : inquiry.outcome.type === "accepted" ? "accepted" : "closed";
}

const inquiryStatus: Record<Tone, string> = { open: "Open", closed: "Closed", accepted: "Accepted" };
const timelineDot: Record<Tone, string> = {
  open: "bg-emerald-600 dark:bg-emerald-400",
  closed: "bg-muted-foreground",
  accepted: "bg-primary",
};

function InquiryDetails({ inquiry, actionsEnabled, showSummary, onReview }: {
  inquiry: Inquiry;
  actionsEnabled: boolean;
  showSummary: boolean;
  onReview: (command: Command, option?: Option) => void;
}) {
  const outcome = inquiry.outcome;
  const tone = inquiryTone(inquiry);
  return <section id={`inquiry-${inquiry.id}-details`} aria-labelledby={`inquiry-${inquiry.id}-quotations`} className="min-w-0 space-y-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <h3 id={`inquiry-${inquiry.id}-quotations`} className="text-lg font-semibold tracking-tight">
          Quotations ({inquiry.options.length})
        </h3>
        {showSummary && <p className="text-sm text-muted-foreground">For inquiry on {revisionDate(inquiry.opened_at)}</p>}
        {outcome && outcome.type !== "accepted" && <p className="text-xs text-muted-foreground">{inquiryClosureLabel[outcome.type]}</p>}
      </div>
      {showSummary && <StatusPill tone={tone}>{inquiryStatus[tone]}</StatusPill>}
    </div>
    {actionsEnabled && (!outcome || (outcome.type === "accepted" && inquiry.can_undo)) &&
      <div className="flex flex-wrap items-center gap-2">
        {!outcome ? <>
          <Button size="sm" variant="outline" onClick={() => onReview({ type: "follow_up" })}>
            <BellRing aria-hidden="true" />Record follow-up
          </Button>
          <Button size="sm" variant="outline" onClick={() => onReview({ type: "close" })}>
            <XCircle aria-hidden="true" />Close inquiry
          </Button>
        </> : <Button size="sm" variant="outline"
          onClick={() => onReview({ type: "undo_acceptance", expected_acceptance_id: outcome.event_id })}>
          <Undo2 aria-hidden="true" />Undo acceptance
        </Button>}
      </div>}
    <InquiryQuotationList options={inquiry.options} actionsEnabled={actionsEnabled}
      onReview={(option, command) => onReview(command, option)} />
  </section>;
}

const splitPaneMinWidth = 880;

export default function InquiryComparison({ clientId }: { clientId: Id<"clients"> }) {
  const result = useClientInquiries(clientId);
  const failed = result instanceof Error;
  const data = failed ? undefined : result;
  const [intent, setIntent] = useState<Intent | null>(null);
  const [selectedInquiryId, setSelectedInquiryId] = useState<Inquiry["id"] | null>(null);
  const [splitPane, setSplitPane] = useState(false);
  const workspace = useRef<HTMLElement>(null);
  const handledHash = useRef<string | null>(null);
  const hasInquiries = Boolean(data?.inquiries.length);

  useEffect(() => {
    if (!hasInquiries || !workspace.current) return;
    const observer = new ResizeObserver(([entry]) => setSplitPane(entry.contentRect.width >= splitPaneMinWidth));
    observer.observe(workspace.current);
    return () => observer.disconnect();
  }, [hasInquiries]);

  useEffect(() => {
    let frame: number | undefined;
    function openHashTarget() {
      const hash = window.location.hash;
      if (handledHash.current === hash) return;
      const inquiry = data?.inquiries.find(row => hash === `#inquiry-${row.id}`);
      if (!inquiry) return;
      frame = window.requestAnimationFrame(() => {
        handledHash.current = hash;
        setSelectedInquiryId(inquiry.id);
        document.getElementById(`inquiry-${inquiry.id}`)?.scrollIntoView({ block: "nearest" });
      });
    }
    function hashChanged() {
      if (frame !== undefined) window.cancelAnimationFrame(frame);
      handledHash.current = null;
      openHashTarget();
    }
    openHashTarget();
    window.addEventListener("hashchange", hashChanged);
    return () => {
      window.removeEventListener("hashchange", hashChanged);
      if (frame !== undefined) window.cancelAnimationFrame(frame);
    };
  }, [data]);

  if (failed) return <ListStatus kind="error">Unable to load Inquiries.</ListStatus>;
  if (!data) return <p role="status" className="text-sm text-muted-foreground">Loading Inquiries…</p>;
  if (!hasInquiries) return null;

  const selected = data.inquiries.find(inquiry => inquiry.id === selectedInquiryId)
    ?? (splitPane ? data.inquiries[0] : null);
  const details = selected ? <InquiryDetails
    inquiry={selected}
    actionsEnabled={data.actions_enabled}
    showSummary={splitPane}
    onReview={(command, option) => setIntent({ inquiry: selected, command, option, requestKey: crypto.randomUUID() })}
  /> : null;

  return <section ref={workspace} aria-labelledby="inquiry-timeline-heading"
    className={cn("grid min-w-0 gap-4 [&_:is(a,button)]:scroll-mt-24", splitPane && "grid-cols-[minmax(0,2fr)_minmax(0,3fr)]")}>
    <Card className="min-w-0 gap-4 py-4 sm:py-5">
      <CardHeader className="gap-1 px-4 sm:px-5">
        <h2 id="inquiry-timeline-heading" className="text-lg font-semibold tracking-tight">Inquiry Timeline</h2>
        <CardDescription>A chronological record of inquiries and their quotations.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col px-4 sm:px-5">
        <ol role="list" aria-label="Inquiry history" className="relative flex-1 space-y-3 pl-5 before:absolute before:top-6 before:bottom-0 before:left-1 before:border-l before:border-border sm:pl-6">
          {data.inquiries.map(inquiry => {
            const isSelected = selected?.id === inquiry.id;
            const id = `inquiry-${inquiry.id}`;
            const outcome = inquiry.outcome;
            const accepted = outcome?.type === "accepted" ? outcome : null;
            const closedAt = outcome && !accepted ? new Date(outcome.at).toISOString() : null;
            const winner = accepted && inquiry.options.find(option => option.revision_id === accepted.revision_id);
            const tone = inquiryTone(inquiry);
            const count = inquiry.options.length;
            const opened = formatTimelineDateTime(inquiry.opened_at);
            return <li key={inquiry.id} id={id} className="relative scroll-mt-20">
              <span aria-hidden="true" className={cn(
                "absolute -left-4 top-6 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-4 ring-card sm:-left-5",
                timelineDot[tone],
              )} />
              <div className={cn("rounded-lg border transition-colors", isSelected
                ? "border-primary/50 bg-accent shadow-(--shadow-raised)"
                : "border-border/50 bg-surface-raised/60 hover:bg-surface-hover")}>
                <div className="relative grid grid-cols-[minmax(0,1fr)_minmax(6rem,40%)] items-start gap-x-2.5 px-2.5 py-3 sm:px-3.5">
                  <button type="button"
                    aria-expanded={splitPane ? undefined : isSelected}
                    aria-pressed={splitPane ? isSelected : undefined}
                    aria-controls={isSelected ? `${id}-details` : undefined}
                    aria-describedby={`${id}-summary`}
                    className="flex min-w-0 cursor-pointer items-start gap-1.5 text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring sm:gap-2"
                    onClick={() => setSelectedInquiryId(!splitPane && isSelected ? null : inquiry.id)}>
                    <Calendar aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 space-y-1">
                      <time dateTime={inquiry.opened_at} className="block tabular-nums">
                        <span className="block text-sm leading-tight font-semibold">{opened.date}</span>
                        {opened.time && <span className="mt-0.5 block text-xs leading-tight text-muted-foreground">{opened.time}</span>}
                      </time>
                      <span className="block text-xs text-muted-foreground">{count} {count === 1 ? "quotation" : "quotations"}</span>
                    </span>
                  </button>
                  <div id={`${id}-summary`} className="flex min-w-0 flex-col items-end gap-1 text-right">
                    <StatusPill tone={tone}>{inquiryStatus[tone]}</StatusPill>
                    {closedAt && <time dateTime={closedAt} className="text-xs text-muted-foreground tabular-nums">
                      {revisionDate(closedAt)}
                    </time>}
                    {!outcome && <p className="text-xs text-muted-foreground tabular-nums">
                      <Countdown key={`${inquiry.deadline}:${data.server_now}`} deadline={inquiry.deadline} serverNow={data.server_now} />
                    </p>}
                    {accepted && <Link href={`/quotations/review/${accepted.revision_id}`}
                      aria-label={winner ? `Accepted quotation ${winner.reference}` : "Accepted quotation"}
                      className="relative z-1 rounded-sm font-mono text-xs font-semibold text-primary wrap-anywhere hover:underline">
                      {winner?.reference ?? "View accepted quotation"}
                    </Link>}
                  </div>
                </div>
                {!splitPane && isSelected && <div className="rounded-b-lg border-t border-border/50 bg-card px-2.5 py-4 sm:px-3.5">{details}</div>}
              </div>
            </li>;
          })}
        </ol>
      </CardContent>
    </Card>
    {splitPane && <Card className="min-w-0 gap-0 p-4 sm:p-5">{details}</Card>}
    {intent && <InquiryAction intent={intent} onDismiss={() => setIntent(null)} />}
  </section>;
}
