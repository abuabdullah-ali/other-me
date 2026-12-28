// Cuts the 21 MB Nostos file down to the cost fields Other Me uses.
// Usage: node scripts/build-cities.mjs path/to/nomad-cities-2026.json
import { readFileSync, writeFileSync } from "node:fs";

const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
const sources = {};
const known = Array.isArray(raw.sources)
  ? Object.fromEntries(raw.sources.map((s) => [s.id, s]))
  : raw.sources;

const fact = (f) => {
  if (!f || f.value == null) return null;
  const s = known[f.sourceId];
  if (!s) throw new Error(`unknown source ${f.sourceId}`);
  sources[f.sourceId] = {
    name: s.name, publisher: s.publisher, url: s.url,
    licence: s.license?.name, notes: s.notes,
  };
  return { usd: f.value, sourceId: f.sourceId, asOf: f.asOf, level: f.level };
};

const cities = raw.cities
  .map((c) => {
    const k = c.metrics.cost;
    return {
      id: c.slug, name: c.name, country: c.country.name, iso2: c.country.iso2,
      lat: c.lat, lng: c.lng, timezone: c.timezone, currency: c.currency,
      population: c.population?.value ?? c.population ?? 0,
      total: fact(k.monthlyTotalUsd),
      rentCentre: fact(k.rent1brUsd),
      rentOutside: fact(k.rentOutskirts1brUsd),
      rentOfficial: fact(k.rentTypical1brUsd),
    };
  })
  .filter((c) => c.total);

const out = {
  dataset: { name: raw.name, version: raw.version, url: raw.url, citation: raw.citation, licence: "CC BY 4.0" },
  sources, cities,
};
writeFileSync(new URL("../data/cities.json", import.meta.url), JSON.stringify(out));
console.log(`${cities.length} cities, ${Object.keys(sources).length} sources`);
