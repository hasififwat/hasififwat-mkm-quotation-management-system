import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";
import vm from "node:vm";
import React from "react";
import { Minus, Plus } from "lucide-react";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const load = typescriptLoader(process.cwd());
const { formatCurrency } = load(path.resolve("src/features/quotation/utils.ts"));
const { quotationCents } = load(path.resolve("src/domain/quotation-pricing.ts"));
const { priceError } = load(path.resolve("src/domain/submission-validation.ts"));
const { quotationFormSchema } = load(path.resolve("src/features/quotation/schema.ts"));
import { renderToStaticMarkup } from "react-dom/server";
import { useController, FormProvider, useFieldArray, useForm, useFormContext } from "react-hook-form";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const filename = path.resolve("src/features/quotation/QuotationBuilder.tsx");
const source = fs.readFileSync(filename, "utf8");
const ast = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const components = ast.statements.filter(node => ts.isFunctionDeclaration(node) && ["RoomPax", "HotelSelection"].includes(node.name?.text));
const compiled = ts.transpileModule(`${components.map(node => node.getText(ast)).join("\n")}\nexports.HotelSelection = HotelSelection;`, {
	compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
});
const exports = {};
const element = tag => function Element({ children, ...props }) {
	return React.createElement(tag, props, children);
};
vm.runInNewContext(compiled.outputText, {
	exports, require, React, useController, formatCurrency, priceError, quotationCents, Minus, Plus, useFieldArray, useFormContext,
	FieldSet: element("fieldset"), FieldLegend: element("legend"), FieldDescription: element("p"),
	Field: element("div"),
	FieldLabel: element("label"), Input: element("input"), FieldError: () => null,
	Checkbox: ({ checked, onCheckedChange, ...props }) => React.createElement("button", {
		...props, role: "checkbox", "aria-checked": checked, onClick: () => onCheckedChange(!checked),
	}),
	Button: element("button"),
}, { filename });

function render(selectedRooms, rooms) {
	function Form() {
		const methods = useForm({ defaultValues: { selected_rooms: selectedRooms } });
		return React.createElement(FormProvider, methods,
			React.createElement(exports.HotelSelection, { selectedPackage: { rooms } }));
	}
	return renderToStaticMarkup(React.createElement(Form)).replaceAll("\u00a0", " ");
}

const rooms = [
	{ room_type: "Quad", price: 1500, enabled: false },
	{ room_type: "Double", price: 1800, enabled: true },
];

test("saved disabled room shows its quoted price, passenger count, charge, and removal control", () => {
	const selected = [{ room_type: "Quad", price: 1200, pax: 2 }, { room_type: "Double", price: 1800, pax: 1 }];
	const html = render(selected, rooms);
	assert.match(html, /room-Quad/);
	assert.match(html, /Unavailable/);
	assert.match(html, /RM 1,200/);
	assert.match(html, /id="pax-Quad"[^>]*value="2"/);
	assert.match(html, /RM 2,400/);
	assert.match(html, /Remove Quad/);
	assert.match(html, /replace/i);
	assert.match(html, /room-Double/);
	assert.deepEqual(selected, [{ room_type: "Quad", price: 1200, pax: 2 }, { room_type: "Double", price: 1800, pax: 1 }]);
});

test("removed unavailable rooms cannot be selected again", () => {
	const html = render([{ room_type: "Double", price: 1800, pax: 1 }], rooms);
	assert.doesNotMatch(html, /room-Quad|pax-Quad|Remove Quad/);
	assert.match(html, /room-Double/);
});

test("saved room absent from current options stays visible for an explicit decision", () => {
	const html = render([{ room_type: "Quad", price: 1200, pax: 2 }], rooms.filter(room => room.room_type !== "Quad"));
	assert.match(html, /room-Quad/);
	assert.match(html, /RM 1,200/);
	assert.match(html, /Unavailable/);
	assert.match(html, /Remove Quad/);
});

test("enabled room keeps its entered price when the package price changes", () => {
	const html = render([{ room_type: "Double", price: 1700, pax: 2 }], rooms);
	assert.match(html, /RM 1,700.00 per pax/);
	assert.match(html, /Catalog rate RM 1,800.00/);
	assert.match(html, /Room total RM 3,400.00/);
	assert.match(html, /Remove and select this room again to use the current price/);
	assert.match(html, /id="pax-Double"[^>]*value="2"/);
});

test("mixed rooms show separate charges and named controls", () => {
	const html = render([{ room_type: "Quad", price: 100.29, pax: 3 }, { room_type: "Double", price: 0, pax: 1 }], rooms);
	assert.match(html, /Room total RM 300\.87/);
	assert.match(html, /Room total RM 0\.00/);
	assert.match(html, /Increase pax for Quad/);
	assert.match(html, /Decrease pax for Double/);
});

test("invalid passenger counts show no charge and block the next step", () => {
	for (const pax of [NaN, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
		const selected_rooms = [{ room_type: "Double", price: 1800, pax }];
		assert.match(render(selected_rooms, rooms), /Room total Unavailable/);
		const result = quotationFormSchema.safeParse({ client_id: "c", package_id: "p", flight_id: "f", selected_rooms });
		assert.equal(result.success, false);
		assert.equal(result.error.issues[0].path.join("."), "selected_rooms.0.pax");
	}
});
