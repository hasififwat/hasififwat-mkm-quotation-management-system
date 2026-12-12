import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "~/components/ui/button";
import { TableCell, TableRow } from "~/components/ui/table";
import { cn } from "~/lib/utils";

type DisclosureProps = {
	label: string;
	expanded: boolean;
	detailId: string;
	onToggle: () => void;
};

export function ListDisclosure({ label, expanded, detailId, onToggle }: DisclosureProps) {
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			className="h-7 w-7"
			aria-label={label}
			aria-expanded={expanded}
			aria-controls={expanded ? detailId : undefined}
			onClick={onToggle}
		>
			<ChevronDown aria-hidden="true" className={cn(
				"h-4 w-4 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none",
				expanded && "rotate-180",
			)} />
		</Button>
	);
}

type DetailRowProps = {
	id: string;
	columns: number;
	children: ReactNode;
};

export function ListDetailRow({ id, columns, children }: DetailRowProps) {
	return (
		<TableRow id={id} className="hover:bg-transparent">
			<TableCell colSpan={columns} className="p-0 border-b whitespace-normal wrap-anywhere">
				{children}
			</TableCell>
		</TableRow>
	);
}

type PageAction = {
	label: string;
	onClick: (() => void) | undefined;
};

type ListPaginationProps = {
	previous: PageAction;
	next: PageAction;
	summary?: string;
	hideControls?: boolean;
};

export function ListPagination({ previous, next, summary, hideControls }: ListPaginationProps) {
	const buttonClass = cn("gap-1", summary && "px-2");
	return (
		<div className={summary
			? "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 border-t p-3"
			: "flex items-center justify-end gap-2 px-4 py-3 border-t border-border"
		}>
			{!hideControls && (
				<Button type="button" variant="outline" size="sm" onClick={previous.onClick} disabled={!previous.onClick} className={buttonClass}>
					<ChevronLeft className="size-4" />{previous.label}
				</Button>
			)}
			{summary && (
				<span className="col-start-2 min-w-0 text-center text-xs text-muted-foreground tabular-nums wrap-anywhere">
					{summary}
				</span>
			)}
			{!hideControls && (
				<Button type="button" variant="outline" size="sm" onClick={next.onClick} disabled={!next.onClick} className={buttonClass}>
					{next.label}<ChevronRight className="size-4" />
				</Button>
			)}
		</div>
	);
}

type ListStatusProps = {
	kind: "loading" | "empty" | "error";
	children: string;
};

export function ListStatus({ kind, children }: ListStatusProps) {
	if (kind === "error") {
		return <p role="alert" className="px-4 py-3 text-sm text-muted-foreground">{children}</p>;
	}
	return <p role="status" className={kind === "loading" ? "sr-only" : undefined}>{children}</p>;
}
