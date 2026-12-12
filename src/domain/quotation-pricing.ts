import { priceError } from "./submission-validation";

type DraftLine = { price: number; pax: number };

export function quotationCents(items: readonly { unit_price: number; quantity: number }[]) {
	let total = 0;
	for (const item of items) {
		const cents = Math.round(item.unit_price * 100) * item.quantity;
		if (!Number.isSafeInteger(cents) || !Number.isSafeInteger(total + cents)) return null;
		total += cents;
	}
	return total;
}

export function draftPricing(rooms: DraftLine[] = [], addons: DraftLine[] = [], discounts: DraftLine[] = []) {
	if (!rooms.length) return { status: "empty" } as const;
	const lines = [...rooms, ...addons, ...discounts];
	if (lines.some(({ price, pax }) => priceError(price) || !Number.isSafeInteger(pax) || pax < 1)) {
		return { status: "invalid" } as const;
	}

	const charge = ({ price, pax }: DraftLine) => ({ unit_price: price, quantity: pax });
	const roomCharges = rooms.map(charge);
	const addonCharges = addons.map(charge);
	const credits = discounts.map(({ price, pax }) => ({ unit_price: -price, quantity: pax }));
	const total = quotationCents([...roomCharges, ...addonCharges, ...credits]);
	const roomTotal = quotationCents(roomCharges);
	const addonTotal = quotationCents(addonCharges);
	const discountTotal = quotationCents(credits);
	if (total === null || roomTotal === null || addonTotal === null || discountTotal === null) {
		return { status: "invalid" } as const;
	}
	return {
		status: "ready",
		pax: rooms.reduce((sum, room) => sum + room.pax, 0),
		rooms: roomTotal / 100,
		addons: addonTotal / 100,
		discounts: discountTotal / 100,
		total: total / 100,
	} as const;
}
