// Run in the browser console on local /clients?pic=Alpha with disposable agents Alpha and Beta.
(async () => {
	const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
	const input = document.querySelector('input[aria-label="Search clients"]');
	if (!input || location.pathname !== "/clients" || location.search !== "?pic=Alpha") {
		throw new Error("Open /clients?pic=Alpha with the synthetic agents first");
	}

	function type(value) {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, value);
		input.dispatchEvent(new Event("input", { bubbles: true }));
	}

	function check(value, pics, query) {
		const params = new URLSearchParams(location.search);
		if (input.value !== value || params.get("q") !== query || params.getAll("pic").join() !== pics) {
			throw new Error(`Expected draft ${value}, agents ${pics} and search ${query}`);
		}
	}

	input.closest('[aria-label="Client directory"]').querySelector('button[aria-haspopup="dialog"]').click();
	await wait(150);
	const beta = document.querySelector('[aria-label="Filter by Beta"]');
	if (!beta || beta.getAttribute("aria-checked") !== "false") throw new Error("Expected an unchecked Beta agent");

	type("Te");
	await wait(30);
	check("Te", "Alpha", null);
	type("Test");
	await wait(30);
	check("Test", "Alpha", null);
	beta.click();
	await wait(100);
	check("Test", "Alpha,Beta", null);
	await wait(600);
	check("Test", "Alpha,Beta", "Test");

	// Keep q identical across history entries so only Back can discard the draft.
	history.pushState(null, "", "/clients?q=Test&pic=Beta");
	await wait(150);
	type("Discard");
	await wait(50);
	check("Discard", "Beta", "Test");
	history.back();
	await wait(750);
	check("Test", "Alpha,Beta", "Test");
	return "PASS: typing, agent selection during debounce and Back with the same query";
})();
