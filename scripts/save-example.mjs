// Saves the example visit for the page, using today's records and postcards that
// were written on a real visit. Run: node scripts/save-example.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { readRequest, runVisit, inspectCity, services } from "../src/visit.mjs";

const file = new URL("../public/example.json", import.meta.url);
const { events } = JSON.parse(readFileSync(file, "utf8"));
const cards = Object.fromEntries(events.filter((e) => e.type === "postcard").map((e) => [e.postcard.facts.city, e.postcard]));
const deps = {
  ...services,
  withCopies: (count, job) => Promise.all(Array.from({ length: count }, (_, i) => job((path, body) =>
    path === "/api/city" ? inspectCity(body, services) : Promise.resolve(cards[body.city.name]), i))),
};
const saved = [];
const claim = { city: { name: "Porto" }, amount: 900, currency: "USD", people: 1 };
const request = await readRequest({ claim, otherCity: { name: "Toronto", country: "Canada" }, savings: { amount: 4500, currency: "USD" } }, deps);
await runVisit(request, (event) => saved.push(event), deps);
const savedOn = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
writeFileSync(file, JSON.stringify({ savedOn, claim: "You can live well in Porto on $900 a month", savings: "$4,500", events: saved }));
