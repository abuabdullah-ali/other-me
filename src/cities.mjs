import { readFileSync } from "node:fs";

const data = JSON.parse(readFileSync(new URL("../data/cities.json", import.meta.url), "utf8"));
export const { cities, sources, dataset } = data;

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
