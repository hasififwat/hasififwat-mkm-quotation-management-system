import { flightDateErrors } from "./submission-validation";

const malaysiaOffsetMs = 8 * 60 * 60 * 1000;
const dayMs = 24 * 60 * 60 * 1000;

export function malaysiaDate(nowMs: number) {
	return new Date(nowMs + malaysiaOffsetMs).toISOString().slice(0, 10);
}

export function msUntilMalaysiaMidnight(nowMs: number) {
	return dayMs - ((nowMs + malaysiaOffsetMs) % dayMs);
}

type FlightDates = Parameters<typeof flightDateErrors>[0];

export function flightAvailability(flight: FlightDates, today: string) {
	const errors = Object.values(flightDateErrors(flight));
	if (errors.length) return { kind: "invalid", message: errors.join(" ") } as const;
	return { kind: flight.departure_date < today ? "past" : "available" } as const;
}

export const packageAvailabilities = ["Active", "Expired", "Unscheduled", "Needs review"] as const;
export type PackageAvailability = typeof packageAvailabilities[number];

export function packageAvailability(flights: readonly FlightDates[], today: string): PackageAvailability {
	if (!flights.length) return "Unscheduled";
	let needsReview = false;
	for (const flight of flights) {
		const { kind } = flightAvailability(flight, today);
		if (kind === "available") return "Active";
		if (kind === "invalid") needsReview = true;
	}
	return needsReview ? "Needs review" : "Expired";
}

type CatalogPackage = {
	_id: string;
	archived?: boolean;
	flights: (FlightDates & { _id: string })[];
};

export function quotationPackages<T extends CatalogPackage>(
	catalog: readonly T[],
	today: string,
	unchangedLegacySelection?: { package_id: string; flight_id: string },
): T[] {
	return catalog.flatMap(pkg => {
		if (pkg.archived) return [];
		const flights = pkg.flights.filter(flight =>
			(pkg._id === unchangedLegacySelection?.package_id && flight._id === unchangedLegacySelection.flight_id) ||
			flightAvailability(flight, today).kind === "available"
		);
		return flights.length ? [{ ...pkg, flights }] : [];
	});
}
