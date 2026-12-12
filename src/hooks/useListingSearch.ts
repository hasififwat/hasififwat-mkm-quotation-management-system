"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ChangeEvent } from "react";

export function useListingSearch(path: "/clients" | "/quotations") {
	const router = useRouter();
	const params = useSearchParams();
	const searchTerm = params.get("q") ?? "";
	const queryString = params.toString();
	const [searchDraft, setSearchDraft] = useState({ searchTerm, value: searchTerm });
	const localSearch = searchDraft.searchTerm === searchTerm ? searchDraft.value : searchTerm;
	if (searchDraft.searchTerm !== searchTerm) {
		setSearchDraft({ searchTerm, value: searchTerm });
	}

	useEffect(() => {
		if (localSearch === searchTerm) return;
		const timer = setTimeout(() => {
			const params = new URLSearchParams(queryString);
			params.delete("cursor");
			params.delete("offset");
			if (localSearch.trim()) params.set("q", localSearch.trim());
			else params.delete("q");
			const qs = params.toString();
			router.push(`${path}${qs ? `?${qs}` : ""}`, { scroll: false });
		}, path === "/clients" ? 400 : 500);
		return () => clearTimeout(timer);
	}, [localSearch, searchTerm, queryString, router, path]);

	useEffect(() => {
		function restoreSearch() {
			const value = new URLSearchParams(window.location.search).get("q") ?? "";
			setSearchDraft({ searchTerm: value, value });
		}
		window.addEventListener("popstate", restoreSearch);
		return () => window.removeEventListener("popstate", restoreSearch);
	}, []);

	return {
		value: localSearch,
		onChange: (event: ChangeEvent<HTMLInputElement>) => setSearchDraft({ searchTerm, value: event.target.value }),
	};
}
