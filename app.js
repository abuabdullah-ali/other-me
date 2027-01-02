import { createHome } from "./home.js";
import { amountIn, currencyShown, money, showIn } from "./money.js";
import { createMonth } from "./month.js";
import { scene } from "./scene.js";
import { weatherOn } from "./weather.js";

const $ = (id) => document.getElementById(id);
const range = ({ low, high }) => (low === high ? money(high) : `${money(low)} to ${money(high)}`);

/** Makes an element. Text always goes in as text, never as markup. */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const cities = new Map();
let month = null, trip = null;
const still = matchMedia("(prefers-reduced-motion: reduce)");
// Where the agent answers. The copy of this page on GitHub names the Sprite here.
const AGENT = "https://other-me-main-cai42.sprites.app";
const photo = (id) => `photos/${id}.jpg`;

/** Fills an element with a city's photo. */
function setPhoto(node, id) {
  node.style.backgroundImage = `url("${photo(id)}")`;
}

// The opening screen: one room, whose window looks out on another city in turn.
const VIEWS = [["toronto", "Toronto"], ["bangkok", "Bangkok"], ["istanbul", "Istanbul"], ["porto", "Porto"], ["tokyo", "Tokyo"]];
let home = null;

function openRoom() {
  // "?room=simple" shows the version for phones that cannot draw the full room.
  let turn = 0, tries = 0, simple = new URLSearchParams(location.search).get("room") === "simple";
  const show = ([, name]) => home?.show(cityNamed(name)).catch(() => {});
  function start() {
    const gentle = home ? home.gentle : still.matches, playing = home?.playing ?? !gentle;
    home = createHome($("stage"), { gentle, simple });
    home.playing = playing;
    // Phones sometimes take the drawing away from a page in the background.
    home.lost = (wrong) => {
      if (wrong && simple) return;
      simple ||= wrong || ++tries > 3;
      start();
    };
    $("pause").textContent = playing ? "Pause" : "Play";
    show(VIEWS[turn % VIEWS.length]);
  }
  start();
  $("pause").addEventListener("click", () => {
    if (!home) return;
    home.playing = !home.playing;
    // Someone who asked for less motion gets all of it only after pressing Play.
    if (still.matches) home.gentle = !home.playing;
    $("pause").textContent = home.playing ? "Pause" : "Play";
  });
  setInterval(() => {
    if (home && !month && home.playing && !document.hidden && scrollY < innerHeight / 2) show(VIEWS[++turn % VIEWS.length]);
  }, 8000);
}

for (const [label, claim] of [["Bangkok on $800", "You can live well in Bangkok on $800 a month"], ["Dubai on $2,000", "$2,000 a month is enough in Dubai"], ["Lisbon on €700", "You only need 700 euros a month in Lisbon"]]) {
  const chip = el("button", "", label);
  chip.type = "button";
  chip.addEventListener("click", () => { $("claim").value = claim; $("claim").focus(); });
  $("chips").append(chip);
}

const CURRENCIES = ["USD", "NGN", "EUR", "GBP", "CAD", "GHS", "KES", "ZAR", "EGP", "INR", "PKR", "AED", "SAR", "THB", "MYR", "IDR", "VND", "PHP", "SGD", "JPY", "CNY", "AUD", "BRL", "MXN", "COP", "TRY", "PLN"];
for (const select of [$("currency"), $("savings-currency")]) select.append(...CURRENCIES.map((c) => new Option(c)));

function setCurrency(select, code) {
  if (![...select.options].some((o) => o.value === code)) select.append(new Option(code));
  select.value = code;
}

const citiesReady = fetch("cities.json").then((r) => r.json()).then((list) => {
  for (const [name, country, id, credit, full] of list) cities.set(`${name}, ${country}`, { name, country, id, credit, full });
  $("cities").append(...[...cities.keys()].map((label) => new Option(label)));
  $("hero-credit").append("Opening photos, cropped: ", ...VIEWS.flatMap(([, name]) => [creditFor(cityNamed(name)), ", "]).slice(0, -1), ".");
}).catch(() => {}); // The form still works without suggestions.
citiesReady.then(openRoom);

// Names people use for countries that our list writes in another way.
const ALSO = { usa: "United States", us: "United States", america: "United States", uk: "United Kingdom", england: "United Kingdom", britain: "United Kingdom", uae: "United Arab Emirates", emirates: "United Arab Emirates" };

/** A country named in the text, when no city was. */
function countryIn(text) {
  const words = ` ${text.toLowerCase().replace(/[^\p{L}]+/gu, " ")} `;
  const names = [...new Set([...cities.values()].map((c) => c.country))];
  return names.find((name) => words.includes(` ${name.toLowerCase()} `)) ?? Object.entries(ALSO).find(([word]) => words.includes(` ${word} `))?.[1];
}

/** Offers cities to press under a field: the ones with full local prices first, then the largest. */
function offer(field, text, list) {
  const box = $(`${field}-help`);
  box.replaceChildren(el("span", "", text), ...list.map((c) => {
    const button = el("button", "", c.name);
    button.type = "button";
    button.addEventListener("click", () => { $(field).value = `${c.name}, ${c.country}`; box.replaceChildren(); });
    return button;
  }));
}

/** If a field holds a country, offers its cities. Returns whether it did. */
function offerCities(field, text = $(field).value) {
  const typed = text.trim();
  if (field === "city" || typed) $(`${field}-help`).replaceChildren();
  const known = [...cities.values()].some((c) => [c.name, `${c.name}, ${c.country}`].some((n) => n.toLowerCase() === typed.toLowerCase()));
  const country = !known && countryIn(typed);
  if (!country) return false;
  const found = [...cities.values()].filter((c) => c.country === country).sort((a, b) => b.full - a.full).slice(0, 5);
  offer(field, `We compare cities, not whole countries. Choose one in ${country}:`, found);
  return true;
}
for (const field of ["city", "other"]) $(field).addEventListener("change", () => offerCities(field));

let ownCurrency = false;
$("savings-currency").addEventListener("change", () => { ownCurrency = true; });
// Someone who counts in naira most likely saves in naira too.
$("currency").addEventListener("change", () => { if (!ownCurrency) setCurrency($("savings-currency"), $("currency").value); });

/** The largest city with this name, or the one in the given country. */
function cityNamed(name, country) {
  if (country && cities.has(`${name}, ${country}`)) return cities.get(`${name}, ${country}`);
  return [...cities.values()].find((c) => c.name === name) ?? { name };
}

function creditFor({ name, credit }) {
  const link = el("a", "", credit ? `${name} by ${credit.by}, ${credit.license}` : name);
  if (credit) link.href = credit.page;
  return link;
}

function cityIn(input) {
  const typed = input.value.trim();
  if (cities.has(typed)) return cities.get(typed);
  const comma = typed.lastIndexOf(",");
  return comma > 0 ? { name: typed.slice(0, comma).trim(), country: typed.slice(comma + 1).trim() } : { name: typed };
}

async function post(path, body) {
  const res = await fetch(AGENT + path, { method: "POST", body: JSON.stringify(body) })
    .catch(() => { throw new Error("we could not reach the agent, please try again"); });
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  throw Object.assign(new Error(error ?? "something went wrong, please try again"), { status: res.status });
}
/** Says what went wrong in a box that stands out, with a way to try again. */
function problem(note, text, again) {
  const box = el("span", "problem", text);
  if (again) {
    const button = el("button", "", "Try again");
    button.type = "button";
    button.addEventListener("click", again);
    box.append(button);
  }
  note.replaceChildren(box);
}
const sentence = (s) => `${s[0].toUpperCase()}${s.slice(1)}.`;

// The stay plays over the page while the visit is written underneath it.
function openMonth(found) {
  month?.end();
  trip = { places: [] };
  const root = $("month"), before = document.activeElement;
  if (!home) return;
  root.classList.remove("leaving");
  root.hidden = false;
  month = createMonth(root, found, home);
  const mine = month;
  document.body.style.overflow = "hidden";
  document.querySelector("main").inert = true;
  document.querySelector(".hero").inert = true;
  month.say("The agent is copying itself. One of you is moving to each city.");
  mine.over.then(async () => {
    if (month !== mine) return;
    month = null;
    document.body.style.overflow = "";
    document.querySelector("main").inert = document.querySelector(".hero").inert = false;
    $("results").scrollIntoView({ behavior: "instant" });
    // Let the verdict land as the stay fades away.
    const verdict = $("verdict");
    if (verdict.classList.contains("landed")) { verdict.classList.remove("landed"); void verdict.offsetWidth; verdict.classList.add("landed"); }
    verdict.focus({ preventScroll: true });
    root.classList.add("leaving");
    await new Promise((done) => setTimeout(done, 700));
    if (month) return;
    if (home?.gone) home.lost(home.wrong);
    else home?.takeBack();
    root.hidden = true;
    root.replaceChildren();
  });
}

function show(section, heading) {
  section.hidden = false;
  heading.focus({ preventScroll: true });
  section.scrollIntoView({ behavior: still.matches ? "auto" : "smooth" });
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
    const country = !c.city && offerCities("city", $("claim").value);
    const notes = [country ? "Choose a city, then add your savings and a second city." : "Correct anything that is wrong, then add your savings and a second city."];
    if (c.unknownCity && !country) notes.unshift(`We have no prices for ${c.unknownCity}. Choose another city.`);
    if (c.otherCities.length) notes.push(`There is also ${c.otherCities.map((o) => `${o.name} in ${o.country}`).join(", ")}.`);
    if (c.readBy === "code") notes.unshift("The free AI is busy, so ordinary code read your claim. Check it carefully.");
    $("understood").textContent = notes.join(" ");
    $("read-note").textContent = "";
  } catch (error) {
    button.disabled = false;
    // Without an answer a visit cannot work either, so stay here and keep what was typed.
    if (!error.status) return problem($("read-note"), `${sentence(error.message)} Your words are still here. You can also see a saved example.`, () => $("read").requestSubmit());
    // The visitor can still fill in the claim by hand.
    $("read-note").textContent = "";
    $("understood").textContent = `${sentence(error.message)} You can fill in the claim yourself. You wrote: "${$("claim").value.trim()}"`;
  }
  if (!$("other").value) offer("other", "For example:", ["Kuala Lumpur", "Porto", "Toronto"].map((n) => cityNamed(n)).filter((c) => c.country && !$("city").value.startsWith(c.name)));
  button.disabled = false;
  show($("confirm"), $("confirm").querySelector("h2"));
});

let places = [];

function drawPlaces(names, countries = []) {
  $("verdict").textContent = "You are on the way";
  $("verdict").classList.remove("landed");
  $("reason").textContent = "The agent is making two copies of itself.";
  $("scale").hidden = true;
  $("credits").textContent = "";
  const found = names.map((name, i) => cityNamed(name, countries[i]));
  places = found.map((city) => {
    const card = el("article", "place"), view = el("div", "view checking"), desk = el("div", "desk");
    if (city.credit) setPhoto(view, city.id);
    const status = el("p", "status", "On the way…");
    view.append(el("h3", "", city.name), status);
    card.append(view, desk);
    return { city, name: city.name, card, view, desk, status };
  });
  $("places").replaceChildren(...places.map((p) => p.card));
  $("results").hidden = false;
  openMonth(found);
  if (!month) show($("results"), $("verdict"));
}

function drawMonths({ atLeast, atMost, estimate }) {
  const count = atLeast === atMost ? `${atLeast}` : `${atLeast} to ${atMost}`;
  const words = atMost < 1 ? "less than 1 month" : atLeast < 1 ? `up to ${atMost} ${atMost === 1 ? "month" : "months"}` : `${estimate ? "about " : ""}${count} ${count === "1" ? "month" : "months"}`;
  const text = el("p", "months", `${words[0].toUpperCase()}${words.slice(1)}`);
  const note = el("p", "", "is how long your savings would last here, with no income.");
  const pips = el("div", "pips");
  pips.setAttribute("aria-hidden", "true");
  // One box per month, up to two years.
  const boxes = atMost > 12 ? 24 : 12;
  for (let i = 0; i < boxes; i++) {
    const box = el("i", i < atLeast ? "full" : i < atMost ? "maybe" : "");
    box.style.setProperty("--i", i);
    pips.append(box);
  }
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
  return `Last week: highs of ${Math.min(...highs)} to ${Math.max(...highs)}°C, and ${wet === 0 ? "no rain" : `rain on ${wet === 1 ? "1 day" : `${wet} days`}`}.`;
}

function drawScale(claimUsd, { low, high }, estimate) {
  const end = Math.max(claimUsd, high) * 1.15;
  const at = (n) => `${(n / end) * 100}%`;
  const parts = [["track"], ["range"], ["mark"], ["claim", `The claim: ${money(claimUsd)}`], ["found", `${estimate ? "Our estimate" : "Our price range"}: ${range({ low, high })}`]]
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

let claimUsd, claimed, firstCost, countries;
const draw = {
  start(e) { showIn(e.show); claimed = e.claim; claimUsd = e.claimUsd; drawPlaces(e.cities, countries); trip.claimUsd = claimUsd; $("credits").textContent = currencyShown().code === "USD"
    ? `Amounts are in US dollars, using exchange rates from ${e.rates.asOf.slice(5, 16)}.`
    : `Amounts are changed from US dollars and rounded, at ${amountIn(currencyShown().perUsd, currencyShown().code)} to the dollar on ${e.rates.asOf.slice(5, 16)}.`; },
  arrived(e) {
    if (!trip.stay) month?.say(e.by === "copy" ? `One of you has reached ${places[e.city].name}.` : "Copying did not work, so the main agent is checking both cities.");
    places[e.city].status.textContent = e.by === "copy" ? "A copy of the agent has arrived and is checking prices." : "Copying did not work, so the main agent is checking this city.";
  },
  city(e) {
    const { view, desk, status, name } = places[e.city];
    trip.places[e.city] = e;
    if (e.city === 0) firstCost = e.cost;
    view.classList.remove("checking");
    status.textContent = `${e.country}. ${weekText(e.weather)}`;
    view.append(...drawMonths(e.months));
    const receipt = el("div", "receipt"), sum = el("li", "sum");
    receipt.append(el("h4", "", `One basic month in ${name}`), drawProof(e.proof));
    sum.append(el("span", "", "One person needs"), el("b", "", `${e.quality === "city" ? "" : "about "}${range(e.cost)}`));
    if (e.quality !== "city") sum.append(el("span", "small", "This is only an estimate, because we have no full month of prices collected in this city."));
    else if (e.cost.low < e.cost.high) sum.append(el("span", "small", "The lower amount is for renting outside the centre."));
    if (e.proof.some((p) => p.label.includes("official"))) sum.append(el("span", "small", "The official rent is there to compare. We don't use it in the total."));
    receipt.querySelector("ul").append(sum);
    const paper = el("div", "paper");
    paper.append(receipt);
    places[e.city].waiting = el("p", "waiting", "Writing you a postcard…");
    desk.append(paper, places[e.city].waiting);
  },
  stay(e) {
    trip.stay = e;
    // With no savings there is nothing to live on, and so no stay to show.
    if (e.savingsUsd > 0) month?.play(trip);
    else month?.end();
  },
  verdict(e) {
    $("verdict").textContent = sentence(e.verdict).slice(0, -1);
    $("reason").textContent = `The claim is ${claimed && claimed.currency !== currencyShown().code ? `${amountIn(claimed.amount, claimed.currency)} a month in ${places[0].name}, which is ${money(claimUsd)}` : `${money(claimUsd)} a month in ${places[0].name}`}. ${sentence(e.reason)}`;
    $("verdict").classList.add("landed");
    drawScale(claimUsd, firstCost, trip.places[0].quality !== "city");
  },
  postcard(e) {
    const { city, desk, view, name, waiting } = places[e.city];
    waiting?.remove();
    if (!e.postcard) return desk.append(el("p", "waiting", "The postcard got lost on the way."));
    const { text, facts, writtenBy } = e.postcard;
    const card = el("div", "postcard"), front = el("div", "front"), back = el("div", "back"), side = el("div", "side");
    const picture = el("div");
    if (city.credit) setPhoto(picture, city.id);
    else picture.innerHTML = scene(facts.weather, name);
    picture.append(el("span", "", `Greetings from ${name}`));
    weatherOn(view, facts.weather);
    weatherOn(picture, facts.weather);
    front.append(picture);
    const stamp = el("div", "stamp"), ring = el("div", "mark-ring"), to = el("p", "to");
    const stampPicture = el("i");
    if (city.credit) setPhoto(stampPicture, city.id);
    else stampPicture.innerHTML = scene(facts.weather, name);
    ring.append(el("span", "", name.slice(0, 11)), el("span", "", facts.date.replace(/^(\d+ \w{3})\w*/, "$1")), el("span", "", `${facts.highC}°C`));
    stamp.append(stampPicture, ring);
    to.append(el("span", "", "To: you"), el("span", "", "at home"));
    side.append(stamp, to);
    // Copies never learn the currency of the savings, so the card is changed here.
    back.append(el("p", "", text.replaceAll(facts.wholeMonthWithRentFoodAndTransport, () => range(trip.places[e.city].cost))), side);
    card.append(front, back);
    const note = el("p", "facts", `Real weather in ${name} on ${facts.date}: ${facts.weather}, ${facts.highC}°C. ${writtenBy === "ai" ? "Written by AI from these facts." : "A standard card, written by ordinary code from these facts."} `);
    if (city.credit) note.append("Photo: ", creditFor(city), ", cropped, not taken that day.");
    else note.append("The picture is a drawing, not the real skyline.");
    desk.append(card, note);
    // Hold the entrance until the card is on screen.
    if (still.matches) return;
    card.classList.add("held");
    new IntersectionObserver(([seen], watch) => {
      if (seen.isIntersecting) { card.classList.remove("held"); watch.disconnect(); }
    }, { rootMargin: "0px 0px -15%" }).observe(card);
  },
  error(e) { throw new Error(e.error); },
  end() {},
};

for (const again of document.querySelectorAll(".again")) again.addEventListener("click", () => {
  scrollTo({ top: 0, behavior: still.matches ? "auto" : "smooth" });
  $("claim").value = "";
  $("claim").focus({ preventScroll: true });
});

$("visit").addEventListener("submit", async (event) => {
  event.preventDefault();
  const country = ["city", "other"].find((field) => offerCities(field));
  if (country) return $(country).focus();
  const button = $("visit-button");
  button.disabled = true;
  $("visit-note").textContent = "";
  $("saved").hidden = true;
  $("step-3").hidden = false;
  let last;
  countries = [cityIn($("city")).country, cityIn($("other")).country];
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
    if (!trip?.stay) month?.end();
    const note = last ? $("reason") : $("visit-note");
    if (last && $("verdict").textContent.startsWith("You are")) $("verdict").textContent = "The visit stopped";
    const limit = error.status === 429 && !/minute/.test(error.message);
    problem(note, `${sentence(error.message)}${limit || !error.status ? " You can see a saved example at the top of the page." : ""}`, limit || error.status === 400 ? null : () => $("visit").requestSubmit());
  }
  button.disabled = false;
});

$("example").addEventListener("click", async () => {
  try {
    const { savedOn, claim, savings, events } = await (await fetch("example.json")).json();
    await citiesReady;
    $("confirm").hidden = true;
    countries = [];
    // Played at about the speed of a real visit's last steps.
    for (const event of events) {
      if (home) await new Promise((done) => setTimeout(done, { arrived: 500, city: 600 }[event.type] ?? 0));
      draw[event.type](event);
      if (event.type === "start") {
        $("saved").textContent = `Saved example from ${savedOn}, not a live visit. The claim was "${claim}", with ${savings} in savings.`;
        $("saved").hidden = false;
        $("step-3").hidden = true;
      }
    }
  } catch (error) {
    console.error(error);
    month?.end();
    $("read-note").textContent = "The saved example did not load. Please try again.";
  }
});
