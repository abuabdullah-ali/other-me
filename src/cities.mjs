import { readFileSync } from "node:fs";

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), "utf8"));
const data = read("cities.json");
const local = read("local-prices.json");
export const { cities, dataset } = data;
export const sources = { ...data.sources, ...local.sources };

// Prices our team collected by hand. They are kept in their own file, because
// scripts/build-cities.mjs writes cities.json again from the outside source.
for (const [id, { perUsd, prices }] of Object.entries(local.cities)) {
  const city = cities.find((c) => c.id === id);
  if (!city) throw new Error(`data/local-prices.json: no city with the id ${id}`);
  city.local = prices.map((p) => ({ ...p, usd: Math.round((p.amount * p.perYear) / 12 / perUsd), level: "city" }));
}

/** Lower case, without accents. Names also lose anything in brackets. */
export const plain = (s, isSentence = false) => {
  const simple = s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  return isSentence ? simple : simple.replace(/\s*\(.*?\)/g, "").trim();
};

/** Finds a city by name, best match first. A country name or ISO code narrows it. */
export function findCity(name, country) {
  const want = plain(name);
  const where = country && plain(country);
  const hits = cities
    .filter((c) => plain(c.name) === want)
    .filter((c) => !where || plain(c.country) === where || c.iso2.toLowerCase() === where)
    .sort((a, b) => b.population - a.population);
  return { city: hits[0] ?? null, others: hits.slice(1) };
}
