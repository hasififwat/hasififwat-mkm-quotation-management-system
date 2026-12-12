"use client";

import { useState } from "react";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import {
	Dialog, DialogClose, DialogContent, DialogDescription,
	DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { usePackageUploadContext } from "../Context/PackageUploadContext";
import { seasonalPricingSchema, type seasonalRoomPriceSchema } from "../schema";

type DraftRoom = z.input<typeof seasonalRoomPriceSchema>;

export default function SetSeasonalPriceButton({ disabled }: { disabled: boolean }) {
	const { packageData, roomTemplates, seasonalPrices, setSeasonalPrices } = usePackageUploadContext();
	const seasons = [...new Set(packageData?.map(pkg => pkg.season))];
	const [open, setOpen] = useState(false);
	const [season, setSeason] = useState("");
	const [drafts, setDrafts] = useState(new Map<string, DraftRoom[]>());
	const rooms = drafts.get(season) ?? seasonalPrices.find(item => item.season === season)?.rooms ??
		(season ? roomTemplates.map(({ name, price, enabled }) => ({ room_type: name, price, enabled })) : []);
	const result = seasonalPricingSchema.safeParse({ season, rooms });

	function updateRoom(index: number, patch: Partial<DraftRoom>) {
		const updated = rooms.map((room, i) => i === index ? { ...room, ...patch } : room);
		setDrafts(new Map(drafts).set(season, updated));
	}

	return (
		<Dialog open={open} onOpenChange={next => {
			setOpen(next);
			if (next) {
				setDrafts(new Map());
				setSeason(seasons.length === 1 ? seasons[0] : "");
			}
		}}>
			<DialogTrigger disabled={disabled} render={<Button variant="outline">Set seasonal rates</Button>} />
			<DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
				<DialogHeader className="pr-6">
					<DialogTitle>Seasonal room rates</DialogTitle>
					<DialogDescription>Set RM per person for new packages. Apply one season at a time. Save the packages to store these rates.</DialogDescription>
				</DialogHeader>
				<label className="grid min-w-0 gap-2 font-medium">
					Season
					<select className="h-10 w-full rounded-md border border-input bg-surface px-3" value={season} onChange={event => setSeason(event.target.value)}>
						<option value="">Choose a season</option>
						{seasons.map(value => <option key={value}>{value}</option>)}
					</select>
				</label>
				{season && !rooms.length && <p role="status">No room templates available.</p>}
				{rooms.map((room, index) => {
					const error = result.error?.issues.find(issue => issue.path[1] === index);
					return (
						<div key={room.room_type} className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
							<Button type="button" variant="outline" aria-pressed={room.enabled}
								className="h-auto whitespace-normal wrap-anywhere aria-pressed:bg-accent aria-pressed:text-accent-foreground"
								onClick={() => updateRoom(index, { enabled: !room.enabled })}>
								{room.room_type} · {room.enabled ? "Enabled" : "Disabled"}
							</Button>
							{room.enabled && (
								<Input type="number" min="0" step="0.01" className="max-w-36 text-right tabular-nums"
									aria-label={`${room.room_type} price (RM)`} value={room.price}
									aria-invalid={!!error} aria-describedby={error ? `rate-${index}` : undefined}
									onChange={event => updateRoom(index, { price: event.target.value })} />
							)}
							{error && <p id={`rate-${index}`} role="alert" className="text-destructive">{error.message}</p>}
						</div>
					);
				})}
				<DialogFooter>
					<DialogClose render={<Button variant="outline" type="button">Cancel</Button>} />
					<Button disabled={!rooms.length || !result.success} onClick={() => {
						if (!result.success) return;
						setSeasonalPrices([...seasonalPrices.filter(item => item.season !== season), result.data]);
						setOpen(false);
					}}>Apply to draft</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
