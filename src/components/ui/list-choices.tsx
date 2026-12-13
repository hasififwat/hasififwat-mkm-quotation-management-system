import { Check, Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/popover";
import { Switch } from "~/components/ui/switch";
import { cn } from "~/lib/utils";

type Choice = {
	id: string;
	label: string;
	accessibleLabel?: string;
	checked: boolean;
};

type ListChoicesProps = {
	label: string;
	searchLabel: string;
	choices: Choice[];
	onToggle: (id: string) => void;
	actions: { label: string; onClick: () => void }[];
	activeCount?: number;
	compact?: boolean;
	single?: boolean;
};

export function ListChoices({
	label, searchLabel, choices, onToggle, actions, activeCount = 0, compact, single,
}: ListChoicesProps) {
	const [open, setOpen] = useState(false);
	const selected = single && choices.find(choice => choice.checked);
	const [query, setQuery] = useState("");
	const matches = choices.filter(choice => choice.label.toLowerCase().includes(query.toLowerCase()));

	function changeOpen(next: boolean) {
		setOpen(next);
		if (single && !next) setQuery("");
	}

	return (
		<Popover open={open} onOpenChange={changeOpen}>
			<PopoverTrigger asChild>
				<Button
					type="button"
					variant="outline"
					size={compact ? "sm" : "default"}
					className={cn("max-w-full gap-2", compact && "text-xs", (selected || activeCount > 0) && "border-primary text-primary")}
				>
					<SlidersHorizontal className="h-3.5 w-3.5" />
					{selected ? <span className="max-w-40 truncate">{label} · {selected.label}</span> : label}
					{activeCount > 0 && (
						<Badge variant="secondary" className="h-4 px-1 text-[10px]">{activeCount}</Badge>
					)}
				</Button>
			</PopoverTrigger>
			<PopoverContent className={cn("w-56 p-0", single && "flex max-h-(--radix-popover-content-available-height) w-72 max-w-[calc(100vw-1rem)] flex-col gap-0")} align="start" aria-label={label}>
				<div className="flex items-center gap-2 px-3 py-2 border-b focus-within:ring-2 focus-within:ring-inset focus-within:ring-ring">
					<Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
					<input
						type="text"
						placeholder={`${searchLabel}...`}
						aria-label={searchLabel}
						value={query}
						onChange={event => setQuery(event.target.value)}
						className="min-w-0 flex-1 text-sm bg-transparent outline-none placeholder:text-muted-foreground"
					/>
				</div>
				<div className="max-h-64 overflow-y-auto py-1">
					{single && matches.length === 0 && <p role="status" className="px-3 py-2 text-sm text-muted-foreground">No matches</p>}
					{matches.map(({ id, label, accessibleLabel, checked }) => single ? (
						<button
							key={id}
							type="button"
							aria-pressed={checked}
							className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-muted/50 focus-visible:-outline-offset-2 aria-pressed:bg-accent"
							onClick={() => {
								onToggle(id);
								changeOpen(false);
							}}
						>
							<span className="min-w-0 wrap-anywhere">{label}</span>
							{checked && <Check aria-hidden="true" className="size-4 shrink-0" />}
						</button>
					) : (
						<label key={id} className="flex items-center justify-between gap-2 px-3 py-1.5 text-sm cursor-pointer hover:bg-muted/50 select-none">
							<span className="min-w-0 wrap-anywhere">{label}</span>
							<Switch
								aria-label={accessibleLabel ?? label}
								checked={checked}
								onCheckedChange={() => onToggle(id)}
								className="focus-visible:ring-ring"
							/>
						</label>
					))}
				</div>
				{actions.length > 0 && (
					<div className="flex divide-x border-t">
						{actions.map(action => (
							<button
								key={action.label}
								type="button"
								onClick={() => {
									action.onClick();
									if (single) changeOpen(false);
								}}
								className="flex-1 py-2 text-xs text-muted-foreground hover:text-foreground hover:bg-muted/50 transition-colors focus-visible:-outline-offset-2"
							>
								{action.label}
							</button>
						))}
					</div>
				)}
			</PopoverContent>
		</Popover>
	);
}
