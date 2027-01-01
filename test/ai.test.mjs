import test from "node:test";
import assert from "node:assert/strict";
import { findCity } from "../src/cities.mjs";
import { checkMiddle, checkPostcard, parseClaim, postcardFacts, readClaim, writePostcard } from "../src/ai.mjs";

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

test("the AI only adds the middle of a postcard, and ordinary code states the facts", async () => {
  const card = await writePostcard(porto, day, async (_, sent, accept) => {
    assert.doesNotMatch(sent, /\$|\d/);
    return accept('"I bought an umbrella and then forgot it"');
  });
  assert.equal(card.writtenBy, "ai");
  assert.equal(card.text, "Hello from Porto! On 22 December it rained, with a high of 13°C. I bought an umbrella and then forgot it.\n\nA basic month here costs $1,614 to $1,939.\n\nThe other you");
  for (const bad of ["Dear you, it rained.", "It cost $4.", "I have two coats.", ""]) assert.throws(() => checkMiddle(bad), Error, bad);
});

test("reads a claim with ordinary code when no model answers", async (t) => {
  t.mock.method(console, "error", () => {});
  const busy = async () => { throw new Error("busy"); };
  const read = async (claim) => {
    const c = await readClaim(claim, busy);
    assert.equal(c.readBy, "code");
    return [c.city?.name ?? null, c.monthlyAmount, c.currency, c.people];
  };
  assert.deepEqual(await read("You can live well in Porto on $900 a month"), ["Porto", 900, "USD", null]);
  assert.deepEqual(await read("my cousin says lisbon is easy, live in lisbon on 700 euros a month"), ["Lisbon", 700, "EUR", null]);
  assert.deepEqual(await read("A couple can live in Kuala Lumpur for RM 6,000 monthly"), ["Kuala Lumpur", 6000, "MYR", 2]);
  assert.deepEqual(await read("It's nice! Dubai costs £24k a year"), ["Dubai", 2000, "GBP", null]);
  assert.deepEqual(await read("I read that ₦500,000 a month is enough in Lagos, Nigeria"), ["Lagos", 500000, "NGN", null]);
  assert.deepEqual(await read("Life in Atlantis is $5 a day"), [null, 152, "USD", null]);
  await assert.rejects(read("hello there"), /busy/);
});
