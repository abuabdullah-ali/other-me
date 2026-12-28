import { scene } from "/scene.js";

const $ = (id) => document.getElementById(id);
const money = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const range = ({ low, high }) => (low === high ? money(high) : `${money(low)} to ${money(high)}`);

/** Makes an element. Text always goes in as text, never as markup. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

$("picture").innerHTML = scene("clear sky", "one") + scene("rain", "two");

const CURRENCIES = ["USD", "NGN", "EUR", "GBP", "CAD", "GHS", "KES", "ZAR", "EGP", "INR", "PKR", "AED", "SAR", "THB", "MYR", "IDR", "VND", "PHP", "SGD", "JPY", "CNY", "AUD", "BRL", "MXN", "COP", "TRY", "PLN"];
for (const select of [$("currency"), $("savings-currency")]) select.append(...CURRENCIES.map((c) => new Option(c)));

function setCurrency(select, code) {
  if (![...select.options].some((o) => o.value === code)) select.append(new Option(code));
  select.value = code;
}

const cities = new Map();
fetch("/api/cities").then((r) => r.json()).then((list) => {
  for (const [name, country] of list) cities.set(`${name}, ${country}`, { name, country });
  $("cities").append(...[...cities.keys()].map((label) => new Option(label)));
}).catch(() => {}); // The form still works without suggestions.

function cityIn(input) {
  const typed = input.value.trim();
  if (cities.has(typed)) return cities.get(typed);
  const comma = typed.lastIndexOf(",");
  return comma > 0 ? { name: typed.slice(0, comma).trim(), country: typed.slice(comma + 1).trim() } : { name: typed };
}

async function post(path, body) {
  const res = await fetch(path, { method: "POST", body: JSON.stringify(body) })
    .catch(() => { throw new Error("we could not reach the agent, please try again"); });
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  throw Object.assign(new Error(error ?? "something went wrong, please try again"), { status: res.status });
}
const sentence = (s) => `${s[0].toUpperCase()}${s.slice(1)}.`;

function show(section, heading) {
  section.hidden = false;
  heading.focus({ preventScroll: true });
  section.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

$("read").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("read-button");
  button.disabled = true;
  $("read-note").textContent = "Reading the claim. This can take up to 20 seconds.";
  $("results").hidden = true;
  try {
    const c = await (await post("/api/read-claim", { text: $("claim").value })).json();
    $("city").value = c.city ? `${c.city.name}, ${c.city.country}` : "";
    $("amount").value = c.monthlyAmount ?? "";
    $("people").value = c.people ?? 1;
    if (c.currency) setCurrency($("currency"), c.currency);
    const notes = ["Correct anything that is wrong, then add your savings and a second city."];
    if (c.unknownCity) notes.unshift(`We have no prices for ${c.unknownCity}. Choose another city.`);
    if (c.otherCities.length) notes.push(`There is also ${c.otherCities.map((o) => `${o.name} in ${o.country}`).join(", ")}.`);
    $("understood").textContent = notes.join(" ");
    $("read-note").textContent = "";
  } catch (error) {
    // The visitor can still fill in the claim by hand.
    $("read-note").textContent = "";
    $("understood").textContent = `${sentence(error.message)} You can fill in the claim yourself.`;
  }
  button.disabled = false;
  show($("confirm"), $("confirm").querySelector("h2"));
});

let places = [];

function drawPlaces(names) {
  $("verdict").textContent = "Sending the other me…";
  $("reason").textContent = "The agent is making two copies of itself.";
  $("scale").hidden = true;
  $("credits").textContent = "";
  places = names.map((name) => {
    const card = el("article", "place");
    const status = el("p", "status", "On the way…");
    card.append(el("h3", "", name), status);
    return { name, card, status };
  });
  $("places").replaceChildren(...places.map((p) => p.card));
  show($("results"), $("verdict"));
}

function drawMonths({ atLeast, atMost, estimate }) {
  const count = atLeast === atMost ? `${atLeast}` : `${atLeast} to ${atMost}`;
  const text = el("p", "months", `${estimate ? "About " : ""}${count} ${count === "1" ? "month" : "months"}`);
  const note = el("p", "small", "is how long your savings would last here, with no income.");
  const pips = el("div", "pips");
  pips.setAttribute("aria-hidden", "true");
  // One box per month, up to two years.
  const boxes = atMost > 12 ? 24 : 12;
  for (let i = 0; i < boxes; i++) pips.append(el("i", i < atLeast ? "full" : i < atMost ? "maybe" : ""));
  return [text, note, pips];
}

const when = (asOf) => (/^\d{4}-\d{2}/.test(asOf)
  ? new Date(`${asOf.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
  : asOf);

function drawProof(cards) {
  const list = el("ul");
  for (const p of cards) {
    const item = el("li");
    const source = el("span", "small", `${sentence(p.scope).slice(0, -1)}, ${when(p.asOf)}. Source: `);
    const link = el("a", "", p.publisher);
    if (/^https:/.test(p.url)) link.href = p.url;
    link.title = p.source;
    source.append(link);
    item.append(el("span", "", p.label), el("b", "", money(p.usd)), source);
    list.append(item);
  }
  return list;
}

function weekText(week) {
  if (!week) return "We could not get last week's weather.";
  const highs = week.map((d) => Math.round(d.highC));
  const wet = week.filter((d) => d.rainMm >= 1).length;
  return `Last week: highs of ${Math.min(...highs)} to ${Math.max(...highs)}°C, and rain on ${wet === 1 ? "1 day" : `${wet} days`}.`;
}

function drawScale(claimUsd, { low, high }) {
  const end = Math.max(claimUsd, high) * 1.15;
  const at = (n) => `${(n / end) * 100}%`;
  const parts = [["track"], ["range"], ["mark"], ["claim", `The claim: ${money(claimUsd)}`], ["found", `We found: ${range({ low, high })}`]]
    .map(([name, text]) => el("div", name, text));
  const [, band, mark, claim, found] = parts;
  Object.assign(band.style, { left: at(low), width: at(Math.max(high - low, end * 0.01)) });
  mark.style.left = at(claimUsd);
  // Labels grow towards the middle so they never leave the screen.
  const place = (node, n, top) => Object.assign(node.style, n / end > 0.5 ? { right: `${100 - (n / end) * 100}%`, top } : { left: at(n), top });
  place(claim, claimUsd, "4px");
  place(found, n(high, low), "66px");
  $("scale").replaceChildren(...parts);
  $("scale").hidden = false;
  function n(a, b) { return b / end > 0.5 ? a : b; }
}

let claimUsd, firstCost;
const draw = {
  start(e) { claimUsd = e.claimUsd; drawPlaces(e.cities); $("credits").textContent = `Amounts are in US dollars, using exchange rates from ${e.rates.asOf.slice(5, 16)}.`; },
  arrived(e) {
    places[e.city].status.textContent = e.by === "copy" ? "A copy of the agent has arrived and is checking prices." : "Copying did not work, so the main agent is checking this city.";
  },
  city(e) {
    const { card, status } = places[e.city];
    if (e.city === 0) firstCost = e.cost;
    status.textContent = `${e.country}. ${weekText(e.weather)}`;
    card.append(...drawMonths(e.months));
    card.append(el("p", "", `A basic month for one person costs ${e.quality === "city" ? "" : "about "}${range(e.cost)}.`));
    if (e.quality !== "city") card.append(el("p", "small", "This is only an estimate, because we have no prices collected in this city."));
    card.append(drawProof(e.proof));
    places[e.city].waiting = el("p", "small", "Writing a postcard…");
    card.append(places[e.city].waiting);
  },
  verdict(e) {
    $("verdict").textContent = sentence(e.verdict).slice(0, -1);
    $("reason").textContent = `The claim is ${money(claimUsd)} a month in ${places[0].name}. ${sentence(e.reason)}`;
    drawScale(claimUsd, firstCost);
  },
  postcard(e) {
    const { card, name, waiting } = places[e.city];
    waiting?.remove();
    if (!e.postcard) return card.append(el("p", "small", "The postcard got lost on the way."));
    const { text, facts, writtenBy } = e.postcard;
    const box = el("div", "postcard");
    box.innerHTML = scene(facts.weather, name);
    box.append(el("p", "", text), el("p", "small",
      `Real weather in ${name} on ${facts.date}: ${facts.weather}, ${facts.highC}°C. ${writtenBy === "ai" ? "Written by AI from these facts." : "A ready-made card, because the AI was busy."} The picture is a drawing, not the real skyline.`));
    card.append(box);
  },
  error(e) { throw new Error(e.error); },
  end() {},
};

$("visit").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("visit-button");
  button.disabled = true;
  $("visit-note").textContent = "";
  $("saved").hidden = true;
  let last;
  try {
    const res = await post("/api/visit", {
      claim: { city: cityIn($("city")), amount: Number($("amount").value), currency: $("currency").value, people: Number($("people").value) },
      otherCity: cityIn($("other")),
      savings: { amount: Number($("savings").value), currency: $("savings-currency").value },
    });
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (text + value).split("\n");
      text = lines.pop();
      for (const line of lines) { last = JSON.parse(line); draw[last.type]?.(last); }
    }
    if (last?.type !== "end") throw new Error("the visit stopped early, please try again");
  } catch (error) {
    const note = last ? $("reason") : $("visit-note");
    if (last && $("verdict").textContent.startsWith("Sending")) $("verdict").textContent = "The visit stopped";
    note.textContent = `${sentence(error.message)}${error.status === 429 ? " You can see a saved example at the top of the page." : ""}`;
  }
  button.disabled = false;
});

$("example").addEventListener("click", async () => {
  try {
    const { savedOn, claim, savings, events } = await (await fetch("/example.json")).json();
    $("confirm").hidden = true;
    for (const event of events) draw[event.type](event);
    $("saved").textContent = `Saved example from ${savedOn}, not a live visit. The claim was "${claim}", with ${savings} in savings.`;
    $("saved").hidden = false;
  } catch {
    $("read-note").textContent = "The saved example did not load. Please try again.";
  }
});
