import { readFileSync } from "node:fs";
import { findCity } from "../src/cities.mjs";
import { checkClaim } from "../src/verdict.mjs";
import { getRates, toUsd } from "../src/live.mjs";

const claims = JSON.parse(readFileSync(new URL("../data/claims.json", import.meta.url), "utf8"));
const rates = await getRates();
for (const c of claims) {
  const { city } = findCity(c.city, c.iso2);
  if (!city) { console.log(`${c.city}: city not found`); continue; }
  const r = checkClaim(city, toUsd(c.amount, c.currency, rates));
  console.log([c.city, `${c.amount} ${c.currency}`, `$${r.cost.low}-${r.cost.high}`, r.quality, r.verdict].join(" | "));
}
