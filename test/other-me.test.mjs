import test from "node:test";
import assert from "node:assert/strict";
import { cities, findCity } from "../src/cities.mjs";
import { checkClaim, grade, monthlyCost, proofCards, savingsMonths } from "../src/verdict.mjs";
import { describeWeather, toUsd } from "../src/live.mjs";

const fact = (usd, level = "city") => ({ usd, sourceId: "wheretoemigrate-col-2026", asOf: "2026-07", level });
const priced = { total: fact(1200), rentCentre: fact(600), rentOutside: fact(400), rentOfficial: null };
const estimated = { total: fact(1000), rentCentre: null, rentOutside: null, rentOfficial: null };
const national = { ...estimated, total: fact(1000, "country") };

test("finds cities with accents, brackets and shared names", () => {
  assert.equal(findCity("medellin").city.name, "Medellín");
  assert.equal(findCity("Penang").city.iso2, "MY");
  assert.equal(findCity("Lagos").city.iso2, "NG");
  assert.equal(findCity("Lagos", "Portugal").city.iso2, "PT");
  assert.equal(findCity("London").others.some((c) => c.iso2 === "CA"), true);
  assert.equal(findCity("Atlantis").city, null);
});

test("grades prices by how local they are", () => {
  assert.deepEqual([priced, estimated, national].map(grade), ["city", "estimate", "country"]);
});

test("cost range allows for cheaper rent outside the centre", () => {
  assert.deepEqual(monthlyCost(priced), { low: 1000, high: 1200 });
  assert.deepEqual(monthlyCost(estimated), { low: 1000, high: 1000 });
});

test("verdicts change exactly at their limits", () => {
  const v = (c, usd) => checkClaim(c, usd).verdict;
  assert.equal(v(priced, 899), "not supported");
  assert.equal(v(priced, 900), "not enough evidence");
  assert.equal(v(priced, 1199), "not enough evidence");
  assert.equal(v(priced, 1200), "supported");
  assert.equal(v(estimated, 10), "not enough evidence");
  assert.equal(v(estimated, 99999), "not enough evidence");
  assert.equal(v(national, 10), "not enough evidence");
  assert.equal(v(national, 99999), "not enough evidence");
  assert.throws(() => checkClaim(priced, 0), RangeError);
  assert.throws(() => checkClaim(priced, NaN), RangeError);
});

test("savings months round down and handle income", () => {
  assert.deepEqual(savingsMonths(priced, 6000), { atLeast: 5, atMost: 6, estimate: false });
  assert.deepEqual(savingsMonths(priced, 6000, 1100), { atLeast: 60, atMost: null, estimate: false });
  assert.deepEqual(savingsMonths(estimated, 0), { atLeast: 0, atMost: 0, estimate: true });
  assert.throws(() => savingsMonths(priced, -1), RangeError);
});

test("every city gives complete proof cards", () => {
  for (const c of cities) {
    const cards = proofCards(c);
    assert.ok(cards.length > 0, c.id);
    for (const p of cards) assert.ok(p.usd > 0 && p.source && p.url && p.asOf && p.scope, `${c.id}: ${p.label}`);
  }
});

test("Lagos shows the prices we collected, without a verdict on part of a month", () => {
  const { city } = findCity("Lagos", "NG");
  const cards = proofCards(city).slice(1);
  assert.deepEqual(cards.map((c) => c.usd), [507, 149, 42, 55]);
  assert.ok(cards.every((c) => c.scope === "city figure"));
  assert.match(cards[1].url, /surulere/);
  assert.deepEqual(monthlyCost(city), { low: 1050, high: 1050 });
  assert.equal(checkClaim(city, 100).verdict, "not enough evidence");
});

test("converts money and names weather", () => {
  const rates = { perUsd: { USD: 1, NGN: 1400 } };
  assert.equal(toUsd(700000, "ngn", rates), 500);
  assert.throws(() => toUsd(1, "XXX", rates), RangeError);
  assert.equal(describeWeather(95), "thunderstorms");
  assert.equal(describeWeather(0), "clear sky");
});
