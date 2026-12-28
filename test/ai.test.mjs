import test from "node:test";
import assert from "node:assert/strict";
import { findCity } from "../src/cities.mjs";
import { checkPostcard, parseClaim, postcardFacts, writePostcard } from "../src/ai.mjs";

const day = { date: "2026-12-22", weather: "rain", highC: 13.2, rainMm: 8.4 };
const porto = findCity("Porto").city;
const facts = postcardFacts(porto, day);

test("reads claims in any period and wrapped in extra text", () => {
  const c = parseClaim('Sure!\n```json\n{"city":"Porto","country":null,"amount":12000,"currency":"EUR","period":"year","people":null}\n```');
  assert.deepEqual([c.city.name, c.monthlyAmount, c.currency], ["Porto", 1000, "EUR"]);
});

test("leaves out anything the model got wrong", () => {
  const c = parseClaim('{"city":"Atlantis","amount":"900","currency":"euros","period":"toString","people":-1}');
  assert.deepEqual([c.city, c.unknownCity, c.amount, c.currency, c.period, c.people, c.monthlyAmount],
    [null, "Atlantis", null, null, null, null, null]);
  assert.throws(() => parseClaim("no idea"));
});

test("accepts postcards that use only our facts", () => {
  checkPostcard("On 22 December it rained 8.4 mm at 13°C. A month costs $1,614 to $1,939. No one minds.", facts);
});

test("rejects postcards with invented numbers", () => {
  for (const bad of ["Coffee is $2.", "I pay $1,700.", "I bought two umbrellas.", "It costs a thousand.", "Fifty friends!"])
    assert.throws(() => checkPostcard(bad, facts), /invented/, bad);
});

test("writes a plain postcard when no model answers, and says when prices are estimates", async (t) => {
  t.mock.method(console, "error", () => {});
  const busy = async () => { throw new Error("busy"); };
  const lagos = await writePostcard(findCity("Lagos", "NG").city, day, busy);
  assert.equal(lagos.writtenBy, "template");
  assert.match(lagos.text, /only an estimate/);
  checkPostcard(lagos.text, lagos.facts);
});
