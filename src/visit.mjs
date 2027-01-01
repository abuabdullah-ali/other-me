// One visit, from a confirmed claim to a verdict and two postcards.
import { findCity } from "./cities.mjs";
import { checkClaim, grade, monthlyCost, planStay, proofCards, savingsMonths } from "./verdict.mjs";
import { toUsd } from "./live.mjs";
import * as live from "./live.mjs";
import * as ai from "./ai.mjs";
import * as copies from "./copies.mjs";

const DAY = 86_400_000;

export class InputError extends Error {}
export const services = { ...live, ...ai, ...copies };

export function cityFrom(input, field) {
  if (typeof input?.name !== "string" || !input.name.trim()) throw new InputError(`${field}: enter a city`);
  if (input.country != null && typeof input.country !== "string") throw new InputError(`${field}: country must be text`);
  const { city } = findCity(input.name, input.country);
  if (!city) throw new InputError(`${field}: we have no prices for ${input.name}`);
  return city;
}

function amountFrom(value, field, { allowZero = false } = {}) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || (value === 0 && !allowZero))
    throw new InputError(`${field}: enter an amount`);
  return value;
}

/** Checks what the visitor sent and changes every amount to US dollars. */
export async function readRequest(body, { getRates }) {
  const cities = [cityFrom(body?.claim?.city, "claim city"), cityFrom(body?.otherCity, "second city")];
  if (cities[0] === cities[1]) throw new InputError("choose two different cities");
  const amount = amountFrom(body.claim.amount, "claimed amount");
  const savings = amountFrom(body.savings?.amount, "savings", { allowZero: true });
  const rates = await getRates();
  const usd = (value, currency) => {
    try {
      return toUsd(value, currency ?? "USD", rates);
    } catch {
      throw new InputError(`we cannot convert ${currency}`);
    }
  };
  return {
    cities, people: body.claim.people, rates: { asOf: rates.asOf, credit: rates.credit },
    claim: { amount, currency: (body.claim.currency ?? "USD").toUpperCase() }, show: { code: (body.savings.currency ?? "USD").toUpperCase(), perUsd: 1 / usd(1, body.savings.currency) },
    claimUsd: usd(amount, body.claim.currency), savingsUsd: usd(savings, body.savings.currency),
  };
}

/** The part done by a copy: the prices and past week of one city. */
export async function inspectCity(body, { getPastWeek, getPastYear }) {
  const city = cityFrom(body?.city, "city");
  // Missing weather should not stop the price check.
  const [weather, year] = await Promise.all([getPastWeek(city).catch(() => null), getPastYear(city).catch(() => null)]);
  return { name: city.name, country: city.country, quality: grade(city), cost: monthlyCost(city), proof: proofCards(city), weather, year };
}

/** The other part done by a copy: a postcard about the latest day on record, so both cities share it. */
export async function sendPostcard(body, { getPastWeek, writePostcard }) {
  const city = cityFrom(body?.city, "city");
  const week = await getPastWeek(city);
  return writePostcard(city, week.at(-1));
}

/** The stay to replay: how long the money lasts, and the weather recorded on those days. */
function stay(cities, years, savingsUsd, claimUsd) {
  const plan = planStay(cities.map((city) => ({ cost: monthlyCost(city), savingsUsd })), claimUsd);
  // Both of you start on the same date. The last day is the last one both cities have.
  const known = years.filter(Boolean);
  const end = Math.min(...known.map((y) => Date.parse(y.from) + (y.days.length - 1) * DAY));
  const last = known.length ? end : Date.now() - DAY;
  const start = last - (plan.days - 1) * DAY;
  return {
    from: new Date(start).toISOString().slice(0, 10), days: plan.days, savingsUsd,
    places: plan.places.map((place, i) => {
      const skip = years[i] && Math.round((start - Date.parse(years[i].from)) / DAY);
      const weather = years[i] && Array.from({ length: plan.days }, (_, day) => years[i].days[day + skip] ?? null);
      return { ...place, lat: cities[i].lat, lng: cities[i].lng, population: cities[i].population, weather };
    }),
  };
}

/**
 * Runs a visit and calls `report` as each part arrives. Savings stay in the main
 * Sprite: copies are only told which city to check.
 */
export async function runVisit({ cities, people, claim, show, claimUsd, savingsUsd, rates }, report, deps) {
  report({ type: "start", cities: cities.map((c) => c.name), claim, show, claimUsd, rates });
  const { verdict, reason } = people > 1
    ? { verdict: "not enough evidence", reason: "our prices are for one person, and this claim is about more" }
    : checkClaim(cities[0], claimUsd);

  const years = [];
  let arrived = 0;
  const visited = new Set();
  const visitCity = async (send, index, by) => {
    const target = { city: { name: cities[index].name, country: cities[index].country } };
    if (!visited.has(index)) {
      report({ type: "arrived", city: index, by });
      const { year, ...place } = await send("/api/city", target);
      years[index] = year;
      report({ type: "city", city: index, ...place, months: savingsMonths(cities[index], savingsUsd) });
      visited.add(index);
      // The verdict waits for both cities, but not for the postcards.
      if (++arrived === cities.length) {
        report({ type: "stay", ...stay(cities, years, savingsUsd, people > 1 ? null : claimUsd) });
        report({ type: "verdict", verdict, reason });
      }
    }
    const postcard = await send("/api/postcard", target).catch(() => null);
    report({ type: "postcard", city: index, postcard });
    return true;
  };

  const done = new Set();
  try {
    await deps.withCopies(cities.length, async (send, index) => {
      await visitCity(send, index, "copy");
      done.add(index);
    });
  } catch (error) {
    // If copying fails, the main Sprite does the remaining work and says so.
    console.error(error.message);
    const own = { "/api/city": inspectCity, "/api/postcard": sendPostcard };
    const remaining = cities.map((_, i) => i).filter((i) => !done.has(i));
    await Promise.all(remaining.map((i) => visitCity((path, body) => own[path](body, deps), i, "main")));
  }
  report({ type: "end" });
}
