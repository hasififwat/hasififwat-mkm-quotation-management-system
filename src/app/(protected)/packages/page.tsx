"use client";

import { api } from "convex/_generated/api";
import { useQueries } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useMemo } from "react";
import { ListPageLayout } from "~/components/ui/list-page-layout";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "~/components/ui/button";
import PackageList from "~/features/packages/PackageList";

export default function PackageListPage() {
	const searchParams = useSearchParams();
	const searchTerm = searchParams.get("q") || "";
	const queries = useMemo(() => ({
		packages: { query: api.packages.listWithRooms, args: { searchTerm } },
	}), [searchTerm]);
	const result: FunctionReturnType<typeof api.packages.listWithRooms> | Error | undefined =
		useQueries(queries).packages;

	return (
		<ListPageLayout
			title="Travel Packages"
			description="Manage availability, room rates and departures."
			primaryAction={
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button className="scroll-mt-24">
							<Plus /> Create Package
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent align="end">
						<DropdownMenuItem asChild>
							<Link href="/packages/create">Create New Package</Link>
						</DropdownMenuItem>
						<DropdownMenuItem asChild>
							<Link href="/packages/create-from-schedule">Import from flight schedule</Link>
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			}
		>
			<PackageList result={result} searchTerm={searchTerm} />
		</ListPageLayout>
	);
}
