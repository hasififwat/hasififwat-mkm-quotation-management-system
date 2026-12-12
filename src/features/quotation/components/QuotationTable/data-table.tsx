"use client";

import type {
	Cell,
	ColumnDef,
	ExpandedState,
	SortingState,
	VisibilityState,
} from "@tanstack/react-table";
import {
	flexRender,
	getCoreRowModel,
	getExpandedRowModel,
	useReactTable,
} from "@tanstack/react-table";
import { api } from "convex/_generated/api";
import type { Id } from "convex/_generated/dataModel";
import { toast } from "sonner";
import { useMutation } from "convex/react";
import {
	Archive,
	Eye,
	MoreHorizontal,
	PencilIcon,
} from "lucide-react";
import { Fragment, useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ListDetailRow, ListDisclosure, ListPagination, ListStatus } from "~/components/ui/list-controls";
import { TableSkeletonRows } from "@/components/loading/TableSkeletonRows";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/components/ui/table";
import { COLUMN_LABELS, type Quotation } from "./columns";
import { cn } from "~/lib/utils";
import { QuotationExpandedRow, savedAmount } from "./QuotationExpandedRow";

function detailId(quotation: Quotation) {
	return `quotation-${quotation.id}-details`;
}

function canEdit(row: Quotation, archived: boolean) {
	return !archived && (!row.inquiry_id || row.status === "active");
}

interface DataTableProps<TValue> {
	columns: ColumnDef<Quotation, TValue>[];
	data: Quotation[];
	archived?: boolean;
	isLoading?: boolean;
	isDone?: boolean;
	isFirstPage?: boolean;
	onPreviousPage?: () => void;
	onNextPage?: () => void;
	sorting?: SortingState;
	onSortChange?: (sorting: SortingState) => void;
	columnVisibility?: VisibilityState;
	onColumnVisibilityChange?: (visibility: VisibilityState) => void;
}

export function DataTable<TValue>({
	columns,
	data = [],
	archived = false,
	isLoading = false,
	isDone = true,
	isFirstPage = true,
	onPreviousPage,
	onNextPage,
	sorting,
	onSortChange,
	columnVisibility = {},
	onColumnVisibilityChange,
}: DataTableProps<TValue>) {
	const archiveQuotation = useMutation(api.quotations.archiveQuotation);
	const router = useRouter();
	const archiveFamily = useMutation(api.quotationFamilies.archive);
	const [expanded, setExpanded] = useState<ExpandedState>({});

	const handleArchive = useCallback(
		async (quotation: Quotation) => {
			if (!confirm("Archive this family? Saved revisions remain available in history.")) return;
			try {
				if (quotation.family_id) await archiveFamily({ family_id: quotation.family_id });
				else await archiveQuotation({ id: quotation.id as Id<"quotations"> });
				router.refresh();
			} catch (error) {
				toast.error(error instanceof Error ? error.message : "Could not archive quotation family");
			}
		},
		[archiveQuotation, archiveFamily, router],
	);

	const table = useReactTable({
		data,
		columns,
		getCoreRowModel: getCoreRowModel(),
		getExpandedRowModel: getExpandedRowModel(),
		getRowId: row => row.id,
		getRowCanExpand: () => true,
		manualSorting: true,
		state: {
			sorting: sorting ?? [],
			columnVisibility,
			expanded,
		},
		onExpandedChange: setExpanded,
		onSortingChange: (updater) => {
			const next =
				typeof updater === "function" ? updater(sorting ?? []) : updater;
			onSortChange?.(next);
		},
		onColumnVisibilityChange: (updater) => {
			const next =
				typeof updater === "function" ? updater(columnVisibility) : updater;
			onColumnVisibilityChange?.(next);
		},
	});

	const renderDropdownMenu = useCallback(
		(quotation: Quotation) => {
			return (
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="ghost" className="h-8 w-8 p-0">
							<span className="sr-only">Open menu for {quotation.quotation_number || quotation.client_name}</span>
							<MoreHorizontal className="h-4 w-4" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem asChild>
							<Link href={`/quotations/review/${quotation.id}`}><Eye />Preview</Link>
						</DropdownMenuItem>
						{quotation.family_id && <DropdownMenuItem asChild>
							<Link href={`/quotations/${quotation.id}/history`}>Family history</Link>
						</DropdownMenuItem>}
						{canEdit(quotation, archived) && <DropdownMenuItem asChild>
							<Link href={`/quotations/edit/${quotation.id}`}><PencilIcon />Edit current</Link>
						</DropdownMenuItem>}
						{!archived && !quotation.inquiry_id && <DropdownMenuItem
							onClick={() => handleArchive(quotation)}
							className="text-muted-foreground"
						>
							<Archive className="mr-2 h-4 w-4" />
							{quotation.family_id ? "Archive family" : "Archive"}
						</DropdownMenuItem>}
					</DropdownMenuContent>
				</DropdownMenu>
			);
		},
		[handleArchive, archived],
	);

	const renderCell = useCallback(
		(cell: Cell<Quotation, unknown>) => {
			const columnId = cell.column.id;
			const row = cell.row.original;

			if (columnId === "expand") {
				const isExpanded = cell.row.getIsExpanded();
				return (
					<ListDisclosure
						label={`${isExpanded ? "Collapse" : "Expand"} quotation details for ${row.quotation_number || row.client_name}`}
						expanded={isExpanded}
						detailId={detailId(row)}
						onToggle={cell.row.getToggleExpandedHandler()}
					/>
				);
			}

			if (columnId === "quotation_number") {
				return (
					<div className="flex flex-col gap-1">
						<div className="flex">
							<Link
								href={`/quotations/review/${row.id}`}
								className="rounded-sm font-semibold text-accent-foreground hover:underline"
							>
								{row.quotation_number || "Reference unavailable"}
							</Link>
						</div>
						{row.is_stale && (
							<p className="text-xs font-medium text-amber-800 dark:text-amber-300">
								Some saved details may be missing or out of date. Select Preview to check the quotation.
							</p>
						)}
						<div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground">
							<Link className="hover:underline" href={`/quotations/review/${row.id}`}>Preview</Link>
							{canEdit(row, archived) && (
								<Link className="hover:underline" href={`/quotations/edit/${row.id}`}>Edit current</Link>
							)}
						</div>
					</div>
				);
			}

			if (columnId === "client_name") {
				return (
					<Link
						href={`/clients/${row.client_id}`}
						className="rounded-sm font-medium text-accent-foreground hover:underline"
					>
						{row.client_name || "Name unavailable"}
					</Link>
				);
			}

			if (columnId === "package") {
				return row.package_provenance === "saved" ? (
					<div>
						<p>{row.package.name || "Name not recorded"}</p>
						<p className="text-xs text-muted-foreground">{row.package.year || "Year not recorded"}</p>
					</div>
				) : "Package not recorded";
			}

			if (columnId === "total_amount") {
				return savedAmount(row.total_amount);
			}

			if (columnId === "status") {
				const status = row.status;
				let variant: "default" | "secondary" | "destructive" | "outline" =
					"default";
				switch (status) {
					case "active": variant = "outline"; break;
					case "closed": variant = "secondary"; break;
					case "draft": variant = "secondary"; break;
					case "sent": variant = "outline"; break;
					case "accepted": variant = "default"; break;
					case "revised": variant = "outline"; break;
					case "superseded": variant = "secondary"; break;
					case "rejected": variant = "destructive"; break;
				}
				const capStatus = status.charAt(0).toUpperCase() + status.slice(1);
				return <Badge variant={variant}>{capStatus}</Badge>;
			}

			if (columnId === "action") {
				return renderDropdownMenu(row);
			}

			return flexRender(cell.column.columnDef.cell, cell.getContext());
		},
		[renderDropdownMenu, archived],
	);

	const rows = table.getRowModel().rows;
	const visibleColCount = table.getVisibleLeafColumns().length;

	return (
		<div className="@container min-w-0">
			<ListStatus kind="loading">{isLoading ? "Loading quotations…" : ""}</ListStatus>
			<div className="relative">
				<Table aria-label="Quotations" className="block tabular-nums @4xl:table @4xl:table-fixed">
					<TableHeader className="sr-only bg-surface-raised text-xs @4xl:not-sr-only">
						{table.getHeaderGroups().map((headerGroup) => (
							<TableRow key={headerGroup.id}>
								{headerGroup.headers.map((header) => (
									<TableHead key={header.id} scope="col" className={cn(
										["expand", "action"].includes(header.id) && "w-12",
										header.id === "status" && "w-28",
										header.id === "total_amount" && "w-36 text-right",
									)}>
										{header.isPlaceholder
											? null
											: flexRender(
													header.column.columnDef.header,
													header.getContext(),
												)}
									</TableHead>
								))}
							</TableRow>
						))}
					</TableHeader>
					<TableBody aria-busy={isLoading} className="block @4xl:table-row-group @max-4xl:[&_tr[id]]:block @max-4xl:[&_tr[id]>td]:block">
						{isLoading && rows.length === 0 ? (
							<TableSkeletonRows columns={visibleColCount} />
						) : rows.length > 0 ? (
							rows.map((row) => (
								<Fragment key={row.id}>
									<TableRow className={cn(
										"relative grid grid-cols-2 items-start gap-3 p-4 hover:bg-surface-hover @4xl:table-row",
										!table.getColumn("quotation_number")?.getIsVisible() && "pt-14",
										row.getIsExpanded() && "bg-accent hover:bg-accent",
									)}>
										{row.getVisibleCells().map(cell => {
											const id = cell.column.id;
											if (id === "quotation_number") {
												return <TableHead key={cell.id} scope="row" className="col-span-full h-auto px-9 py-0 whitespace-normal text-foreground wrap-anywhere @4xl:px-2 @4xl:py-3">
													{renderCell(cell)}
												</TableHead>;
											}
											return (
												<TableCell key={cell.id} className={cn(
													"min-w-0 p-0 whitespace-normal wrap-anywhere @4xl:p-2",
													id === "expand" && "absolute top-3 left-3 @4xl:static @4xl:pl-3",
													id === "action" && "absolute top-3 right-3 @4xl:static",
													(id === "client_name" || id === "package") && "col-span-full @md:col-span-1",
													id === "total_amount" && "text-right font-semibold",
												)}>
													{COLUMN_LABELS[id] && <span aria-hidden="true" className="mb-1 block text-xs font-medium text-muted-foreground @4xl:hidden">
														{COLUMN_LABELS[id]}
													</span>}
													{renderCell(cell)}
												</TableCell>
											);
										})}
									</TableRow>
									{row.getIsExpanded() && (
										<ListDetailRow id={detailId(row.original)} columns={visibleColCount}>
											<QuotationExpandedRow quotation={row.original} />
										</ListDetailRow>
									)}
								</Fragment>
							))
						) : (
							<TableRow>
								<TableCell
									colSpan={visibleColCount}
									className="block py-8 text-center whitespace-normal @4xl:table-cell"
								>
									<ListStatus kind="empty">No quotations found.</ListStatus>
								</TableCell>
							</TableRow>
						)}
					</TableBody>
				</Table>
			</div>
			{(onPreviousPage || onNextPage) && (
				<ListPagination
					previous={{ label: "Previous", onClick: isFirstPage || isLoading ? undefined : onPreviousPage }}
					next={{ label: "Next", onClick: isDone || isLoading ? undefined : onNextPage }}
				/>
			)}
		</div>
	);
}
