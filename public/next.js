// Runs the journey: read a claim, confirm it, fly out, live the stay, land the verdict.
import { el, money, monthsText, photo, postcard, range, receipt, sentence } from "/cards.js";

const $ = (id) => document.getElementById(id);
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MONTH = 365 / 12;
const step = (name) => { document.body.dataset.step = name; };

// ---- Cities and money -------------------------------------------------------
const CURRENCIES = ["USD", "NGN", "EUR", "GBP", "CAD", "GHS", "KES", "ZAR", "EGP", "INR", "PKR", "AED", "SAR", "THB", "MYR", "IDR", "VND", "PHP", "SGD", "JPY", "CNY", "AUD", "BRL", "MXN", "COP", "TRY", "PLN"];
for (const id of ["currency", "savings-currency"]) $(id).append(...CURRENCIES.map((c) => new Option(c)));
function setCurrency(select, code) {
  if (![...select.options].some((o) => o.value === code)) select.append(new Option(code));
  select.value = code;
}

const cities = new Map();
const citiesReady = fetch("/api/cities").then((r) => r.json()).then((list) => {
  for (const [name, country, id, credit] of list) cities.set(`${name}, ${country}`, { name, country, id, credit });
  $("cities").append(...[...cities.keys()].map((label) => new Option(label)));
}).catch(() => {}); // The form still works without suggestions.
const cityNamed = (name, country) => cities.get(`${name}, ${country}`) ?? { name, country };
function cityIn(input) {
  const typed = input.value.trim(), comma = typed.lastIndexOf(",");
  if (cities.has(typed)) return { name: cities.get(typed).name, country: cities.get(typed).country };
  return comma > 0 ? { name: typed.slice(0, comma).trim(), country: typed.slice(comma + 1).trim() } : { name: typed };
}

// ---- The world --------------------------------------------------------------
// Phones and small computers get a lighter world. ?lite=1 and ?lite=0 choose it by hand.
const chosen = new URLSearchParams(location.search).get("lite");
const lite = chosen ? chosen === "1" : (navigator.hardwareConcurrency ?? 8) <= 4 || (matchMedia("(pointer: coarse)").matches && (navigator.deviceMemory ?? 8) <= 4);
let world = null, miniature = null, show = null, onFrame = () => {};

const worldReady = (async () => {
  const [{ createWorld }, tools, land] = await Promise.all([import("/world.js"), import("/miniature.js"), fetch("/vendor/land.json").then((r) => r.json())]);
  miniature = tools;
  const towns = [[41.15, -8.61], [43.65, -79.38], [6.52, 3.38], [51.5, -0.12], [48.86, 2.35], [40.71, -74], [35.68, 139.7], [13.75, 100.5], [-33.92, 18.42], [30.04, 31.24], [41.01, 28.98], [19.08, 72.88], [-33.87, 151.2], [-34.9, -56.16], [19.43, -99.13], [1.35, 103.8], [25.2, 55.27], [-1.29, 36.82], [5.6, -0.19], [55.68, 12.57], [52.52, 13.4], [40.42, -3.7], [34.05, -118.2], [49.28, -123.1], [37.57, 127], [-23.55, -46.63], [9.07, 7.4], [33.57, -7.59], [59.33, 18.07], [-6.2, 106.8]]
    .map(([lat, lng], i) => ({ lat, lng, name: `town ${i}` }));
  world = createWorld($("world"), { land, places: towns, lite });
  world.size();
  addEventListener("resize", () => { world.size(); if (still) world.frame(0, show); });
  if (matchMedia("(hover: hover)").matches && !still) addEventListener("pointermove", (e) => world.lean(e.clientX / innerWidth - 0.5));
  if (still) return world.frame(0.01, null);
  let last = performance.now();
  requestAnimationFrame(function draw(now) {
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    onFrame(dt);
    world.frame(dt, show);
    requestAnimationFrame(draw);
  });
})().catch((error) => { console.error(error); world = null; }); // Without 3D, the words and numbers still work.

/** Waits on the drawing clock, so a slow device never skips part of the story. */
let clock = 0;
const waits = [];
const pause = (seconds) => new Promise((done) => waits.push([clock + seconds, done]));
function tick(dt) {
  clock += dt;
  for (let i = waits.length - 1; i >= 0; i--) if (waits[i][0] <= clock) waits.splice(i, 1)[0][1]();
}
onFrame = tick;
const until = async (ready) => { while (!ready()) await pause(0.05); };

function caption(text, small, quiet) {
  const box = $("caption");
  box.classList.toggle("on", Boolean(text));
  document.body.classList.toggle("told", Boolean(text) && !quiet);
  if (!text) return;
  box.classList.toggle("quiet", Boolean(quiet));
  box.replaceChildren(text, ...(small ? [el("small", "", small)] : []));
}

// ---- One visit --------------------------------------------------------------
let trip = null;

function newTrip(names, countries = []) {
  let landed;
  trip = { names, countries, places: [], cards: [], skipped: false, ready: new Promise((done) => { landed = done; }) };
  trip.landed = landed;
  $("answer").hidden = true;
  $("read-note").textContent = "";
  return trip;
}

const handle = {
  start(e) { trip.claimUsd = e.claimUsd; trip.rates = e.rates; },
  arrived(e) { trip.copied = (trip.copied ?? true) && e.by === "copy"; if (!trip.stay) caption(e.by === "copy" ? `One of you has reached ${trip.names[e.city]}.` : `Copying did not work, so the main agent is checking ${trip.names[e.city]}.`, null, true); },
  city(e) { trip.places[e.city] = { ...e, city: cityNamed(e.name, e.country) }; },
  stay(e) { trip.stay = e; },
  verdict(e) { trip.verdict = e; trip.landed(); },
  postcard(e) { trip.cards[e.city] = e.postcard; if ($("desk").open) fillDesk(); },
  error(e) { throw new Error(e.error); },
  end() { trip.done = true; if ($("desk").open) fillDesk(); },
};

const date = (from, day) => new Date(Date.parse(from) + day * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
const SKIES = [[0, "clear sky"], [1, "mostly clear"], [2, "partly cloudy"], [3, "overcast"], [48, "fog"], [57, "drizzle"], [67, "rain"], [77, "snow"], [82, "rain showers"], [86, "snow showers"], [99, "thunderstorms"]];
const skyName = (code) => SKIES.find(([max]) => code <= max)?.[1];

/** Everything the stay stops for, in the order it happens. */
function moments({ stay, places, claimUsd }) {
  const list = [], [first] = places, claim = stay.places[0].claimDays, sure = first.quality === "city";
  const lowest = `${sure ? "Even at the lowest price we found" : "By our estimate"}, ${first.name} costs ${money(first.cost.low)} a month.`;
  if (claim != null) {
    if (claim < MONTH) list.push({ day: claim, text: `The ${money(claimUsd)} they promised for a month is gone on day ${Math.floor(claim) + 1}.`, small: lowest });
    else list.push({ day: MONTH, text: `A month in, the ${money(claimUsd)} they promised has lasted.`, small: `${sure ? "At the lowest price we found" : "By our estimate"}, ${first.name} costs ${money(first.cost.low)} a month.` });
  }
  stay.places.forEach((place, i) => {
    if (stay.savingsUsd > 0 && place.savingsDays <= stay.days)
      list.push({ day: place.savingsDays, out: i, text: `After ${Math.floor(place.savingsDays)} days, you have run out of money in ${places[i].name}.`, small: `${places[i].quality === "city" ? "At the lowest price we found" : "By our estimate"}, ${money(stay.savingsUsd)} lasts no longer than this.` });
  });
  return list.sort((a, b) => a.day - b.day);
}

function drawHud(day) {
  const { stay } = trip, whole = Math.min(stay.days - 1, Math.floor(day));
  $("days").firstChild.textContent = `Day ${whole + 1}`;
  $("days").lastChild.textContent = date(stay.from, whole);
  [...document.querySelectorAll(".half")].forEach((half, i) => {
    const place = stay.places[i], today = place.weather?.[whole], left = Math.max(0, stay.savingsUsd - day * place.perDay);
    half.querySelector(".cash").textContent = money(left);
    half.querySelector(".day").textContent = today ? `${Math.round(today[1])}°C, ${skyName(today[0])}` : "No weather record for this day";
    half.classList.toggle("out", show.places[i].out);
    const promise = half.querySelector(".promise");
    if (promise) {
      const rest = Math.max(0, 1 - day / place.claimDays);
      promise.style.setProperty("--left", rest);
      promise.firstChild.textContent = `The promised ${money(trip.claimUsd)}: ${money(trip.claimUsd * rest)} left`;
      promise.style.opacity = day > Math.min(MONTH, place.claimDays) + 2 ? 0 : 1;
    }
  });
}

function layHalves() {
  const tall = innerWidth / innerHeight < 0.9, cut = show.share * 100;
  const [a, b] = document.querySelectorAll(".half");
  Object.assign(a.style, tall ? { inset: `0 0 ${100 - cut}% 0` } : { inset: `0 ${100 - cut}% 0 0` });
  Object.assign(b.style, tall ? { inset: `${cut}% 0 0 0` } : { inset: `0 0 0 ${cut}%` });
}

async function live(mine) {
  const { stay, places } = mine;
  show = { share: 0.5, places: stay.places.map(() => ({ day: 0, pace: 0.2, money: 1, out: false, walking: true })) };
  document.querySelectorAll(".half").forEach((half, i) => {
    half.replaceChildren(el("h2", "", places[i].name), el("div", "cash"), el("div", "day"));
    if (i === 0 && stay.places[0].claimDays != null) half.append(el("div", "promise", el("span"), el("i")));
  });
  layHalves();
  drawHud(0);
  $("labels").replaceChildren();
  $("stay").hidden = false;
  step("stay");
  caption(`You moved to both cities on ${date(stay.from, 0)}.`, `${stay.places.every((p) => p.weather) ? "Every day you see has that day's real weather. " : ""}The money falls at the lowest price we found.`, false);
  await pause(3);
  if (mine.skipped) return;
  caption("");

  let day = 0, goalShare = 0.5;
  onFrame = (dt) => {
    show.share += (goalShare - show.share) * Math.min(1, dt * 2.2);
    layHalves();
    tick(dt);
  };
  const stops = moments(mine);
  if (stops.at(-1)?.day !== stay.days && !stops.some((s) => s.out != null)) stops.push({ day: stay.days, text: `After ${stay.days} days, you still have money left.`, small: `${places[0].name}: ${money(stay.savingsUsd - stay.days * stay.places[0].perDay)}. ${places[1].name}: ${money(stay.savingsUsd - stay.days * stay.places[1].perDay)}.` });
  else if (stay.savingsUsd > 0 && stops.filter((s) => s.out != null).length === 1) {
    const other = stops.find((s) => s.out != null).out ? 0 : 1;
    stops.push({ day: stay.days, text: `After a year, you still have ${money(stay.savingsUsd - stay.days * stay.places[other].perDay)} in ${places[other].name}.` });
  }
  const outs = [false, false];
  for (const stop of stops) {
    const from = day, length = Math.max(0, stop.day - from), seconds = length < 0.5 ? 0.3 : Math.min(9, Math.max(3, 2.4 + Math.sqrt(length) * 1.2));
    for (let t = 0; t < seconds;) {
      const before = day, at = clock;
      await pause(0.001);
      if (mine.skipped) return;
      const dt = clock - at;
      t += dt;
      const k = Math.min(1, t / seconds);
      // Start slowly enough to see single days, then hurry, then slow down for the stop.
      day = from + length * (from === 0 ? k * k * (1.9 - 0.9 * k) : k * k * (3 - 2 * k));
      show.places.forEach((p, i) => Object.assign(p, {
        day: Math.min(day, stay.days - 1), pace: dt ? (day - before) / dt : 0,
        money: stay.savingsUsd ? Math.max(0, 1 - day / stay.places[i].savingsDays) : 0, out: outs[i],
      }));
      drawHud(day);
    }
    for (const p of show.places) p.pace = 0.05;
    if (stop.out != null) { outs[stop.out] = show.places[stop.out].out = true; goalShare = outs.every(Boolean) ? 0.5 : stop.out ? 0.64 : 0.36; }
    drawHud(day);
    caption(stop.text, stop.small);
    await pause(3.6);
    if (mine.skipped) return;
    caption("");
  }
}

function finish(mine) {
  const { verdict, places, stay } = mine;
  caption("");
  onFrame = tick;
  show = null; // Back to the whole Earth.
  $("stay").hidden = true;
  $("labels").replaceChildren();
  $("verdict").textContent = sentence(verdict.verdict).slice(0, -1);
  $("verdict").classList.toggle("long", verdict.verdict.length > 14);
  $("asked").textContent = mine.saved ? `A saved example from ${mine.saved.savedOn}. The claim: “${mine.saved.claim}”` : `${money(mine.claimUsd)} a month in ${places[0].name}`;
  $("reason").textContent = `${sentence(verdict.reason)} ${places[0].quality === "city" ? "We found" : "Our estimate is"} ${range(places[0].cost)} a month.`;
  $("lengths").replaceChildren(...places.map((p) => el("p", "", `In ${p.name}, ${money(stay.savingsUsd)} lasts`, el("b", "", monthsText(p.months)))));
  $("answer").hidden = false;
  step("answer");
  $("verdict").focus({ preventScroll: true });
  if (world && still) world.frame(0, null);
}

async function journey(mine) {
  $("visit").hidden = true;
  step("fly");
  if (world && !still) {
    caption("The agent is copying itself.", null, true);
    world.split();
    await pause(1.5);
    if (mine.goals) world.fly(mine.goals);
  }
  await mine.ready;
  if (mine.failed) return;
  if (!world || still) return finish(mine);
  if (!mine.goals) world.fly(mine.stay.places);
  caption(`One of you is flying to ${mine.places[0].name}, the other to ${mine.places[1].name}.`, null, true);
  // Paint each miniature in the colours of its city's photo.
  const settled = (async () => {
    const list = await Promise.all(mine.places.map(async (p, i) => ({
      ...mine.stay.places[i], name: p.name, country: p.country,
      colours: p.city.credit ? await miniature.coloursOf(photo(p.city.id)).catch(() => null) : null,
    })));
    await world.settle(list);
  })();
  await until(() => world.flown > 3);
  const labels = mine.names.map((name) => el("span", "", name));
  $("labels").replaceChildren(...labels);
  onFrame = (dt) => {
    labels.forEach((label, i) => { const [x, y] = world.where(i); label.style.left = `${x * 100}%`; label.style.top = `${y * 100}%`; });
    tick(dt);
  };
  await until(() => world.flown > 6.1);
  await settled;
  $("flash").classList.add("on");
  await pause(0.45);
  setTimeout(() => $("flash").classList.remove("on"), 60);
  if (!mine.skipped) {
    await live(mine);
    $("flash").classList.add("on");
    await pause(0.45);
    setTimeout(() => $("flash").classList.remove("on"), 60);
  }
  finish(mine);
}

function fillDesk() {
  $("desk").querySelector(".places").replaceChildren(...trip.places.map((p, i) => {
    const card = trip.cards[i], place = el("article", "place", el("h3", "", p.name, el("small", "", `${p.country}. ${money(trip.stay.savingsUsd)} lasts ${monthsText(p.months).toLowerCase()}.`)), receipt(p));
    if (card) place.append(...postcard(p.city, card));
    else place.append(el("p", "facts", trip.done ? "The postcard got lost on the way." : "Writing you a postcard…"));
    return place;
  }));
  $("credits").replaceChildren(`Amounts are in US dollars, using exchange rates from ${trip.rates.asOf.slice(5, 16)}.`);
}

// ---- Buttons and forms ------------------------------------------------------
async function post(path, body) {
  const res = await fetch(path, { method: "POST", body: JSON.stringify(body) }).catch(() => { throw new Error("we could not reach the agent, please try again"); });
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  throw Object.assign(new Error(error ?? "something went wrong, please try again"), { status: res.status });
}

$("read").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("read-button").disabled = true;
  $("read-note").textContent = "Reading it. This can take up to 20 seconds.";
  let notes;
  try {
    const c = await (await post("/api/read-claim", { text: $("claim").value })).json();
    $("city").value = c.city ? `${c.city.name}, ${c.city.country}` : "";
    $("amount").value = c.monthlyAmount ?? "";
    $("people").value = c.people ?? 1;
    if (c.currency) setCurrency($("currency"), c.currency);
    notes = ["Is this what they said? Change anything that is wrong."];
    if (c.unknownCity) notes.unshift(`We have no prices for ${c.unknownCity}. Choose another city.`);
    if (c.otherCities.length) notes.push(`There is also ${c.otherCities.map((o) => `${o.name} in ${o.country}`).join(", ")}.`);
  } catch (error) {
    notes = [sentence(error.message), "You can fill in the claim yourself."];
  }
  $("heads").textContent = $("people").value === "1" ? "person" : "people";
  $("understood").textContent = notes.join(" ");
  $("read-note").textContent = "";
  $("read-button").disabled = false;
  $("visit").hidden = false;
  step("confirm");
  [...$("visit").querySelectorAll("input")].find((i) => !i.value)?.focus();
});
$("people").addEventListener("input", () => { $("heads").textContent = $("people").value === "1" ? "person" : "people"; });

$("visit").addEventListener("submit", async (event) => {
  event.preventDefault();
  $("visit-button").disabled = true;
  $("visit-note").textContent = "";
  const claimCity = cityIn($("city")), otherCity = cityIn($("other")), mine = newTrip([claimCity.name, otherCity.name]);
  let started = false;
  try {
    const res = await post("/api/visit", {
      claim: { city: claimCity, amount: Number($("amount").value), currency: $("currency").value, people: Number($("people").value) },
      otherCity, savings: { amount: Number($("savings").value), currency: $("savings-currency").value },
    });
    started = true;
    journey(mine);
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    for (let text = ""; ;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (text + value).split("\n");
      text = lines.pop();
      for (const line of lines) { const e = JSON.parse(line); handle[e.type]?.(e); }
    }
    if (!mine.verdict) throw new Error("the visit stopped early, please try again");
  } catch (error) {
    if (!mine.verdict) {
      mine.failed = true;
      mine.landed();
      if (started) restart();
      $("visit").hidden = false;
      step("confirm");
      $("visit-note").textContent = `${sentence(error.message)}${error.status === 429 ? " You can still watch the example." : ""}`;
    }
  }
  $("visit-button").disabled = false;
});

$("example").addEventListener("click", async () => {
  $("example").disabled = true;
  try {
    const [saved] = await Promise.all([fetch("/journey.json").then((r) => r.json()), citiesReady, worldReady]);
    const mine = newTrip(saved.events[0].cities);
    mine.saved = saved;
    mine.goals = saved.events.find((e) => e.type === "stay").places;
    for (const event of saved.events) if (event.type !== "arrived") handle[event.type](event);
    journey(mine);
  } catch (error) {
    console.error(error);
    $("read-note").textContent = "The example did not load. Please try again.";
  }
  $("example").disabled = false;
});

function restart() {
  caption("");
  onFrame = tick;
  show = null;
  world?.reset();
  if (world && still) world.frame(0, null);
  for (const id of ["stay", "answer", "visit"]) $(id).hidden = true;
  $("labels").replaceChildren();
  step("open");
}
$("again").addEventListener("click", () => { restart(); $("claim").value = ""; $("claim").focus(); });
$("skip").addEventListener("click", () => { trip.skipped = true; });
$("proof").addEventListener("click", () => { fillDesk(); $("desk").showModal(); });
$("desk").addEventListener("click", (e) => { if (e.target === $("desk")) $("desk").close(); });
