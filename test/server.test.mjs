import test from "node:test";
import assert from "node:assert/strict";
import { createApp, runCheck } from "../src/server.mjs";

const facts = {
  getRates: async () => ({ perUsd: { USD: 1, NGN: 1400 }, asOf: "today", credit: "x" }),
  getPastWeek: async () => { throw new Error("offline"); },
};
const claim = { city: { name: "Porto", country: "PT" }, amount: 900, currency: "USD" };
const request = { claim, otherCity: { name: "Lagos", country: "NG" }, savings: { amount: 7_000_000, currency: "NGN" } };

test("checks a claim in two cities, even without weather", async () => {
  const r = await runCheck(request, facts);
  assert.equal(r.verdict, "not supported");
  assert.deepEqual(r.places.map((p) => [p.name, p.quality]), [["Porto", "city"], ["Lagos", "country"]]);
  assert.equal(r.places[1].months.atLeast, 4); // 5,000 USD at 1,050 a month
  assert.equal(r.places[0].weather, null);
});

test("does not judge a claim about several people with one-person prices", async () => {
  const r = await runCheck({ ...request, claim: { ...claim, people: 2 } }, facts);
  assert.equal(r.verdict, "not enough evidence");
});

test("web server answers good, bad and failing requests", async (t) => {
  t.mock.method(console, "error", () => {});
  let source = facts;
  const app = createApp({ getRates: () => source.getRates(), getPastWeek: facts.getPastWeek });
  await new Promise((done) => app.listen(0, "127.0.0.1", done));
  t.after(() => app.close());
  const post = (body) => fetch(`http://127.0.0.1:${app.address().port}/api/check`, { method: "POST", body });

  assert.equal((await post(JSON.stringify(request))).status, 200);
  const bad = ["{", "null", "{}", JSON.stringify({ ...request, claim: { ...claim, amount: "900" } }),
    JSON.stringify({ ...request, claim: { ...claim, currency: "???" } }),
    JSON.stringify({ ...request, otherCity: { name: "Atlantis" } }), "x".repeat(20_000)];
  for (const body of bad) assert.equal((await post(body)).status, 400, body.slice(0, 80));

  source = { getRates: async () => { throw new Error("down"); } };
  assert.equal((await post(JSON.stringify(request))).status, 502);
});
