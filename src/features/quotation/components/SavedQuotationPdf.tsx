"use client";

import { Download, ExternalLink, FileText, RotateCw } from "lucide-react";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "convex/_generated/api";
import type { Id } from "convex/_generated/dataModel";

import { Button } from "~/components/ui/button";
import { Card, CardContent, CardHeader } from "~/components/ui/card";

import { QuotationPdfSkeleton } from "./QuotationPdfSkeleton";

export const issuedPdfSectionId = "issued-pdf";

export function quotationPdfUrl(revisionId: string) {
  return `/api/quotations/${encodeURIComponent(revisionId)}/pdf`;
}

const pdfStatusMessage = {
  pending: "The saved revision’s PDF is being prepared. You can come back later.",
  running: "The saved revision’s PDF is being prepared. You can come back later.",
  missing_original: "No issued original is on record. The original PDF cannot be regenerated.",
  failed: "PDF preparation failed. Retrying prepares the PDF for this saved revision only.",
  ready: "The preserved PDF for this exact revision is ready.",
};

export function SavedQuotationPdf({
  revisionId,
  referenceNumber,
}: {
  revisionId: Id<"quotations">;
  referenceNumber: string;
}) {
  const revisionArgs = { revision_id: revisionId };
  const status = useQuery(api.quotationPdfArtifacts.status, revisionArgs);
  const retry = useMutation(api.quotationPdfArtifacts.retry);
  const [retryState, setRetryState] = useState<"idle" | "pending" | "failed">("idle");
  const url = quotationPdfUrl(revisionId);
  const pdfState = status?.kind;
  const reconstructed = status && status.kind !== "missing_original" && status.provenance === "legacy_reconstruction";
  const title = reconstructed ? "reconstructed PDF" : "issued PDF";
  const preparing = pdfState === "pending" || pdfState === "running";
  const statusText = !pdfState ? "Checking PDF status…" : pdfStatusMessage[pdfState];

  async function retryPdf() {
    setRetryState("pending");
    try {
      await retry(revisionArgs);
      setRetryState("idle");
    } catch {
      setRetryState("failed");
    }
  }

  return (
    <section id={issuedPdfSectionId} tabIndex={-1} aria-labelledby="issued-pdf-title" className="min-w-0 scroll-mt-20">
      <Card className="gap-4 py-4 sm:py-5">
        <CardHeader className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border/60 bg-surface-raised">
              <FileText aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0 space-y-0.5">
              <h2 id="issued-pdf-title" className="font-semibold first-letter:uppercase">{title}</h2>
              <p className="font-mono text-xs wrap-anywhere">{referenceNumber}</p>
              {reconstructed && <p className="text-sm">This copy was created from legacy data. It is not the issued original.</p>}
              <p role={pdfState === "failed" ? "alert" : "status"} className="text-sm text-muted-foreground">
                {statusText}
              </p>
            </div>
          </div>
          {pdfState === "ready" && (
            <div className="flex w-full flex-wrap gap-2 *:grow sm:w-auto sm:*:grow-0">
              <Button variant="outline" size="sm" asChild>
                <a href={`${url}?download=1`} aria-label={`Download ${title}`}>
                  <Download aria-hidden="true" />
                  Download
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open in New Tab (${title})`}>
                  <ExternalLink aria-hidden="true" />
                  <span className="hidden sm:inline">Open in New Tab</span>
                  <span className="sm:hidden">Open</span>
                </a>
              </Button>
            </div>
          )}
          {pdfState === "failed" && (
            <Button type="button" variant="outline" size="sm" disabled={retryState === "pending"} onClick={retryPdf}>
              <RotateCw aria-hidden="true" />
              {retryState === "pending" ? "Retrying PDF…" : "Retry PDF"}
            </Button>
          )}
        </CardHeader>
        {preparing && (
          <CardContent className="px-4 sm:px-5">
            <QuotationPdfSkeleton className="rounded-lg border-border/60 bg-background md:h-[680px] xl:h-[740px]" />
          </CardContent>
        )}
        {pdfState === "ready" && (
          <CardContent className="hidden px-4 sm:px-5 md:block">
            <iframe
              title={`${title} for ${referenceNumber}`}
              src={url}
              className="h-[680px] w-full rounded-lg border border-border/60 bg-background xl:h-[740px]"
            />
          </CardContent>
        )}
        {pdfState === "failed" && retryState === "failed" && (
          <CardContent className="px-4 sm:px-5">
            <p role="alert" className="rounded-lg border border-border/60 bg-surface-raised px-3 py-2 text-sm text-destructive">
              PDF retry could not be confirmed. The saved revision is unchanged. Try again after checking your sign-in.
            </p>
          </CardContent>
        )}
      </Card>
    </section>
  );
}
