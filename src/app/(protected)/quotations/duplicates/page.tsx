"use client";

import { api } from "convex/_generated/api";
import { useConvexAuth, useMutation, useQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { savedAmount } from "@/features/quotation/components/QuotationTable/QuotationExpandedRow";
import { revisionDate } from "@/features/quotation/revision-display";

type Groups = FunctionReturnType<typeof api.quotations.findDuplicates>;
type Candidate = Groups[number]["candidates"][number];
type Decision = { candidate: Candidate; reviewToken: string };

const queries = { groups: { query: api.quotations.findDuplicates, args: {} } };
const sections = [
	["room", "Rooms", "No rooms recorded"],
	["addon", "Add-ons", "None"],
	["discount", "Discounts", "None"],
] as const;

function allocation(candidate: Candidate, type: string) {
	return candidate.items
		.filter((item) => item.type === type)
		.map((item) => ({
			description: item.description,
			quantity: item.quantity,
			rate: type === "discount" ? Math.abs(item.price) : item.price,
		}));
}

function Comparison({
	group,
	busy,
	onSelect,
}: {
	group: Groups[number];
	busy: boolean;
	onSelect: (decision: Decision) => void;
}) {
	const { candidates, clientName, totalAmount, reviewToken } = group;
	const rows = sections.map(([type, label, empty]) => {
		const values = candidates.map((candidate) => allocation(candidate, type));
		const signatures = values.map((lines) =>
			lines
				.map((line) => JSON.stringify(line))
				.sort()
				.join("\n"),
		);
		const differs = new Set(signatures).size > 1;
		return { type, label, empty, values, differs };
	});

	return (
		<Card className="gap-4 p-3 text-sm wrap-anywhere sm:p-5">
			<div>
				<h2 className="text-lg font-semibold">{clientName}</h2>
				<p className="text-muted-foreground">
					{candidates.length} quotations share a package, flight and total of {savedAmount(totalAmount)}.
				</p>
			</div>
			<div className="grid grid-cols-2 gap-x-2 gap-y-3 tabular-nums sm:gap-x-4">
				{candidates.map((candidate, index) => (
					<article
						key={candidate.id}
						aria-labelledby={candidate.id}
						className="row-span-6 grid min-w-0 grid-rows-subgrid rounded-xl border p-2 sm:p-4"
					>
						<header className="space-y-1">
							<h3 id={candidate.id}>
								<Link
									href={`/quotations/review/${candidate.id}`}
									className="font-semibold text-primary underline underline-offset-4 sm:text-base"
								>
									{candidate.reference}
								</Link>
							</h3>
							<p className="text-xs text-muted-foreground">Saved {revisionDate(candidate.createdAt)} MYT</p>
							<p>{candidate.packageName || "Package not recorded"}</p>
							<p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
								{candidate.flight ? (
									<>
										<span>{candidate.flight.flight}</span>
										<span>
											{candidate.flight.departure_sector} {candidate.flight.departure_date}
										</span>
										<span>
											{candidate.flight.return_sector} {candidate.flight.return_date}
										</span>
									</>
								) : (
									"Flight not recorded"
								)}
							</p>
						</header>
						{rows.map(({ type, label, empty, values, differs }) => (
							<section
								key={type}
								className={`space-y-2 rounded-md p-2 sm:p-3 ${differs ? "bg-accent text-accent-foreground" : "bg-surface"}`}
							>
								<h4 className="flex flex-wrap justify-between gap-1 text-xs font-medium">
									{label}
									{differs && <span>Differs</span>}
								</h4>
								{!values[index].length && <p>{empty}</p>}
								{values[index].map(({ description, quantity, rate }, line) => (
									<div key={line}>
										<p className="font-semibold">{description.trim() || "Not recorded"}</p>
										<p className="text-xs">
											{quantity} pax × {savedAmount(rate)}
										</p>
										<p className="font-medium">
											{type === "discount" && "−"}
											{savedAmount(quantity * rate)}
										</p>
									</div>
								))}
							</section>
						))}
						<div>
							<h4 className="text-xs text-muted-foreground">Notes</h4>
							<p className="whitespace-pre-wrap">{candidate.notes?.trim() || "Not recorded"}</p>
						</div>
						<footer className="flex flex-wrap items-end justify-between gap-2 border-t pt-3">
							<div>
								<p className="text-xs text-muted-foreground">Saved total</p>
								<p className="font-semibold sm:text-lg">{savedAmount(totalAmount)}</p>
							</div>
							<Button
								variant="outline"
								disabled={busy}
								aria-label={`Archive ${candidate.reference}`}
								onClick={() => onSelect({ candidate, reviewToken })}
							>
								Archive
							</Button>
						</footer>
					</article>
				))}
			</div>
		</Card>
	);
}

export default function DuplicatesPage() {
	const { isAuthenticated } = useConvexAuth();
	const groups: Groups | Error | undefined = useQueries(isAuthenticated ? queries : {}).groups;
	const archive = useMutation(api.quotations.archiveQuotation);
	const [decision, setDecision] = useState<Decision | null>(null);
	const [busy, setBusy] = useState(false);
	const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
	const feedback = useRef<HTMLParagraphElement>(null);
	const stale =
		decision &&
		!(Array.isArray(groups) && groups.some((group) => group.reviewToken === decision.reviewToken));

	async function confirm() {
		if (!decision || stale || busy) return;
		const { candidate, reviewToken } = decision;
		setBusy(true);
		setResult(null);
		try {
			await archive({ id: candidate.id, duplicateReviewToken: reviewToken });
			setResult({ success: true, message: `Archived ${candidate.reference}.` });
		} catch {
			setResult({
				success: false,
				message: `Could not confirm archive of ${candidate.reference}. Reload to check its status.`,
			});
		} finally {
			setBusy(false);
			setDecision(null);
		}
	}

	return (
		<div className="workspace-page max-w-7xl space-y-4 md:space-y-6">
			<div>
				<h1 className="text-xl font-bold tracking-tight md:text-2xl">Compare saved quotations</h1>
				<p className="text-sm text-muted-foreground">
					{Array.isArray(groups) && groups.length > 0 && (
						<span>
							{groups.length} duplicate {groups.length === 1 ? "group" : "groups"}.{" "}
						</span>
					)}
					Matching totals can hide different allocations. Confirm the client’s choice before archiving.
				</p>
			</div>
			{result && (
				<p
					ref={feedback}
					tabIndex={-1}
					role={result.success ? "status" : "alert"}
					className={result.success ? "text-sm" : "text-sm text-destructive"}
				>
					{result.message}
				</p>
			)}
			{groups === undefined ? (
				<div role="status">
					<span className="sr-only">Loading duplicate quotations…</span>
					<Skeleton className="h-48" />
				</div>
			) : groups instanceof Error ? (
				<p role="alert" className="text-destructive">
					Unable to load duplicate quotations. Reload to try again.
				</p>
			) : !groups.length ? (
				<Card className="text-center text-muted-foreground">No duplicates found!</Card>
			) : (
				groups.map((group) => (
					<Comparison
						key={group.candidates[0].id}
						group={group}
						busy={busy}
						onSelect={(next) => {
							setResult(null);
							setDecision(next);
						}}
					/>
				))
			)}
			<Dialog
				open={!!decision}
				onOpenChange={(open) => {
					if (!open && !busy) {
						if (stale)
							setResult({ success: false, message: "The comparison changed. Review the latest records." });
						setDecision(null);
					}
				}}
			>
				<DialogContent finalFocus={() => feedback.current ?? true}>
					<DialogHeader>
						<DialogTitle>Archive {decision?.candidate.reference}?</DialogTitle>
						<DialogDescription>
							This quotation will move to the archived list. Its saved details will remain available.
						</DialogDescription>
					</DialogHeader>
					{stale && !busy && (
						<p role="alert">The comparison changed. Close this dialog and review the latest records.</p>
					)}
					<DialogFooter>
						<DialogClose disabled={busy} render={<Button variant="outline" />}>
							Cancel
						</DialogClose>
						<Button variant="destructive" disabled={busy || !!stale} onClick={confirm}>
							{busy ? "Archiving…" : "Archive"}
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
