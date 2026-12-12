export const dynamic = "force-dynamic";

import Link from "next/link";
import { api } from "convex/_generated/api";
import type { Id } from "convex/_generated/dataModel";

import { SavedQuotationUnavailable } from "~/features/quotation/components/SavedQuotationUnavailable";
import { Card } from "~/components/ui/card";
import { QuotationRevisionHeader, SavedRevisionReview } from "~/features/quotation/components/SavedRevisionReview";
import { getServerConvexClient } from "~/lib/convex-server";

export default async function QuotationHistoryPage({ params }: { params: Promise<{ qid: string }> }) {
  const { qid } = await params;
  const client = await getServerConvexClient();
  const details = await client.query(api.quotations.getQuotationFullDetails, { target_quotation_id: qid });
  const familyId = details?.revision_context.family_id;

  if (!details) return <SavedQuotationUnavailable />;
  if (!familyId) {
    return (
      <section className="workspace-page max-w-7xl space-y-6">
        <QuotationRevisionHeader details={details} />
        <Card className="gap-2 px-4 py-4 sm:px-5">
          <h2 className="font-semibold">Revision History</h2>
          <p className="text-sm text-muted-foreground">Revision history is unavailable for this legacy quotation.</p>
          <Link className="w-fit rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline" href={`/quotations/review/${qid}`}>
            View saved quotation
          </Link>
        </Card>
      </section>
    );
  }

  const [source, initialHistory] = await Promise.all([
    client.query(api.quotationRevisionUi.source, { revision_id: qid as Id<"quotations"> }),
    client.query(api.quotationFamilies.history, { family_id: familyId }),
  ]);
  return <SavedRevisionReview key={qid} details={details} source={source} initialHistory={initialHistory} initialTab="history" />;
}
