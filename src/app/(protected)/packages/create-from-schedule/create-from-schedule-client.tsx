"use client";

import { useRef, useState } from "react";
import { Download, UploadCloud } from "lucide-react";
import Link from "next/link";
import { SCHEDULE_TARGET_YEAR } from "~/hooks/useExtractPackage";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PackageUploadProvider, usePackageUploadContext } from "~/features/packages/Context/PackageUploadContext";
import SelectPackageButton, { type ScheduleSave } from "~/features/packages/components/SelectPackageButton";
import SetSeasonalPriceButton from "~/features/packages/components/SetSeasonalPriceButton";
import type { IRoomDetailsApi } from "~/features/packages/schema";

function PackageCreateFromScheduleContent() {
	const input = useRef<HTMLInputElement>(null);
	const { handleFileUpload, fileName, uploadError, packageData, seasonalPrices } = usePackageUploadContext();
	const [dragging, setDragging] = useState(false);
	const [save, setSave] = useState<ScheduleSave>("idle");
	const sourceYear = packageData?.[0]?.flights[0]?.year_key;
	const priced = new Set(seasonalPrices.filter(item => item.rooms.length).map(item => item.season));

	return (
		<div className="workspace-page max-w-5xl space-y-5 wrap-anywhere text-sm">
			<header className="space-y-1">
				<h1 className="text-xl font-bold tracking-tight md:text-2xl">Create packages from a schedule</h1>
				<p className="text-muted-foreground">Upload a CSV, review flights by season and choose which packages to save.</p>
			</header>
			{uploadError ? (
				<p role="alert" className="text-destructive">{uploadError}</p>
			) : packageData?.length === 0 ? (
				<p role="status">No packages found. Check the month, season, package and both flight dates.</p>
			) : fileName && !packageData ? (
				<p role="status">Checking {fileName}…</p>
			) : null}
			{(!fileName || uploadError || packageData?.length === 0) && (
				<div className="space-y-3">
					<input ref={input} onChange={handleFileUpload} type="file" accept=".csv" hidden />
					<button
						type="button"
						onDragOver={event => { event.preventDefault(); setDragging(true); }}
						onDragLeave={() => setDragging(false)}
						onDrop={event => {
							event.preventDefault();
							setDragging(false);
							const file = event.dataTransfer.files[0];
							if (file) handleFileUpload(file);
						}}
						onClick={() => {
							if (!input.current) return;
							input.current.value = "";
							input.current.click();
						}}
						className={`flex w-full flex-col items-center gap-3 rounded-xl border border-dashed p-8 shadow-(--shadow-card) hover:bg-surface-raised ${dragging ? "border-primary bg-accent" : "border-input bg-card"}`}
					>
						<UploadCloud aria-hidden className="size-7 text-primary" />
						<span className="font-medium">Choose a CSV or drop it here</span>
					</button>
					<a href="/flight-schedule-sample-2026_2027.csv" download className="flex w-fit items-center gap-2 text-primary hover:underline">
						<Download className="size-4" /> Download sample CSV
					</a>
				</div>
			)}
			{packageData && packageData.length > 0 && (
				<Card className="gap-0 py-0">
					<CardHeader className="border-b p-4">
						<CardTitle>CSV preview · {fileName}</CardTitle>
						<p className="text-muted-foreground">Groups by package and season · {packageData.length}. New packages start unpublished. Matching packages only receive flight updates.</p>
						{sourceYear !== SCHEDULE_TARGET_YEAR && (
							<p role="alert">File year {sourceYear}. The actions below apply to {SCHEDULE_TARGET_YEAR}.</p>
						)}
						<div className="mt-2 flex flex-wrap gap-2">
							<SetSeasonalPriceButton disabled={save !== "idle"} />
							<SelectPackageButton save={save} onSaveChange={setSave} />
						</div>
						{save === "saving" && <p role="status">Saving selection…</p>}
						{save === "saved" && <p role="status">Selection saved. <Link className="underline" href="/packages">View packages</Link></p>}
						{save === "conflict" && <p role="alert">Matches changed. Nothing was saved. Reload and check the CSV again.</p>}
						{save === "unknown" && <p role="alert">Save unconfirmed. <Link className="underline" href="/packages" target="_blank" rel="noopener noreferrer">Check Packages in a new tab</Link> before trying again.</p>}
					</CardHeader>
					<CardContent className="px-4">
						<Accordion type="single" collapsible>
							{packageData.map((pkg, index) => (
								<AccordionItem key={index} value={String(index)}>
									<AccordionTrigger className="scroll-mt-24 hover:no-underline">
										<span className="grid min-w-0 gap-1">
											<span className="text-base font-semibold">{pkg.name} · {pkg.season}</span>
											<span className="font-normal text-muted-foreground">
												{pkg.flights.length} {pkg.flights.length === 1 ? "flight" : "flights"} · {pkg.targetPackageId ? "Existing package · Update flights only" : priced.has(pkg.season) ? "Create · Draft room rates" : "Create · Template rates"}
											</span>
										</span>
									</AccordionTrigger>
									<AccordionContent>
										<ul className="@container divide-y rounded-lg border bg-surface-raised tabular-nums">
											{pkg.flights.map((flight, i) => (
												<li key={i} className="grid gap-3 p-3 @sm:grid-cols-3">
													<span className="font-medium">{flight.code || "No code"} · {flight.month}</span>
													<span>Departure · {flight.departure}<br />{flight.sector_departure || "No sector"}</span>
													<span>Return · {flight.return}<br />{flight.sector_return || "No sector"}</span>
												</li>
											))}
										</ul>
									</AccordionContent>
								</AccordionItem>
							))}
						</Accordion>
					</CardContent>
				</Card>
			)}
		</div>
	);
}

export function CreateFromScheduleClient({ roomTemplates }: { roomTemplates: IRoomDetailsApi[] }) {
	return (
		<PackageUploadProvider roomTemplates={roomTemplates}>
			<PackageCreateFromScheduleContent />
		</PackageUploadProvider>
	);
}
