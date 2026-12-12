import Papa from "papaparse";
import type { FlightData } from "./schema";

export type PreviewFlight = FlightData & { row: number };

export type SchedulePreview = {
	accepted: number;
	flights: PreviewFlight[];
	skipped: { row: number; reason: string }[];
};

const packages = new Map([
	["UMJ", "UMRAH MENARA JAM"],
	["MT", "MAKKAH TOWER"],
	["MT P", "MAKKAH TOWER - PREMIUM"],
	["UMJ P", "UMRAH MENARA JAM - PREMIUM"],
]);

export function previewSchedule(text: string): SchedulePreview | { error: string } {
	const { data, errors } = Papa.parse<string[]>(text, { delimiter: "," });
	if (errors.length) {
		return { error: "Check the quotation marks in the CSV file and try again." };
	}

	const headers = data[5];
	if (!headers) return { error: "The schedule needs column headings on row 6." };

	const columns = {
		month: headers.indexOf("MONTH"),
		code: headers.indexOf("CODE"),
		departure: headers.indexOf("DEPARTURE"),
		"departure sector": 7,
		return: headers.indexOf("RETURN"),
		"return sector": 13,
		pakej: headers.indexOf("PAKEJ"),
	};
	if (Object.values(columns).includes(-1) || headers[7] !== "SECTOR" || headers[13] !== "SECTOR") {
		return { error: "Check row 6 for MONTH, CODE, DEPARTURE, RETURN and PAKEJ, with SECTOR in columns H and N." };
	}

	const preview: SchedulePreview = { accepted: 0, flights: [], skipped: [] };
	for (let i = 6; i < data.length; i++) {
		const cells = data[i];
		if (cells.every(cell => !cell.trim())) continue;

		const row = i + 1;
		const value = (index: number) => cells[index]?.trim() ?? "";
		const pakej = value(columns.pakej);
		if (pakej === "JUALAN AGENT") {
			preview.skipped.push({ row, reason: "JUALAN AGENT is excluded from flight previews." });
			continue;
		}

		const missing = Object.entries(columns)
			.filter(([, index]) => !value(index))
			.map(([key]) => key);
		const names = pakej.split("/").map(name => name.trim()).filter(Boolean);
		if (pakej && !names.length) missing.push("pakej");
		if (missing.length) {
			preview.skipped.push({ row, reason: `Missing ${missing.join(", ")}.` });
			continue;
		}

		preview.accepted++;
		for (const name of names) {
			preview.flights.push({
				row,
				year_key: "2026/2027",
				pakej: name,
				package_name: packages.get(name) ?? name,
				month: value(columns.month),
				code: value(columns.code),
				departure: value(columns.departure),
				sector_departure: value(columns["departure sector"]),
				return: value(columns.return),
				sector_return: value(columns["return sector"]),
			});
		}
	}
	return preview;
}
