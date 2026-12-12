import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { typescriptLoader } from "./helpers/load-typescript.mjs";

const repo = fileURLToPath(new URL("../", import.meta.url));
const load = typescriptLoader(repo);
const { quotationFormSchema } = load(path.join(repo, "src/features/quotation/schema.ts"));
const { priceError } = load(path.join(repo, "src/domain/submission-validation.ts"));

function form(section, price) {
  return {
    client_id: "client-fixture",
    package_id: "package-fixture",
    flight_id: "flight-fixture",
    selected_rooms: [{ room_type: "Quad", price: 100, pax: 1 }],
    [section]: [{ name: "Fixture", price, pax: 2 }],
  };
}

for (const section of ["adds_ons", "discounts"]) {
  test(`${section} requires whole positive passenger counts on each row`, () => {
    const data = form(section, 12.35);
    for (const pax of [NaN, 0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) {
      data[section][1] = { name: "Group", price: 5.19, pax };
      const result = quotationFormSchema.safeParse(data);
      assert.equal(result.success, false, String(pax));
      assert.equal(result.error.issues[0].path.join("."), `${section}.1.pax`);
    }
    data[section][1].pax = 3;
    assert.deepEqual(quotationFormSchema.parse(data)[section], data[section]);
  });

  for (const price of [0, 0.01, 0.25, 10, 10.25, 1234.56]) {
    test(`${section} accepts numeric amount ${price} without changing cents or zero`, () => {
      const parsed = quotationFormSchema.parse(form(section, price));
      assert.equal(parsed[section][0].price, price);
      assert.equal(typeof parsed[section][0].price, "number");
      assert.equal(parsed[section][0].pax, 2);
    });
  }

  for (const price of [NaN, Infinity, -Infinity, -0.01, 1.001, 10.255, "", " ", null, undefined]) {
    test(`${section} rejects invalid amount ${String(price)} with the shared price feedback`, () => {
      const result = quotationFormSchema.safeParse(form(section, price));
      assert.equal(result.success, false);
      const issue = result.error.issues.find(issue => issue.path.join(".") === `${section}.0.price`);
      assert.ok(issue);
      assert.equal(issue.message, priceError(price));
    });
  }

  test(`${section} accepts intentional zero after a cleared amount is corrected`, () => {
    const data = form(section, NaN);
    assert.equal(quotationFormSchema.safeParse(data).success, false);
    data[section][0].price = 0;
    assert.equal(quotationFormSchema.parse(data)[section][0].price, 0);
  });
}

const { draftPricing } = load(path.join(repo, "src/domain/quotation-pricing.ts"));
const rooms = [{ price: 1200, pax: 3 }, { price: 888.29, pax: 2 }];

test("draft totals use quoted cents, room passengers and signed adjustments", () => {
  const result = draftPricing(rooms, [{ price: 12.35, pax: 3 }], [{ price: 5.19, pax: 2 }]);
  assert.equal(result.status, "ready");
  assert.equal(result.pax, 5);
  assert.equal(result.rooms, 5376.58);
  assert.equal(result.addons, 37.05);
  assert.equal(result.discounts, -10.38);
  assert.equal(result.total, 5403.25);
});

test("absence, free rooms and negative balances stay distinct", () => {
  assert.equal(draftPricing([], [{ price: 42, pax: 1 }]).status, "empty");
  const free = [{ price: 0, pax: 1 }];
  assert.equal(draftPricing(free).total, 0);
  assert.equal(draftPricing(free, [], [{ price: 0.29, pax: 3 }]).total, -0.87);
});

test("invalid prices, counts and unsafe cents never yield a partial total", () => {
  for (const line of [
    ...[NaN, Infinity, -1, 1.005, Number.MAX_SAFE_INTEGER].map(price => ({ price, pax: 1 })),
    ...[NaN, 0, -1, 1.5, Infinity].map(pax => ({ price: 1, pax })),
  ]) {
    for (const result of [draftPricing([...rooms, line]), draftPricing(rooms, [line]), draftPricing(rooms, [], [line])]) {
      assert.equal(result.status, "invalid");
      assert.equal(result.total, undefined);
    }
  }
  assert.equal(draftPricing([{ price: 9e13, pax: 1 }], [{ price: 1e12, pax: 1 }]).status, "invalid");
});
