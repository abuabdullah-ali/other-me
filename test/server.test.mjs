import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.mjs";
import { copiesIn } from "../src/copies.mjs";
import { inspectCity, sendPostcard } from "../src/visit.mjs";

const day = { date: "2026-12-22", weather: "rain", highC: 13, rainMm: 8 };
const claim = { city: { name: "Porto", country: "PT" }, amount: 900, currency: "USD" };
const request = { claim, otherCity: { name: "Lagos", country: "NG" }, savings: { amount: 7_000_000, currency: "NGN" } };

function fakes(changes = {}) {
  const sent = [];
  const deps = {
    getRates: async () => ({ perUsd: { USD: 1, NGN: 1400 }, asOf: "today", credit: "x" }),
    getPastWeek: async () => [day],
    getPastYear: async () => ({ from: "2025-12-28", days: Array.from({ length: 365 }, (_, i) => [i % 4, 10, 0]) }),
    writePostcard: async (city) => ({ text: `Hello from ${city.name}` }),
    withCopies: (count, job) => Promise.all(Array.from({ length: count }, (_, i) => job(async (path, body) => {
      sent.push(body);
      return { "/api/city": inspectCity, "/api/postcard": sendPostcard }[path](body, deps);
    }, i))),
    ...changes,
  };
  return { deps, sent };
}

async function start(t, deps) {
  t.mock.method(console, "error", () => {});
  const app = createApp(deps);
  await new Promise((done) => app.listen(0, "127.0.0.1", done));
  t.after(() => app.close());
  return (path, body) => fetch(`http://127.0.0.1:${app.address().port}${path}`, {
    method: "POST", body: typeof body === "string" ? body : JSON.stringify(body),
  });
}
const events = async (res) => (await res.text()).trim().split("\n").map((line) => JSON.parse(line));

test("a visit reports both cities, a verdict and two postcards", async (t) => {
  const { deps, sent } = fakes();
  const all = await events(await (await start(t, deps))("/api/visit", request));
  const of = (type) => all.filter((e) => e.type === type);
  assert.equal(of("verdict")[0].verdict, "not supported");
  assert.equal(of("city").find((e) => e.city === 1).months.atLeast, 4); // 5,000 USD at 1,050 a month
  const [stay] = of("stay");
  assert.equal(stay.days, 145); // 5,000 USD in Lagos at 1,050 a month, the longer of the two
  assert.equal(stay.from, "2026-08-05");
  assert.equal(stay.places[0].weather.length, 145);
  assert.equal(Math.floor(stay.places[0].claimDays), 16); // 900 USD in Porto at 1,614 a month
  assert.equal(of("city")[0].year, undefined, "the full year stays on the server");
  assert.deepEqual(of("arrived").map((e) => e.by), ["copy", "copy"]);
  assert.equal(of("postcard").length, 2);
  assert.equal(all.at(-1).type, "end");
  assert.doesNotMatch(JSON.stringify(sent), /savings|7000000|5000/, "copies must not see the savings");
});

test("the main Sprite finishes the visit when copying fails", async (t) => {
  const { deps } = fakes({ withCopies: async () => { throw new Error("no copies"); } });
  const all = await events(await (await start(t, deps))("/api/visit", request));
  assert.deepEqual(all.filter((e) => e.type === "arrived").map((e) => e.by), ["main", "main"]);
  assert.equal(all.filter((e) => e.type === "verdict").length, 1);
  assert.equal(all.at(-1).type, "end");
});

test("does not judge a claim about several people with one-person prices", async (t) => {
  const { deps } = fakes();
  const all = await events(await (await start(t, deps))("/api/visit", { ...request, claim: { ...claim, people: 2 } }));
  assert.equal(all.find((e) => e.type === "verdict").verdict, "not enough evidence");
});

test("refuses bad requests without using up a visit", async (t) => {
  const { deps } = fakes();
  const post = await start(t, deps);
  const bad = ["{", "null", {}, { ...request, claim: { ...claim, amount: "900" } }, { ...request, otherCity: claim.city },
    { ...request, claim: { ...claim, currency: "???" } }, { ...request, otherCity: { name: "Atlantis" } }, "x".repeat(20_000)];
  for (let i = 0; i < 2; i++)
    for (const body of bad) assert.equal((await post("/api/visit", body)).status, 400);
  assert.equal((await post("/api/visit", request)).status, 200);
});

test("allows one visit at a time and ten a day", async (t) => {
  let finish;
  const { deps } = fakes();
  const quick = deps.withCopies;
  deps.withCopies = async (...args) => { await new Promise((done) => (finish = done)); return quick(...args); };
  const post = await start(t, deps);
  const first = await post("/api/visit", request);
  assert.equal((await post("/api/visit", request)).status, 429);
  finish();
  await first.text();
  deps.withCopies = quick;
  for (let i = 2; i <= 10; i++) await (await post("/api/visit", request)).text();
  assert.equal((await post("/api/visit", request)).status, 429);
});

test("serves city photos, and nothing else from that folder", async (t) => {
  const server = createApp(fakes().deps).listen(0);
  t.after(() => server.close());
  const base = `http://localhost:${server.address().port}`;
  const photo = await fetch(`${base}/photos/porto.jpg`);
  assert.equal(photo.headers.get("content-type"), "image/jpeg");
  assert.ok((await photo.arrayBuffer()).byteLength > 10_000);
  assert.equal((await fetch(`${base}/scenes/porto.jpg`)).headers.get("content-type"), "image/jpeg");
  assert.equal((await fetch(`${base}/photos/nowhere.jpg`)).status, 404);
  assert.equal((await fetch(`${base}/scenes/nowhere.jpg`)).status, 404);
  const porto = (await (await fetch(`${base}/api/cities`)).json()).find(([name]) => name === "Porto");
  assert.equal(porto[2], "porto");
  assert.match(porto[3].license, /^CC BY/);
});

test("limits postcards asked for outside a visit", async (t) => {
  const post = await start(t, fakes().deps);
  const statuses = [];
  for (let i = 0; i < 4; i++) statuses.push((await post("/api/postcard", { city: claim.city })).status);
  assert.deepEqual(statuses, [200, 200, 200, 429]);
});

test("says when a price source fails", async (t) => {
  const { deps } = fakes({ getRates: async () => { throw new Error("down"); } });
  assert.equal((await (await start(t, deps))("/api/visit", request)).status, 502);
});

test("serves the page and the list of cities", async (t) => {
  t.mock.method(console, "error", () => {});
  const app = createApp(fakes().deps);
  await new Promise((done) => app.listen(0, "127.0.0.1", done));
  t.after(() => app.close());
  const get = (path) => fetch(`http://127.0.0.1:${app.address().port}${path}`);
  for (const path of ["/", "/?ref=x", "/style.css", "/app.js", "/scene.js", "/home.js", "/room.js", "/month.js", "/living.js", "/room/0-sky.webp", "/example.json"]) assert.equal((await get(path)).status, 200, path);
  assert.ok((await (await get("/api/cities")).json()).some(([name]) => name === "Porto"));
  assert.equal((await get("/../package.json")).status, 404);
  assert.equal((await get("/room/..%2fapp.js")).status, 404);
});

test("only ever deletes visit copies", () => {
  const destinations = ["other-me-main", "other-me-visit-abc-1"].map((name) => ({ name }));
  assert.deepEqual(copiesIn({ service_grants: [{ service_name: "sprite.destroy", destinations }] }), ["other-me-visit-abc-1"]);
  assert.deepEqual(copiesIn({ service_grants: [] }), []);
});

test("answers the copy of the page on GitHub, and no other site", async (t) => {
  const server = createApp(fakes().deps).listen(0);
  t.after(() => server.close());
  await new Promise((done) => server.once("listening", done));
  const allowed = async (origin) => (await fetch(`http://localhost:${server.address().port}/health`, { headers: { origin } })).headers.get("access-control-allow-origin");
  assert.equal(await allowed("https://abuabdullah-ali.github.io"), "https://abuabdullah-ali.github.io");
  assert.equal(await allowed("https://example.com"), null);
});
