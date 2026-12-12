export const dynamic = "force-dynamic";

import type { Id } from "convex/_generated/dataModel";
import { api } from "convex/_generated/api";
import { SavedQuotationUnavailable } from "~/features/quotation/components/SavedQuotationUnavailable";
import { getServerConvexClient } from "~/lib/convex-server";

import { SavedRevisionReview } from "~/features/quotation/components/SavedRevisionReview";
import { ReviewClient } from "./review-client";

type Params = { params: Promise<{ qid: string }>; searchParams: Promise<{saved?: string}> };

export const metadata = {
	title: "Quotation Preview",
};

export default async function QuotationReviewPage({ params, searchParams }: Params) {
	const { qid } = await params;
	const client = await getServerConvexClient();

	const initialData = await client.query(api.quotations.getQuotationFullDetails, {
		target_quotation_id: qid,
	});

	if (!initialData) {
		return <SavedQuotationUnavailable />;
	}

	const familyId = initialData.revision_context.family_id;
	if (familyId) {
		const [source, initialHistory, { saved }] = await Promise.all([
			client.query(api.quotationRevisionUi.source, { revision_id: qid as Id<"quotations"> }),
			client.query(api.quotationFamilies.history, { family_id: familyId }),
			searchParams,
		]);
		return <SavedRevisionReview key={qid} details={initialData} source={source} initialHistory={initialHistory} saved={saved === "1"} />;
	}

	return <ReviewClient initialData={initialData} />;
}
