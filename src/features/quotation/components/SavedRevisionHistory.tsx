"use client";

import { Calendar, Clock, Eye, FileText, History, Layers, Link2, User } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { api } from "convex/_generated/api";
import type { FunctionReturnType } from "convex/server";

import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "~/components/ui/select";
import { Skeleton } from "~/components/ui/skeleton";
import { formatQuotationAmount, StatusPill } from "~/features/clients/ClientExpandedQuotations";
import { cn } from "~/lib/utils";

import { revisionDate, revisionLabel, revisionReference, savedByLabel } from "../revision-display";
import { SavedQuotationPdfAction } from "./SavedQuotationPdfAction";

export type RevisionHistory = FunctionReturnType<typeof api.quotationFamilies.history>;

export function SavedRevisionHistory({
  history,
  familyCreatedAt,
  revisionId,
  showOverview,
}: {
  history?: RevisionHistory;
  familyCreatedAt: string;
  revisionId: string;
  showOverview: (section?: "pdf") => void;
}) {
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");

  if (!history) {
    return (
      <Card role="status" className="gap-3 px-4 py-4 sm:px-5">
        <span className="sr-only">Loading revision history</span>
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-24 w-full rounded-lg" />
        <Skeleton className="h-24 w-full rounded-lg" />
      </Card>
    );
  }

  const { family, revisions, inquiry } = history;
  const orderedRevisions = [...revisions].sort((a, b) =>
    sortOrder === "newest" ? b.revision - a.revision : a.revision - b.revision,
  );
  const references = new Map(revisions.map(row => [row._id, revisionReference(row)]));

  return (
    <section aria-labelledby="revision-history-title" className="space-y-4">
      <div className="flex items-center gap-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/25 bg-primary/10 text-primary">
          <History aria-hidden="true" className="size-5" />
        </span>
        <div className="min-w-0 space-y-0.5">
          <h2 id="revision-history-title" className="text-lg font-semibold tracking-tight">
            Revision History
          </h2>
          <p className="text-sm text-muted-foreground">
            Select a reference to review its saved items and PDF.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/60 bg-card px-4 py-2.5 shadow-(--shadow-card)">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-2 font-medium">
            <Layers aria-hidden="true" className="size-4 text-muted-foreground" />
            {revisions.length} {revisions.length === 1 ? "revision" : "revisions"}
          </span>
          <span aria-hidden="true" className="hidden text-muted-foreground sm:inline">·</span>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            Earliest retained {revisionDate(familyCreatedAt)} (Kuala Lumpur)
          </span>
        </div>

        <Select value={sortOrder} onValueChange={value => setSortOrder(value as "newest" | "oldest")}>
          <SelectTrigger aria-label="Sort revisions" size="sm" className="w-36 bg-surface-raised">
            <SelectValue />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {revisions.some(row => row.legacy_provenance === "legacy_unknown") && (
        <p className="rounded-xl border border-border/60 bg-surface-raised px-4 py-3 text-sm wrap-anywhere">
          Legacy provenance is unknown. This retained history does not establish a complete history before migration. Unknown actors, dates and sources remain not recorded.
        </p>
      )}

      {revisions.length === 0 && <Card role="status" className="p-4 text-sm">No revisions recorded.</Card>}
      <ol role="list" className="@container">
        {orderedRevisions.map(row => {
          const current = row._id === family.current_revision_id;
          const active = current && !family.archived && inquiry?.status === "active";
          const reference = revisionReference(row);
          const reviewHref = `/quotations/review/${row._id}`;
          const showingRevision = row._id === revisionId;
          const viewRevision = showingRevision ? (event: { preventDefault: () => void }) => {
            event.preventDefault();
            showOverview();
          } : undefined;
          const previousReference = row.previous_revision_id && references.get(row.previous_revision_id);

          return (
            <li
              key={row._id}
              className="relative pl-6 pb-4 before:absolute before:inset-y-0 before:left-[6px] before:w-px before:bg-border/70 first:before:top-6 last:pb-0 last:before:bottom-auto last:before:h-6 only:before:hidden sm:pl-8"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute top-6 left-0 size-3.5 rounded-full border-2 border-surface",
                  current
                    ? "bg-primary ring-4 ring-primary/20"
                    : "bg-muted-foreground/60",
                )}
              />

              <Card
                className={cn(
                  "gap-4 p-4 sm:p-5",
                  current && "border-primary/50 shadow-(--shadow-raised)",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    {showingRevision && <p className="text-xs font-medium text-muted-foreground">Selected in Overview</p>}
                    <Link
                      aria-current={showingRevision ? "true" : undefined}
                      href={reviewHref}
                      onNavigate={viewRevision}
                      className="block rounded-sm font-mono text-base font-bold text-primary wrap-anywhere underline-offset-4 hover:underline sm:text-lg"
                    >
                      {reference}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      Revision issued (Kuala Lumpur)
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-sm wrap-anywhere font-medium tabular-nums">
                      <Calendar aria-hidden="true" className="size-3.5 text-muted-foreground" />
                      {revisionDate(row.issue_date)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <StatusPill tone={current && !family.archived ? "accepted" : "closed"}>
                      {revisionLabel(current, family.archived)}
                    </StatusPill>
                    {active && <StatusPill tone="open">Active</StatusPill>}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/50 bg-surface-raised px-3.5 py-3 sm:px-4">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground">Amount</p>
                    <p className="mt-0.5 text-lg font-bold tracking-tight wrap-anywhere tabular-nums sm:text-xl">
                      {formatQuotationAmount(row.total_amount)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <Link href={reviewHref} onNavigate={viewRevision} aria-label={`View saved revision ${reference}`}>
                        <Eye aria-hidden="true" />
                        View
                      </Link>
                    </Button>
                    <SavedQuotationPdfAction
                      revisionId={row._id}
                      reference={reference}
                      variant="default"
                      onViewStatus={showingRevision ? () => showOverview("pdf") : undefined}
                    />
                  </div>
                </div>

                <dl className="grid gap-y-2.5 text-sm @min-[38rem]:grid-cols-2 @min-[38rem]:gap-x-6">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border/40 pb-2 @min-[38rem]:border-b-0 @min-[38rem]:pb-0">
                    <dt className="inline-flex items-center gap-2 text-muted-foreground">
                      <FileText aria-hidden="true" className="size-3.5 shrink-0" />
                      Saved status
                    </dt>
                    <dd className="font-medium capitalize">{row.status}</dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border/40 pb-2 @min-[38rem]:border-b-0 @min-[38rem]:pb-0">
                    <dt className="inline-flex items-center gap-2 text-muted-foreground">
                      <User aria-hidden="true" className="size-3.5 shrink-0" />
                      Saved by
                    </dt>
                    <dd className="min-w-0 ml-auto text-right font-medium wrap-anywhere">
                      {savedByLabel(row.saved_by_name, row.saved_by, row.pic_name)}
                    </dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-border/40 pb-2 @min-[38rem]:border-b-0 @min-[38rem]:pb-0">
                    <dt className="inline-flex items-center gap-2 text-muted-foreground">
                      <Clock aria-hidden="true" className="size-3.5 shrink-0" />
                      Saved at
                    </dt>
                    <dd className="min-w-0 ml-auto text-right font-medium tabular-nums">{revisionDate(row.created_at)}</dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <dt className="inline-flex items-center gap-2 text-muted-foreground">
                      <Link2 aria-hidden="true" className="size-3.5 shrink-0" />
                      Source revision
                    </dt>
                    <dd className="min-w-0 ml-auto text-right font-medium wrap-anywhere">
                      {row.previous_revision_id && previousReference ? (
                        <Link
                          href={`/quotations/review/${row.previous_revision_id}`}
                          className="font-mono text-primary underline-offset-4 hover:underline"
                        >
                          {previousReference}
                        </Link>
                      ) : row.previous_revision_id ? (
                        "Not recorded"
                      ) : row.legacy_provenance === "legacy_unknown" ? (
                        "Not recorded"
                      ) : (
                        "Initial revision"
                      )}
                    </dd>
                  </div>
                </dl>
              </Card>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
