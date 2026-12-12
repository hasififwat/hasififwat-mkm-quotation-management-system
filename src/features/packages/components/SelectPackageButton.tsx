"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog, DialogClose, DialogContent, DialogDescription,
	DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { SCHEDULE_TARGET_YEAR } from "~/hooks/useExtractPackage";
import { Checkbox } from "~/components/ui/checkbox";
import { usePackageUploadContext } from "../Context/PackageUploadContext";
import { selectedPackageFormSchema } from "../schema";

export type ScheduleSave = "idle" | "saving" | "saved" | "unknown" | "conflict";

export default function SelectPackageButton({ save, onSaveChange }: {
	save: ScheduleSave;
	onSaveChange: (state: ScheduleSave) => void;
}) {
	const { packageData, seasonalPrices } = usePackageUploadContext();
	const [year, setYear] = useState("");
	const [selected, setSelected] = useState<number[]>([]);
	const [error, setError] = useState("");
	const submitted = useRef(false);
	const packages = packageData ?? [];
	const sourceYear = packages[0]?.flights[0]?.year_key;
	const ready = year === SCHEDULE_TARGET_YEAR && packages.length > 0 &&
		packages.every(pkg => pkg.targetPackageId !== undefined);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (submitted.current || !ready) return;
		if (!selected.length) {
			setError("Select at least one package and season.");
			return;
		}

		const result = selectedPackageFormSchema.safeParse({
			year,
			packages: packages.map((pkg, index) => ({ ...pkg, selected: selected.includes(index) })),
		});
		if (!result.success) {
			const issue = result.error.issues[0];
			const pkg = packages[Number(issue.path[1])];
			setError(pkg ? `${pkg.name} · ${pkg.season}. ${issue.message} Correct the CSV and reload this page.` : issue.message);
			return;
		}

		const rates = new Map(seasonalPrices.map(item => [item.season, item.rooms]));
		const payload = result.data.packages.flatMap(({ name, season, flights, selected }, index) => {
			if (!selected) return [];
			return [{
				name, season, flights,
				rooms: rates.get(season) ?? [],
				expectedPackageId: packages[index].targetPackageId,
			}];
		});
		setError("");
		submitted.current = true;
		onSaveChange("saving");
		try {
			const response = await fetch("/api/packages/create-with-flight", {
				method: "POST",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({ year, packages: payload }),
			});
			const body = await response.json();
			if (response.status === 409 && body.code === "SCHEDULE_TARGET_CHANGED") {
				onSaveChange("conflict");
			} else {
				onSaveChange(response.ok && body.success === true ? "saved" : "unknown");
			}
		} catch {
			onSaveChange("unknown");
		}
	}

	return (
		<Dialog>
			<DialogTrigger render={<Button>Select packages</Button>} />
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
				<form onSubmit={submit} className="min-w-0 space-y-4 wrap-anywhere">
					<DialogHeader className="pr-6">
						<DialogTitle>Select packages</DialogTitle>
						<DialogDescription>
							{sourceYear !== SCHEDULE_TARGET_YEAR && `File year ${sourceYear}. `}
							Save to {SCHEDULE_TARGET_YEAR}. Choose each season separately.
						</DialogDescription>
					</DialogHeader>
					<fieldset disabled={save !== "idle"} className="min-w-0 space-y-3">
						<label className="grid gap-2 font-medium">
							Umrah year
							<select required value={year} onChange={event => setYear(event.target.value)} className="h-10 rounded-md border border-input bg-surface px-3">
								<option value="">Choose Umrah year</option>
								<option>{SCHEDULE_TARGET_YEAR}</option>
							</select>
						</label>
						{packages.map((pkg, index) => (
							<label key={index} className="flex items-center gap-3 rounded-lg border p-3 has-checked:bg-accent">
								<Checkbox
									checked={selected.includes(index)}
									disabled={save !== "idle"}
									onCheckedChange={checked => {
										setError("");
										setSelected(current => checked ? [...current, index] : current.filter(i => i !== index));
									}}
								/>
								<span className="min-w-0">
									<strong>{pkg.name} · {pkg.season}</strong>
									<span className="block text-muted-foreground">
										{pkg.flights.length} {pkg.flights.length === 1 ? "flight" : "flights"}
										{" · "}{SCHEDULE_TARGET_YEAR}
										<span className="block font-medium text-foreground">
											{pkg.targetPackageId ? "Update flights only" : "Create unpublished package"}
										</span>
									</span>
								</span>
							</label>
						))}
					</fieldset>
					{error && <p role="alert" className="text-destructive">{error}</p>}
					{save === "conflict" && <p role="alert">The matching packages changed. Nothing was saved. Reload and upload the CSV again to review the new matches.</p>}
					{save === "unknown" && <p role="alert">We could not confirm the save. Your selection is still here. <a className="underline" target="_blank" rel="noopener noreferrer" href="/packages">Check Packages in a new tab</a> before trying again.</p>}
					{save === "saved" && <p role="status">Selection saved. <a className="underline" href="/packages">View packages</a></p>}
					<DialogFooter className="mx-0 mb-0 rounded-lg">
						<DialogClose render={<Button type="button" variant="outline">{save === "idle" ? "Cancel" : "Close"}</Button>} />
						{(save === "idle" || save === "saving") && (
							<Button type="submit" disabled={!ready || save === "saving"}>{save === "saving" ? "Saving…" : "Save selection"}</Button>
						)}
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
