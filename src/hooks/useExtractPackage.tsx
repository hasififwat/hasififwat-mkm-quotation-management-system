"use client";

import { api } from "convex/_generated/api";
import { useConvex } from "convex/react";
import Papa from "papaparse";
import { useRef, useState } from "react";
import type { FlightData } from "@/features/flights/schema";

export const SCHEDULE_TARGET_YEAR = "2026/2027";

const MONTH_TO_CODE: Record<string, string> = {
	JANUARY: "JAN",
	JAN: "JAN",
	FEBRUARY: "FEB",
	FEB: "FEB",
	MARCH: "MAR",
	MAR: "MAR",
	MAC: "MAR",
	APRIL: "APR",
	APR: "APR",
	MAY: "MAY",
	JUNE: "JUN",
	JUN: "JUN",
	JULY: "JUL",
	JUL: "JUL",
	AUGUST: "AUG",
	AUG: "AUG",
	OGOS: "AUG",
	SEPTEMBER: "SEP",
	SEPT: "SEP",
	SEP: "SEP",
	OCTOBER: "OCT",
	OCT: "OCT",
	NOVEMBER: "NOV",
	NOV: "NOV",
	DECEMBER: "DEC",
	DEC: "DEC",
};

const PACKAGE_NAME_ALIASES: Record<string, string> = {
	"MANASIK HAJI": "MANASIK HAJI",
	"MENARA JAM": "MENARA JAM",
	UMJ: "MENARA JAM",
	"UMJ PREMIUM": "UMJ PREMIUM",
	"UMJ P": "UMJ PREMIUM",
	"UMJ PLUS": "UMJ PLUS",
	MAWADDAH: "MAWADDAH",
	"MAWADDAH LITE": "MAWADDAH LITE",
	MT: "MAKKAH TOWER",
	"MT P": "MAKKAH TOWER - PREMIUM",
};

const MONTHS_SHORT = [
	"JAN",
	"FEB",
	"MAR",
	"APR",
	"MAY",
	"JUN",
	"JUL",
	"AUG",
	"SEP",
	"OCT",
	"NOV",
	"DEC",
] as const;

const HEADER_ALIASES = {
	month: ["month"],
	season: ["season"],
	pakej: ["pakej", "package"],
	departure: ["departure", "depature", "depart", "departdate"],
	return: ["return", "returndate"],
	sector_departure: ["departuresector", "sectordeparture", "departsector"],
	sector_return: ["returnsector", "sectorreturn", "returnsector2"],
	code: ["code", "flight", "airline"],
} as const;

function normalizeHeader(header: string): string {
	return header.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalizeText(value: unknown): string {
	if (typeof value !== "string") {
		return "";
	}
	return value.trim();
}

function normalizeMonth(rawMonth: string): string {
	if (!rawMonth) {
		return "";
	}
	return (
		MONTH_TO_CODE[rawMonth.toUpperCase().trim()] ??
		rawMonth.toUpperCase().trim()
	);
}

function normalizePackageName(rawPackage: string): string {
	const cleaned = rawPackage.trim().replace(/\s+/g, " ");
	const normalizedKey = cleaned.toUpperCase();
	return PACKAGE_NAME_ALIASES[normalizedKey] ?? cleaned;
}

function parseDate(rawValue: string): string {
	const value = rawValue.trim();
	if (!value) {
		return "";
	}

	// dd-MMM-yy or d-MMM-yy
	const dashMatch = value.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{2,4})$/);
	if (dashMatch) {
		const [, dayRaw, monthRaw, yearRaw] = dashMatch;
		const monthCode = normalizeMonth(monthRaw);
		const monthIndex = MONTHS_SHORT.indexOf(
			monthCode as (typeof MONTHS_SHORT)[number],
		);
		if (monthIndex >= 0) {
			const year = yearRaw.length === 2 ? `20${yearRaw}` : yearRaw;
			const day = dayRaw.padStart(2, "0");
			const month = String(monthIndex + 1).padStart(2, "0");
			return `${year}-${month}-${day}`;
		}
	}

	// dd/mm/yyyy OR mm/dd/yyyy
	const slashMatch = value.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
	if (slashMatch) {
		let [, first, second, year] = slashMatch;
		if (year.length === 2) {
			year = `20${year}`;
		}

		const a = Number(first);
		const b = Number(second);

		let day = a;
		let month = b;

		if (a <= 12 && b > 12) {
			month = a;
			day = b;
		} else if (a > 12 && b <= 12) {
			day = a;
			month = b;
		}

		return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
	}

	return value;
}

function getByAlias(
	row: Record<string, string>,
	aliases: readonly string[],
): string {
	for (const alias of aliases) {
		const value = row[alias];
		if (typeof value === "string" && value.trim().length > 0) {
			return value.trim();
		}
	}
	return "";
}

function extractYearFromFileName(fileName: string): string {
	const match = fileName.match(/(20\d{2})[/_-](20\d{2})/);
	if (!match) {
		return SCHEDULE_TARGET_YEAR;
	}

	const [, startYear, endYear] = match;
	return `${startYear}/${endYear}`;
}

interface ScheduleGroup {
	season: string;
	name: string;
	flights: FlightData[];
}

export interface IPackageData extends ScheduleGroup {
	already_exists: boolean;
	targetPackageId: string | null;
}

interface IuseExtractPackage {
	handleFileUpload: (e: React.ChangeEvent<HTMLInputElement> | File) => void;
	flight: FlightData[];
	fileName: string | null;
	uploadError: string | null;
	packageData: IPackageData[] | null;
}

export const useExtractPackage = (): IuseExtractPackage => {
	const convex = useConvex();
	const upload = useRef(0);
	const [flight, setFlights] = useState<FlightData[]>([]);
	const [uploadError, setUploadError] = useState<string | null>(null);
	const [fileName, setFileName] = useState<string | null>(null);
	const [_packageData, _setPackageData] = useState<IPackageData[] | null>(null);

	const handleFormatFlightsToPackage = (
		flights: FlightData[],
		seasons: Map<FlightData, string>,
	): ScheduleGroup[] => {
		const monthOrder: Record<string, number> = {
			JAN: 1,
			FEB: 2,
			MAR: 3,
			APR: 4,
			MAY: 5,
			JUN: 6,
			JUL: 7,
			AUG: 8,
			SEP: 9,
			OCT: 10,
			NOV: 11,
			DEC: 12,
		};

		const grouped = flights.reduce(
			(acc, current) => {
				const season =
					seasons.get(current) || "UNSPECIFIED";
				const groupKey = `${season}::${current.package_name}`;
				if (!acc[groupKey]) {
					acc[groupKey] = [];
				}
				acc[groupKey].push(current);
				return acc;
			},
			{} as Record<string, FlightData[]>,
		);

		const packages = Object.entries(grouped).map(([groupKey, flights]) => {
			const [season, name] = groupKey.split("::");
			const sortedFlights = flights.sort((a, b) => {
				const monthA = normalizeMonth(a.month);
				const monthB = normalizeMonth(b.month);

				const orderA = monthOrder[monthA] || 99;
				const orderB = monthOrder[monthB] || 99;

				if (orderA !== orderB) {
					return orderA - orderB;
				}

				return a.departure.localeCompare(b.departure);
			});

			return {
				season,
				name,
				flights: sortedFlights,
			};
		});

		return packages;
	};

	const markExistingPackages = async (
		groups: ScheduleGroup[],
		sourceYear: string,
	): Promise<IPackageData[]> => {
		if (!groups.length) return [];
		const packages = groups.map(({ name, season }) => ({ name, season }));
		const lookup = (year: string) => convex.query(api.packages.checkExistingPackagesForYear, { year, packages });
		const source = lookup(sourceYear);
		const [sourceMatches, targets] = await Promise.all([
			source,
			sourceYear === SCHEDULE_TARGET_YEAR ? source : lookup(SCHEDULE_TARGET_YEAR),
		]);

		return groups.map(group => {
			const matches = (pkg: { name: string; season?: string }) =>
				pkg.name === group.name && pkg.season === group.season;
			return {
				...group,
				already_exists: sourceMatches.some(matches),
				targetPackageId: targets.find(matches)?._id ?? null,
			};
		});
	};

	const _handleFileUpload = (e: React.ChangeEvent<HTMLInputElement> | File) => {
		let file: File | undefined;
		if (e instanceof File) {
			file = e;
		} else {
			file = e.target.files?.[0];
		}
		if (!file) return;

		const request = ++upload.current;
		_setPackageData(null);
		setUploadError(null);
		setFileName(file.name);
		const yearKey = extractYearFromFileName(file.name);

		Papa.parse<Record<string, string>>(file, {
			error: () => {
				if (request === upload.current) setUploadError("Could not read this file. Choose another CSV.");
			},
			header: true,
			skipEmptyLines: "greedy",
			transformHeader: (header) => normalizeHeader(header),
			complete: async (results) => {
				if (request !== upload.current) return;
				const rows = (results.data ?? []).map((row) => {
					const normalizedRow: Record<string, string> = {};
					for (const [key, value] of Object.entries(row ?? {})) {
						normalizedRow[normalizeHeader(key)] = normalizeText(value);
					}
					return normalizedRow;
				});

				const parsedFlights: FlightData[] = [];
				const seasons = new Map<FlightData, string>();

				for (const row of rows) {
					const rawMonth = getByAlias(row, HEADER_ALIASES.month);
					const rawSeason = getByAlias(row, HEADER_ALIASES.season);
					const rawPakej = getByAlias(row, HEADER_ALIASES.pakej);
					const rawDeparture = getByAlias(row, HEADER_ALIASES.departure);
					const rawReturn = getByAlias(row, HEADER_ALIASES.return);
					const rawSectorDeparture = getByAlias(
						row,
						HEADER_ALIASES.sector_departure,
					);
					const rawSectorReturn = getByAlias(row, HEADER_ALIASES.sector_return);
					const rawCode = getByAlias(row, HEADER_ALIASES.code);

					if (
						!rawPakej ||
						!rawMonth ||
						!rawSeason ||
						(!rawDeparture && !rawReturn)
					) {
						continue;
					}

					const month = normalizeMonth(rawMonth);
					const departure = parseDate(rawDeparture);
					const returnDate = parseDate(rawReturn);

					if (!departure || !returnDate) {
						continue;
					}

					if (rawPakej.toUpperCase() === "JUALAN AGENT") {
						continue;
					}

					const splitPackages = rawPakej.includes("/")
						? rawPakej
								.split("/")
								.map((value) => value.trim())
								.filter(Boolean)
						: [rawPakej];

					for (const pakej of splitPackages) {
						const flight: FlightData = {
							year_key: yearKey,
							pakej,
							code: rawCode,
							month,
							departure,
							return: returnDate,
							package_name: normalizePackageName(pakej),
							sector_departure: rawSectorDeparture,
							sector_return: rawSectorReturn,
						};

						parsedFlights.push(flight);
						seasons.set(flight, rawSeason);
					}
				}

				setFlights(parsedFlights);
				const parsedPackages = handleFormatFlightsToPackage(
					parsedFlights,
					seasons,
				);
				try {
					const checked = await markExistingPackages(parsedPackages, yearKey);
					if (request === upload.current) _setPackageData(checked);
				} catch {
					if (request === upload.current) setUploadError("Could not check existing packages. Choose the CSV again to retry.");
				}
			},
		});
	};

	return {
		handleFileUpload: _handleFileUpload,
		flight,
		uploadError,
		fileName,
		packageData: _packageData,
	};
};
