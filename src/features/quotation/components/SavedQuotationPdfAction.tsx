"use client";

import { ExternalLink, FileText } from "lucide-react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "convex/_generated/api";
import type { Id } from "convex/_generated/dataModel";

import { Button } from "~/components/ui/button";

import { issuedPdfSectionId, quotationPdfUrl } from "./SavedQuotationPdf";

export function SavedQuotationPdfAction({
  revisionId,
  reference,
  onViewStatus,
  variant = "outline",
}: {
  revisionId: Id<"quotations">;
  reference: string;
  onViewStatus?: () => void;
  variant?: "default" | "outline";
}) {
  const status = useQuery(api.quotationPdfArtifacts.status, { revision_id: revisionId });
  const reconstructed = status?.kind === "ready" && status.provenance === "legacy_reconstruction";

  return (
    <Button variant={variant} size="sm" asChild>
      {status?.kind === "ready" ? (
        <a href={quotationPdfUrl(revisionId)} target="_blank" rel="noopener noreferrer" aria-label={`Open ${reconstructed ? "reconstructed " : ""}PDF for ${reference}`}>
          <ExternalLink aria-hidden="true" />
          {reconstructed ? "Reconstructed PDF" : "PDF"}
        </a>
      ) : (
        <Link
          href={`/quotations/review/${revisionId}#${issuedPdfSectionId}`}
          prefetch={false}
          aria-label={`Check PDF status for ${reference}`}
          onNavigate={onViewStatus ? event => {
            event.preventDefault();
            onViewStatus();
          } : undefined}
        >
          <FileText aria-hidden="true" />
          PDF status
        </Link>
      )}
    </Button>
  );
}
