import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { findCity } from "./cities.mjs";
import { checkClaim, grade, monthlyCost, proofCards, savingsMonths } from "./verdict.mjs";
import * as live from "./live.mjs";
import * as ai from "./ai.mjs";

class InputError extends Error {}

function cityFrom(input, field) {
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

/** Runs one check. Savings stay in this process and are never sent to another service. */
export async function runCheck(body, { getRates, getPastWeek } = live) {
  const claimCity = cityFrom(body?.claim?.city, "claim city");
  const otherCity = cityFrom(body?.otherCity, "second city");
  const amount = amountFrom(body.claim.amount, "claimed amount");
  const savings = amountFrom(body.savings?.amount, "savings", { allowZero: true });

  const rates = await getRates();
  const usd = (value, currency) => {
    try {
      return live.toUsd(value, currency ?? "USD", rates);
    } catch {
      throw new InputError(`we cannot convert ${currency}`);
    }
  };
  const claimUsd = usd(amount, body.claim.currency);
  const savingsUsd = usd(savings, body.savings.currency);

  const describe = async (city) => ({
    name: city.name, country: city.country, quality: grade(city), cost: monthlyCost(city),
    months: savingsMonths(city, savingsUsd), proof: proofCards(city),
    // A missing forecast should not stop the price check.
    weather: await getPastWeek(city).catch(() => null),
  });
  const { verdict, reason } = body.claim.people > 1
    ? { verdict: "not enough evidence", reason: "our prices are for one person, and this claim is about more" }
    : checkClaim(claimCity, claimUsd);
  const places = await Promise.all([claimCity, otherCity].map(describe));
  return { verdict, reason, claimUsd, places, rates: { asOf: rates.asOf, credit: rates.credit } };
}

async function readClaim(body, { readClaim }) {
  if (typeof body?.text !== "string" || !body.text.trim()) throw new InputError("paste a claim first");
  if (body.text.length > 500) throw new InputError("keep the claim under 500 characters");
  return readClaim(body.text);
}

async function writePostcard(body, { getPastWeek, writePostcard }) {
  const city = cityFrom(body?.city, "city");
  const week = await getPastWeek(city);
  return writePostcard(city, week[Math.floor(Math.random() * week.length)]);
}

const ROUTES = { "/api/read-claim": readClaim, "/api/check": runCheck, "/api/postcard": writePostcard };

async function readJson(req) {
  let text = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 10_000) throw new InputError("the request is too large");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new InputError("the request is not valid JSON");
  }
}

export function createApp(services = { ...live, ...ai }) {
  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method === "GET" && req.url === "/health") return send(200, { ok: true });
      if (req.method === "POST" && Object.hasOwn(ROUTES, req.url))
        return send(200, await ROUTES[req.url](await readJson(req), services));
      send(404, { error: "not found" });
    } catch (error) {
      if (error instanceof InputError) return send(400, { error: error.message });
      console.error(error);
      send(502, { error: "one of our sources did not answer, please try again" });
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  createApp().listen(process.env.PORT ?? 8080, () => console.log("Other Me is running"));
