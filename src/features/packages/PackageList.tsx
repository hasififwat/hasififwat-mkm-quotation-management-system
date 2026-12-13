"use client";

import { useMemo, useState } from "react";
import { Card } from "~/components/ui/card";
import { ListChoices } from "~/components/ui/list-choices";
import { ListStatus } from "~/components/ui/list-controls";
import { TableToolbar } from "~/components/ui/table-toolbar";
import { packageAvailabilities, packageAvailability } from "~/domain/package-availability";
import { useMalaysiaDate } from "~/hooks/useMalaysiaDate";
import { useDebouncedSearch } from "~/hooks/useDebounce";
import type { PackageWithRooms } from "./components/PackageListTable/columns";
import { DataTable } from "./components/PackageListTable/data-table";
import PackagePreviewModal from "./PackagePreviewModal";

interface Props {
	result: PackageWithRooms[] | Error | undefined;
	searchTerm: string;
}

const statuses = [
	{ id: "published", label: "Published" },
	{ id: "unpublished", label: "Unpublished" },
];

function toggle(values: string[], id: string) {
	return values.includes(id) ? values.filter(value => value !== id) : [...values, id];
}

export default function PackageList({ result, searchTerm }: Props) {
	const searchProps = useDebouncedSearch(searchTerm);
	const [preview, setPreview] = useState<PackageWithRooms | null>(null);
	const [selectedSeasons, setSeasons] = useState<string[]>([]);
	const [selectedStatuses, setStatuses] = useState<string[]>([]);
	const [selectedAvailability, setAvailability] = useState<string[]>([]);
	const today = useMalaysiaDate();
	const packages = useMemo(() => Array.isArray(result) && today
		? result.map(pkg => ({ ...pkg, availability: packageAvailability(pkg.flights, today) }))
		: [], [result, today]);
	const seasons = useMemo(() => {
		const values = new Set(selectedSeasons);
		if (Array.isArray(result)) {
			for (const pkg of result) if (pkg.season) values.add(pkg.season);
		}
		return Array.from(values).sort();
	}, [result, selectedSeasons]);
	const filteredData = useMemo(() => packages.filter(pkg =>
		(!selectedSeasons.length || selectedSeasons.includes(pkg.season ?? "")) &&
		(!selectedStatuses.length || selectedStatuses.includes(pkg.status)) &&
		(!selectedAvailability.length || selectedAvailability.includes(pkg.availability))
	), [packages, selectedSeasons, selectedStatuses, selectedAvailability]);

	return (
		<Card className="@container min-w-0 gap-0 overflow-hidden py-0 [&_:is(button,a,input)]:scroll-mt-24" aria-label="Package directory" role="region">
			<TableToolbar
				search={{
					...searchProps,
					label: "Search packages",
					placeholder: "Package name",
					isLoading: result === undefined && Boolean(searchTerm),
				}}
			>
				{seasons.length > 0 && (
					<ListChoices
						label="Season"
						searchLabel="Find season"
						choices={seasons.map(id => ({ id, label: id, checked: selectedSeasons.includes(id) }))}
						activeCount={selectedSeasons.length}
						onToggle={id => setSeasons(prev => toggle(prev, id))}
						actions={selectedSeasons.length ? [{ label: "Clear filter", onClick: () => setSeasons([]) }] : []}
						compact
					/>
				)}
				<ListChoices
					label="Status"
					searchLabel="Find status"
					choices={statuses.map(choice => ({ ...choice, checked: selectedStatuses.includes(choice.id) }))}
					activeCount={selectedStatuses.length}
					onToggle={id => setStatuses(prev => toggle(prev, id))}
					actions={selectedStatuses.length ? [{ label: "Clear filter", onClick: () => setStatuses([]) }] : []}
					compact
				/>
				<ListChoices
					label="Availability"
					searchLabel="Find availability"
					choices={packageAvailabilities.map(id => ({ id, label: id, checked: selectedAvailability.includes(id) }))}
					activeCount={selectedAvailability.length}
					onToggle={id => setAvailability(prev => toggle(prev, id))}
					actions={selectedAvailability.length ? [{ label: "Clear filter", onClick: () => setAvailability([]) }] : []}
					compact
				/>
			</TableToolbar>
			{result instanceof Error ? (
				<ListStatus kind="error">Could not load packages. Reload to try again.</ListStatus>
			) : (
				<DataTable data={filteredData} handlePreview={setPreview} isLoading={result === undefined || !today} />
			)}
			{preview && (
				<PackagePreviewModal pkg={preview} open onOpenChange={open => { if (!open) setPreview(null); }} />
			)}
		</Card>
	);
}
