import { sources } from "./cities.mjs";

/**
 * How good a city's price is:
 *   city     - a price collected for that city, with its own rents
 *   estimate - a national or regional figure adjusted to that city
 *   country  - only a national figure
 * Only "city" prices are good enough for a verdict. Checked on 2026-12-28 against
 * a 2025 Numbeo list, they were within 8%, but estimates were up to 52% out.
 */
export function grade(city) {
  if (city.total.level !== "city") return "country";
  return city.rentCentre && city.rentOutside ? "city" : "estimate";
}

// How far below our price range a claim must be before we say it is not supported.
const MARGIN = 0.1;

/**
 * A basic month for one person, as a range in USD.
 * The source does not make clear whether its total uses rent in the centre or
 * outside it, so the low end assumes it can be cut by moving further out.
 */
export function monthlyCost(city) {
  const high = city.total.usd;
  if (grade(city) !== "city") return { low: high, high };
  const saving = Math.max(0, city.rentCentre.usd - city.rentOutside.usd);
  return { low: high - saving, high };
}

export function checkClaim(city, claimUsd) {
  if (!(claimUsd > 0)) throw new RangeError("the claimed amount must be above zero");
  const quality = grade(city);
  const cost = monthlyCost(city);
  const base = { quality, cost, claimUsd, proof: proofCards(city) };
  if (quality !== "city")
    return { ...base, verdict: "not enough evidence", reason: "only an estimated price is available for this city" };

  if (claimUsd < cost.low * (1 - MARGIN))
    return { ...base, verdict: "not supported", reason: "the claimed amount is well below our price range" };
  if (claimUsd >= cost.high)
    return { ...base, verdict: "supported", reason: "the claimed amount covers our price range" };
  return { ...base, verdict: "not enough evidence", reason: "the claimed amount is too close to our price range to call" };
}

/** Whole months the savings cover, as a range. null means income covers the cost. */
export function savingsMonths(city, savingsUsd, incomeUsd = 0) {
  if (!(savingsUsd >= 0) || !(incomeUsd >= 0)) throw new RangeError("savings and income cannot be negative");
  const { low, high } = monthlyCost(city);
  const months = (cost) => (cost <= incomeUsd ? null : Math.floor(savingsUsd / (cost - incomeUsd)));
  return { atLeast: months(high), atMost: months(low), estimate: grade(city) !== "city" };
}

const DAYS_A_YEAR = 365;

/**
 * How a stay plays out, day by day, if you had moved just long enough ago for the
 * money to run out by now. Uses the low end of our price range, so every length
 * here is the longest the money could last. A stay is at least a month, for the
 * claim, and at most a year.
 */
export function planStay(stays, claimUsd) {
  const places = stays.map(({ cost, savingsUsd }) => {
    const perDay = (cost.low * 12) / DAYS_A_YEAR;
    return { perDay, savingsDays: savingsUsd / perDay, claimDays: claimUsd == null ? null : claimUsd / perDay };
  });
  const longest = Math.ceil(Math.max(31, ...places.map((p) => p.savingsDays)));
  return { days: Math.min(DAYS_A_YEAR, longest), places };
}

export function proofCards(city) {
  return [
    ["Monthly cost for one person", city.total],
    ["One-bedroom rent, centre", city.rentCentre],
    ["One-bedroom rent, outside the centre", city.rentOutside],
    ["Typical one-bedroom rent, official statistics", city.rentOfficial],
    ...(city.local ?? []).map((f) => [f.label, f]),
  ]
    .filter(([, f]) => f)
    .map(([label, f]) => {
      const s = sources[f.sourceId];
      const adjusted = label.startsWith("Monthly") && grade(city) === "estimate";
      return {
        label, usd: f.usd, asOf: f.asOf,
        scope: f.level === "country" ? "national figure" : adjusted ? "estimate adjusted to this city" : "city figure",
        source: s.name, publisher: s.publisher, url: f.url ?? s.url, licence: s.licence,
      };
    });
}
