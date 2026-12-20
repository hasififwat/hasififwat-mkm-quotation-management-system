import type { InquiryDestination } from "../../../convex/lib/inquiryLifecycle";

export type InquiryReview = {
	clientId: string;
	destination: InquiryDestination;
	needsConfirmation: boolean;
};

// A temporary lookup failure must not erase what the user saw before it.
export function observeInquiry(
	previous: InquiryReview | null,
	clientId: string,
	destination: InquiryDestination | undefined,
): InquiryReview | null {
	if (!clientId) return null;
	if (!destination) return previous?.clientId === clientId ? previous : null;
	if (previous?.clientId !== clientId) return { clientId, destination, needsConfirmation: false };
	const before = previous.destination;
	if (before.canonical_client_id === destination.canonical_client_id &&
		before.inquiry_id === destination.inquiry_id && before.cycle === destination.cycle) return previous;
	return { clientId, destination, needsConfirmation: true };
}
