"use client";

import {
	getCoreRowModel,
	getExpandedRowModel,
	getGroupedRowModel,
	getSortedRowModel,
	useReactTable,
	type ExpandedState,
	type SortingState,
} from "@tanstack/react-table";
import { api } from "convex/_generated/api";
import { useMutation } from "convex/react";
import {
	Archive, ArrowDown, ArrowUp, ArrowUpDown, ChevronDown,
	Copy, MoreHorizontal, PencilIcon,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { TableSkeletonRows } from "@/components/loading/TableSkeletonRows";
import { Badge, badgeVariants } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ListStatus } from "@/components/ui/list-controls";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { columns, type PackageListRow, type PackageWithRooms } from "./columns";

const availabilityColors = {
	Active: "bg-emerald-500",
	Expired: "bg-muted-foreground",
	Unscheduled: "bg-slate-400",
	"Needs review": "bg-amber-500",
};

const sourceDescriptions = {
	sync: "Created or matched by MFF sync and managed automatically",
	unsync: "Manually edited after MFF sync. Sync will not overwrite this package.",
	manual: "Manually created. Sync does not affect this package.",
};

function Sections({ pkg }: { pkg: PackageWithRooms }) {
	const sections = [
		["Hotel Details", pkg.hotels.some(hotel => hotel.enabled || hotel.name?.trim() || hotel.meals.length)],
		["Room Details", pkg.rooms.some(room => room.enabled || room.price > 0)],
		["Inclusion/Exclusion", Boolean(pkg.inclusions?.trim() || pkg.exclusions?.trim())],
		["Flight Details", pkg.flights.length > 0],
	] as const;

	return (
		<div className="flex flex-wrap gap-1">
			{sections.map(([label, filled]) => {
				const description = filled ? `${label} completed` : `${label} is missing`;
				return (
					<Tooltip key={label}>
						<TooltipTrigger
							aria-label={description}
							className={badgeVariants({ variant: "chip" })}
						>
							<span aria-hidden="true" className={cn("size-1.5 shrink-0 rounded-full", filled ? "bg-emerald-500" : "bg-red-500")} />
							{label}
						</TooltipTrigger>
						<TooltipContent>{description}</TooltipContent>
					</Tooltip>
				);
			})}
		</div>
	);
}

function PackageStatus({ pkg }: { pkg: PackageWithRooms }) {
	const updatePackageStatus = useMutation(api.packages.updatePackageStatus);
	const [updating, setUpdating] = useState(false);

	async function changeStatus(status: "published" | "unpublished") {
		setUpdating(true);
		try {
			await updatePackageStatus({ id: pkg._id, status });
		} catch {
			toast.error("Could not change package status.");
		} finally {
			setUpdating(false);
		}
	}

	return (
		<DropdownMenu>
			<DropdownMenuTrigger asChild>
				<Button
					variant="outline"
					size="sm"
					disabled={updating}
					className={cn("h-auto min-h-8 max-w-full gap-1 px-2 text-xs whitespace-normal wrap-anywhere",
						pkg.status === "published" && "border-transparent bg-accent text-accent-foreground")}
				>
					{updating ? "Updating…" : pkg.status.charAt(0).toUpperCase() + pkg.status.slice(1)}
					<ChevronDown className="size-3.5" />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align="start">
				<DropdownMenuItem disabled={updating || pkg.status === "published"} onSelect={() => changeStatus("published")}>
					Publish
				</DropdownMenuItem>
				<DropdownMenuItem disabled={updating || pkg.status === "unpublished"} onSelect={() => changeStatus("unpublished")}>
					Unpublish
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

const caption = "mb-1 block text-xs font-medium text-muted-foreground @4xl:hidden";
const field = "min-w-0 p-0 whitespace-normal wrap-anywhere @4xl:p-2";
const widths: Record<string, string> = {
	departures: "w-32", status: "w-36", sections: "w-48", source: "w-20", created_at: "w-28", action: "w-16",
};

interface DataTableProps {
	data: PackageListRow[];
	handlePreview: (pkg: PackageWithRooms) => void;
	isLoading: boolean;
}

export function DataTable({ data, handlePreview, isLoading }: DataTableProps) {
	const jumpTarget = useRef<HTMLElement | null>(null);
	const archivePackage = useMutation(api.packages.archivePackage);
	const [sorting, setSorting] = useState<SortingState>([]);
	const [expanded, setExpanded] = useState<ExpandedState>(true);
	const table = useReactTable({
		data,
		columns,
		getRowId: pkg => pkg._id,
		getCoreRowModel: getCoreRowModel(),
		getGroupedRowModel: getGroupedRowModel(),
		getExpandedRowModel: getExpandedRowModel(),
		getSortedRowModel: getSortedRowModel(),
		onSortingChange: setSorting,
		onExpandedChange: setExpanded,
		groupedColumnMode: false,
		initialState: { expanded: true, grouping: ["season"], columnVisibility: { season: false } },
		state: { sorting, expanded },
	});

	async function handleArchive(pkg: PackageWithRooms) {
		if (!confirm("Archive this package? It will be hidden from the listing.")) return;
		try {
			await archivePackage({ id: pkg._id });
		} catch {
			toast.error("Could not archive the package.");
		}
	}

	// Reading an empty grouped model while pending makes TanStack reset the initial expansion.
	const rows = isLoading ? [] : table.getRowModel().rows;
	const groups = rows.flatMap(row => row.getIsGrouped() && row.original.season?.trim()
		? [{ id: row.id, season: row.original.season }] : []
	).sort((a, b) => a.season.localeCompare(b.season));
	const count = table.getVisibleLeafColumns().length;

	return (
		<TooltipProvider>
			{isLoading && <ListStatus kind="loading">Loading packages…</ListStatus>}
			{groups.length > 1 && (
				<div className="flex items-center justify-between gap-2 border-b px-4 py-1">
					<span className="text-xs text-muted-foreground tabular-nums">{data.length} packages</span>
					<DropdownMenu>
						<DropdownMenuTrigger asChild>
							<Button variant="ghost" size="sm">Jump to season <ChevronDown /></Button>
						</DropdownMenuTrigger>
						<DropdownMenuContent
							align="end"
							className="max-w-60"
							onCloseAutoFocus={event => {
								const target = jumpTarget.current;
								jumpTarget.current = null;
								if (!target?.isConnected) return;
								event.preventDefault();
								target.focus({ preventScroll: true });
								target.scrollIntoView({ block: "start" });
							}}
						>
							{groups.map(group => (
								<DropdownMenuItem
									key={group.id}
									className="wrap-anywhere"
									onSelect={() => { jumpTarget.current = document.getElementById(group.id); }}
								>
									{group.season}
								</DropdownMenuItem>
							))}
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			)}
			<Table aria-label="Packages" aria-busy={isLoading} className="block tabular-nums @4xl:table @4xl:table-fixed">
				<TableHeader className="block bg-surface-raised text-xs @4xl:table-header-group">
					<TableRow className="flex items-center justify-between px-2 hover:bg-transparent @4xl:table-row">
						{table.getVisibleLeafColumns().map(column => {
							const sorted = column.getIsSorted();
							const Icon = sorted === "asc" ? ArrowUp : sorted === "desc" ? ArrowDown : ArrowUpDown;
							const title = column.columnDef.header;
							return (
								<TableHead key={column.id} scope="col"
									aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
									className={cn("content-center", widths[column.id], !column.getCanSort() && "@max-4xl:sr-only", column.id === "name" && "@4xl:pl-4")}
								>
									{column.getCanSort() ? (
										<button type="button" onClick={column.getToggleSortingHandler()} className="inline-flex min-h-8 items-center gap-1 hover:text-foreground">
											{String(title)} <Icon className="size-3.5" />
										</button>
									) : String(title)}
								</TableHead>
							);
						})}
					</TableRow>
				</TableHeader>
				<TableBody className="block @4xl:table-row-group">
					{isLoading ? <TableSkeletonRows columns={count} /> : rows.length === 0 ? (
						<TableRow className="block @4xl:table-row">
							<TableCell colSpan={count} className="block p-8 text-center whitespace-normal @4xl:table-cell">
								<ListStatus kind="empty">No packages found.</ListStatus>
							</TableCell>
						</TableRow>
					) : rows.map(row => {
						const pkg = row.original;
						if (row.getIsGrouped()) {
							const open = row.getIsExpanded();
							return (
								<TableRow key={row.id} className={cn("block bg-surface-raised @4xl:table-row", open && "bg-accent text-accent-foreground hover:bg-accent")}>
									<TableCell colSpan={count} className="block p-0 @4xl:table-cell">
										<button type="button" id={row.id} aria-expanded={open} onClick={row.getToggleExpandedHandler()}
											className="flex w-full items-center gap-2 px-4 py-3 text-left font-semibold whitespace-normal wrap-anywhere focus-visible:-outline-offset-4">
											<ChevronDown className={cn("size-4 shrink-0", !open && "-rotate-90")} />
											{pkg.season?.trim() || "N/A"}
											<span className="ml-auto shrink-0 text-xs font-normal">
												{row.subRows.length} package{row.subRows.length !== 1 ? "s" : ""}
											</span>
										</button>
									</TableCell>
								</TableRow>
							);
						}

						const source = pkg.source ?? "manual";
						const editUrl = `/packages/edit/${pkg._id}`;
						return (
							<TableRow key={row.id} className="relative grid grid-cols-2 items-start gap-3 p-4 hover:bg-surface-hover @4xl:table-row">
								<TableHead scope="row" className="col-span-full h-auto py-0 pr-10 pl-0 whitespace-normal text-foreground @4xl:py-4 @4xl:pr-2 @4xl:pl-4">
									<div className="flex items-start gap-2">
										<Button onClick={() => handlePreview(pkg)} size="icon-sm" variant="ghost" aria-label={`Preview and copy ${pkg.name}`}>
											<Copy />
										</Button>
										<div className="min-w-0 wrap-anywhere">
											<Link href={editUrl} className="block text-primary hover:underline">{pkg.name || "N/A"}</Link>
											<span className="text-xs font-normal text-muted-foreground">{pkg.duration} · {pkg.year}</span>
										</div>
									</div>
								</TableHead>
								<TableCell className={field}>
									<div className="flex flex-col items-start gap-1">
										<Badge variant="chip">
											<span aria-hidden="true" className={cn("size-1.5 rounded-full", availabilityColors[pkg.availability])} />
											{pkg.availability}
										</Badge>
										<span>{pkg.flights.length} departure{pkg.flights.length !== 1 ? "s" : ""}</span>
									</div>
								</TableCell>
								<TableCell className={field}>
									<span aria-hidden="true" className={caption}>Status</span>
									<PackageStatus pkg={pkg} />
								</TableCell>
								<TableCell className={cn(field, "col-span-full")}>
									<span aria-hidden="true" className={caption}>Sections</span>
									<Sections pkg={pkg} />
								</TableCell>
								<TableCell className={field}>
									<span aria-hidden="true" className={caption}>Source</span>
									<Tooltip>
										<TooltipTrigger className="underline decoration-dotted underline-offset-4">{source}</TooltipTrigger>
										<TooltipContent className="max-w-60">{sourceDescriptions[source]}</TooltipContent>
									</Tooltip>
								</TableCell>
								<TableCell className={field}>
									<span aria-hidden="true" className={caption}>Created</span>
									{new Date(pkg.created_at).toLocaleDateString("en-GB")}
								</TableCell>
								<TableCell className="absolute top-4 right-4 p-0 @4xl:static @4xl:p-2">
									<DropdownMenu>
										<DropdownMenuTrigger asChild>
											<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${pkg.name}`}><MoreHorizontal /></Button>
										</DropdownMenuTrigger>
										<DropdownMenuContent align="end">
											<DropdownMenuItem asChild>
												<Link href={editUrl}><PencilIcon /> Edit</Link>
											</DropdownMenuItem>
											<DropdownMenuItem variant="destructive" onSelect={() => handleArchive(pkg)}>
												<Archive /> Archive
											</DropdownMenuItem>
										</DropdownMenuContent>
									</DropdownMenu>
								</TableCell>
							</TableRow>
						);
					})}
				</TableBody>
			</Table>
		</TooltipProvider>
	);
}
