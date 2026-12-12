"use client";

import { useRef, useState } from "react";
import { Button } from "~/components/ui/button";
import { Card } from "~/components/ui/card";
import { ListStatus } from "~/components/ui/list-controls";
import { ListPageLayout } from "~/components/ui/list-page-layout";
import FlightListings from "./FlightListings";
import { previewSchedule, type SchedulePreview } from "./preview";

type ReadState = { status: "idle" | "reading" } | { status: "failed"; error: string };

export default function FlightMaster() {
	const [preview, setPreview] = useState<SchedulePreview>();
	const [read, setRead] = useState<ReadState>({ status: "idle" });
	const fileInput = useRef<HTMLInputElement>(null);
	const latest = useRef(0);

	async function readSchedule(file: File) {
		const request = ++latest.current;
		setRead({ status: "reading" });
		try {
			const text = await file.text();
			if (latest.current !== request) return;
			const result = previewSchedule(text);
			if ("error" in result) {
				setRead({ status: "failed", error: result.error });
				return;
			}
			setPreview(result);
			setRead({ status: "idle" });
		} catch {
			if (latest.current === request) {
				setRead({ status: "failed", error: "Could not read the file. Choose the CSV again." });
			}
		}
	}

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
			<input
				ref={fileInput}
				type="file"
				accept=".csv"
				hidden
				onChange={event => {
					const file = event.currentTarget.files?.[0];
					event.currentTarget.value = "";
					if (file) void readSchedule(file);
				}}
			/>
			<Card className="@container min-w-0 gap-0 overflow-hidden py-0">
				<div className="flex flex-wrap items-center justify-between gap-2 border-b p-4">
					<h3 className="text-sm font-semibold">CSV preview</h3>
					<p role="status" className="text-sm text-muted-foreground tabular-nums">
						{read.status === "reading" ? "Reading CSV…" : preview && (
							<>
								{preview.accepted} {preview.accepted === 1 ? "row" : "rows"} accepted · {preview.skipped.length} skipped ·{" "}
								{preview.flights.length} {preview.flights.length === 1 ? "flight" : "flights"} · Unsaved
							</>
						)}
					</p>
				</div>
				{read.status === "failed" && (
					<ListStatus kind="error">
						{preview ? `${read.error} The previous preview is still shown.` : read.error}
					</ListStatus>
				)}
				{preview && preview.skipped.length > 0 && (
					<details open className="border-b px-4 py-3 text-sm">
						<summary className="w-fit cursor-pointer scroll-mt-24 font-medium">Skipped rows</summary>
						<ul className="mt-2 space-y-1 text-muted-foreground">
							{preview.skipped.map(({ row, reason }) => (
								<li key={row}><span className="font-medium">Row {row}</span> · {reason}</li>
							))}
						</ul>
					</details>
				)}
				{preview?.flights.length ? (
					<FlightListings preview data={preview.flights} />
				) : read.status === "idle" && (
					<div className="p-8 text-center text-sm text-muted-foreground">
						<ListStatus kind="empty">
							{!preview ? "Choose a CSV file to preview its flights." : preview.skipped.length
								? "No rows accepted. Check the skipped rows above."
								: "No schedule rows found below the headings."}
						</ListStatus>
					</div>
				)}
			</Card>
		</ListPageLayout>
	);
}
