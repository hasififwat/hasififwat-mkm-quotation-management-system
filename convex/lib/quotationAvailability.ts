import { ConvexError } from "convex/values";
import { flightAvailability, malaysiaDate } from "../../src/domain/package-availability";
import type { Doc } from "../_generated/dataModel";

export function requireAvailableSelection(
	pkg: Doc<"packages"> | null,
	flight: Doc<"package_flights"> | null,
	nowMs: number,
) {
	const code = "QUOTATION_SELECTION_CONFLICT";
	if (!pkg || pkg.archived) {
		throw new ConvexError({ code, message: "This package is no longer available. Choose another package before saving." });
	}
	if (!flight || flight.package_id !== pkg._id) {
		throw new ConvexError({ code, message: "This flight is no longer available for the selected package. Review the latest package before saving." });
	}
	const availability = flightAvailability(flight, malaysiaDate(nowMs));
	if (availability.kind === "invalid") {
		throw new ConvexError({ code, message: availability.message });
	}
	if (availability.kind === "past") {
		throw new ConvexError({ code, message: "The departure date has passed in Malaysia. Choose a flight departing today or later." });
	}
	return { pkg, flight };
}
