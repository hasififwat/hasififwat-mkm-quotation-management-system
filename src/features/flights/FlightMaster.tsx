"use client";

import Papa from "papaparse";
import type React from "react";
import { useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { ListStatus } from "~/components/ui/list-controls";
import { ListPageLayout } from "~/components/ui/list-page-layout";
import FlightListings from "./FlightListings";
import type { FlightData } from "./schema";

export default function FlightMaster() {
	const YEAR_KEY = "2026/2027";

	const [flights, setFlights] = useState<FlightData[]>();
	const [pendingImports, setPendingImports] = useState(0);
	const [readFailed, setReadFailed] = useState(false);
	const fileInput = useRef<HTMLInputElement>(null);

	const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0];
		if (!file) return;

		setReadFailed(false);
		setPendingImports((pending) => pending + 1);
		const finishImport = () => setPendingImports((pending) => pending - 1);
		Papa.parse(file, {
			complete: (results) => {
				finishImport();
				const columns = results.data[5] as string[];
				if (!columns) {
					setReadFailed(true);
					return;
				}
				const filteredColumns = columns.filter(
					(col, index) =>
						col === "MONTH" ||
						col === "CODE" ||
						col === "DEPARTURE" ||
						(col === "SECTOR" && index === 7) ||
						col === "RETURN" ||
						(col === "SECTOR" && index === 13) ||
						col === "PAKEJ",
				);

				const filteredColumnsIndx = columns
					.map((col, index) => {
						if (col === "MONTH") return index;
						if (col === "CODE") return index;
						if (col === "DEPARTURE") return index;
						if (col === "SECTOR" && index === 7) return index;
						if (col === "RETURN") return index;
						if (col === "SECTOR" && index === 13) return index;
						if (col === "PAKEJ") return index;
						return -1;
					})
					.filter((index) => index !== -1);

				const formattedColumns = filteredColumns.map((col, index) => {
					if (col === "SECTOR" && filteredColumnsIndx[index] === 7) {
						return {
							header: "SECTOR",
							key: "sector_departure",
							cvs_index: filteredColumnsIndx[index],
						};
					}
					if (col === "SECTOR" && filteredColumnsIndx[index] === 13) {
						return {
							header: "SECTOR",
							key: "sector_return",
							cvs_index: filteredColumnsIndx[index],
						};
					}

					return {
						header: col,
						key: col.toLowerCase(),
						cvs_index: filteredColumnsIndx[index],
					};
				});

				const map = new Map<number, { key: string; cvs_index: number }>();
				formattedColumns.forEach((col) => {
					map.set(col.cvs_index, { key: col.key, cvs_index: col.cvs_index });
				});

				let tableData: Record<string, string>[] = [];

				for (let rowIndex = 6; rowIndex < results.data.length; rowIndex++) {
					let data = {};
					for (let colIndex = 0; colIndex < columns.length; colIndex++) {
						const colData = (results.data as string[][])[rowIndex][colIndex];

						const mappedCol = map.get(colIndex);
						if (mappedCol && colIndex === mappedCol.cvs_index) {
							const { key } = mappedCol;
							data = {
								...data,
								year_key: YEAR_KEY,
								[key]: colData,
							};
						}

						if (colIndex === columns.length - 1) {
							tableData.push(data);
							data = {};
						}
					}

					//convert row to array
				}

				//filter out pakej === "JUALAN AGENT"
				tableData = tableData.filter((row) => row.pakej !== "JUALAN AGENT");

				//if pakej is MT / UMJ P means it has two pakej, so split it into two rows
				let finalTableData: FlightData[] = [];
				tableData.forEach((row) => {
					if (row?.pakej?.includes("/")) {
						const pakejs = row.pakej.split("/");
						pakejs.forEach((pakej: string) => {
							finalTableData.push({ ...row, pakej: pakej.trim() } as FlightData);
						});
					} else {
						finalTableData.push(row as FlightData);
					}
				});

				//format pakej to package_name
				//         UMJ - UMRAH MENARA JAM
				// MANASIK HAJI
				// MT - MAKKAH TOWER
				// MT P - MAKKAH TOWER - PREMIUM
				// UMJ P - UMRAH MENARA JAM - PREMIUM

				finalTableData = finalTableData.map((row) => {
					let package_name = "";
					switch (row.pakej) {
						case "UMJ":
							package_name = "UMRAH MENARA JAM";
							break;
						case "MANASIK HAJI":
							package_name = "MANASIK HAJI";
							break;
						case "MT":
							package_name = "MAKKAH TOWER";
							break;
						case "MT P":
							package_name = "MAKKAH TOWER - PREMIUM";
							break;
						case "UMJ P":
							package_name = "UMRAH MENARA JAM - PREMIUM";
							break;
						default:
							package_name = row.pakej;
					}
					return { ...row, package_name };
				});

				const filteredFinalTableData = finalTableData.filter(
					(row) =>
						row.month &&
						row.code &&
						row.departure &&
						row.sector_departure &&
						row.return &&
						row.sector_return &&
						row.pakej,
				);

				setFlights(filteredFinalTableData);
			},
			error: () => {
				finishImport();
				setReadFailed(true);
			},
		});
	};

	return (
		<ListPageLayout
			title="Flights"
			description="Preview a CSV file here. Saved flights in Flight Audit stay unchanged."
			primaryAction={
				<Button className="scroll-mt-24" onClick={() => fileInput.current?.click()}>
					Preview CSV
				</Button>
			}
		>
			<input ref={fileInput} onChange={handleFileUpload} type="file" accept=".csv" hidden />
			<Card className="@container min-w-0 gap-0 overflow-hidden py-0">
				<div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
					<h3 className="text-sm font-semibold">CSV preview</h3>
					<p role="status" className="text-sm text-muted-foreground tabular-nums">
						{pendingImports > 0 ? "Reading CSV…" : flights && `${flights.length} ${flights.length === 1 ? "flight" : "flights"} · Unsaved`}
					</p>
				</div>
				{readFailed && (
					<ListStatus kind="error">Could not read the schedule. Check the CSV file and try again.</ListStatus>
				)}
				{flights?.length ? (
					<FlightListings preview data={flights} />
				) : !readFailed && pendingImports === 0 && (
					<div className="p-8 text-center text-sm text-muted-foreground">
						<ListStatus kind="empty">
							{flights ? "No flights found. Check the schedule headings and required fields." : "Choose a CSV file to preview its flights."}
						</ListStatus>
					</div>
				)}
			</Card>
		</ListPageLayout>
	);
}
