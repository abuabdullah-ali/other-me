// Reads a claim without AI, for when no free model answers. It looks for one city, one
// amount and one period, and leaves out what it cannot find. The visitor checks the result.
import { cities, plain } from "./cities.mjs";

const MONEY = [
  ["USD", "us\\$|usd|\\$|dollars?|bucks"], ["EUR", "€|eur|euros?"], ["GBP", "£|gbp|pounds?|quid"],
  ["NGN", "₦|ngn|naira"], ["INR", "₹|inr|rs\\.?|rupees?"], ["THB", "฿|thb|baht"], ["PHP", "₱|php"],
  ["JPY", "¥|jpy|yen"], ["KRW", "₩|krw|won"], ["VND", "₫|vnd|dong"], ["AED", "aed|dirhams?"],
  ["CAD", "c\\$|cad"], ["AUD", "a\\$|aud"], ["MYR", "myr|rm|ringgit"], ["BRL", "r\\$|brl|reais"],
  ["ZAR", "zar|rand"], ["KES", "kes|ksh"], ["GHS", "ghs|cedis?"], ["CHF", "chf|francs?"], ["MXN", "mxn"],
].flatMap(([code, words]) => words.split("|").map((word) => [code, word])).sort((a, b) => b[1].length - a[1].length);
const NUMBER = "(\\d+(?:[.,]\\d{3})+|\\d+(?:\\.\\d+)?)\\s?(k|thousand|million|m)?";
const SIZE = { k: 1e3, thousand: 1e3, million: 1e6, m: 1e6 };
const PERIODS = { month: /\b(month|monthly|mo)\b/, year: /\b(year|yearly|annually|annual)\b/, week: /\b(week|weekly)\b/, day: /\b(day|daily)\b/ };
// City names that are also ordinary words, so a capital at the start of a sentence proves nothing.
const WORDS = new Set(["nice", "reading", "bath", "split", "cork", "bend", "tours", "perm", "oral", "hue", "hail", "derby", "male", "ella", "nancy", "tyler"]);
const letter = /[\p{L}\p{N}]/u;

function findMoney(text) {
  let first = null;
  for (const [code, word] of MONEY) {
    for (const pattern of [`(?<![\\p{L}\\p{N}$])${word}\\s?${NUMBER}(?![\\p{L}\\p{N}])`, `(?<![\\p{L}\\p{N}.,])${NUMBER}\\s?${word}(?![\\p{L}\\p{N}])`]) {
      const hit = text.match(new RegExp(pattern, "u"));
      if (hit && (!first || hit.index < first.at)) {
        const number = /^\d+([.,]\d{3})+$/.test(hit[1]) ? hit[1].replace(/[.,]/g, "") : hit[1];
        first = { at: hit.index, currency: code, amount: Number(number) * (SIZE[hit[2]] ?? 1) };
      }
    }
  }
  return first;
}

/** The place the claim is about. Names such as Nice and Reading only count when written like names. */
function findPlace(original) {
  const text = plain(original, true), hits = [];
  // Removing accents can change the length, so capitals can only be trusted when it did not.
  const capital = (at) => text.length !== original.length || original[at] !== original[at].toLowerCase();
  for (const city of cities) {
    const name = plain(city.name);
    for (let at = text.indexOf(name); at >= 0 && name.length > 2; at = text.indexOf(name, at + 1)) {
      if (letter.test(text[at - 1] ?? " ") || letter.test(text[at + name.length] ?? " ")) continue;
      const led = /\b(in|to|at|near)\s$/.test(text.slice(0, at));
      if (!led && (!capital(at) || (at === 0 && WORDS.has(name)))) continue;
      const inCountry = text.includes(plain(city.country)) && plain(city.country) !== name;
      hits.push({ city, score: [led ? 1 : 0, name.length, inCountry ? 1 : 0, city.population] });
    }
  }
  const better = (a, b) => b.score.reduce((d, v, i) => d || v - a.score[i], 0);
  return hits.sort(better)[0]?.city ?? null;
}

/** The same fields the AI is asked for, so both go through the same checks. */
export function readPlainly(claim) {
  const text = claim.toLowerCase(), money = findMoney(text), city = findPlace(claim);
  if (!city && !money) return null;
  const people = text.match(/\b(?:family of|for) (\d{1,2})\b(?! (?:days|weeks|months|years))|\b(\d{1,2}) (?:people|persons|adults)\b/);
  return {
    city: city?.name ?? null, country: city?.country ?? null,
    amount: money?.amount ?? null, currency: money?.currency ?? null,
    period: Object.keys(PERIODS).find((p) => PERIODS[p].test(text)) ?? null,
    people: people ? Number(people[1] ?? people[2]) : /\bcouple\b/.test(text) ? 2 : null,
  };
}
