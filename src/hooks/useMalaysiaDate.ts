import { useSyncExternalStore } from "react";
import { malaysiaDate, msUntilMalaysiaMidnight } from "~/domain/package-availability";

function subscribe(onChange: () => void) {
	let timer: number;
	function refresh() {
		window.clearTimeout(timer);
		timer = window.setTimeout(refresh, msUntilMalaysiaMidnight(Date.now()));
		onChange();
	}
	refresh();
	window.addEventListener("focus", refresh);
	document.addEventListener("visibilitychange", refresh);
	return () => {
		window.clearTimeout(timer);
		window.removeEventListener("focus", refresh);
		document.removeEventListener("visibilitychange", refresh);
	};
}

export function useMalaysiaDate() {
	return useSyncExternalStore(subscribe, () => malaysiaDate(Date.now()), () => null);
}
