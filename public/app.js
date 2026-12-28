import { createLiving } from "/living.js";
import { createMonth } from "/month.js";
import { scene } from "/scene.js";
import { traveller } from "/traveller.js";
import { weatherOn } from "/weather.js";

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

const cities = new Map();
let month = null, trip = null;
const still = matchMedia("(prefers-reduced-motion: reduce)");
const photo = (id) => `/photos/${id}.jpg`;

/** Fills an element with a city's photo. */
function setPhoto(node, id) {
  node.style.backgroundImage = `url("${photo(id)}")`;
}

// The opening picture: one of you becomes two, in a new pair of cities each time.
const PAIRS = [["porto", "Porto", "toronto", "Toronto"], ["bangkok", "Bangkok", "vancouver", "Vancouver"], ["istanbul", "Istanbul", "tokyo", "Tokyo"], ["lagos", "Lagos", "cape-town", "Cape Town"]];

function drawPair([id, name, otherId, otherName]) {
  const one = el("div", "city one"), two = el("div", "city two");
  setPhoto(one, id);
  setPhoto(two, otherId);
  const stage = $("stage"), [here, there] = [cityNamed(name), cityNamed(otherName)];
  stage.replaceChildren(one, two, ...(opening ? [opening.canvas] : []), el("div", "shade"));
  stage.insertAdjacentHTML("beforeend", traveller(photo(otherId), there.credit) + traveller(photo(id), here.credit));
  opening?.show([here, there]);
  stage.append(el("span", "tag first", `You, in ${name}`), el("span", "tag", `You, in ${otherName}`));
}

/** Brings the opening photos to life: the light turns from day to night. Wide screens only. */
function createOpening() {
  if (still.matches || innerWidth < 900 || innerWidth < innerHeight) return null;
  const canvas = el("canvas"), living = createLiving(canvas);
  if (!living) return null;
  canvas.hidden = true;
  let pair = null, asked = 0, playing = true, time = 0, last = 0, lean = 0, leanTo = 0;
  const air = { cloud: 0.35, rain: 0, snow: 0, fog: 0 };
  document.querySelector(".hero").addEventListener("pointermove", (e) => { leanTo = (e.clientX / innerWidth - 0.5) * 1.6; });
  requestAnimationFrame(function draw(now) {
    requestAnimationFrame(draw);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    if (!pair || !playing || month || scrollY > innerHeight || document.hidden) return;
    time += dt;
    lean += (leanTo - lean) * Math.min(1, dt * 3);
    const w = canvas.clientWidth / canvas.clientHeight, up = Math.sin((0.1 + time / 26) * Math.PI * 2);
    const ease = (n) => Math.min(1, Math.max(0, n)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, n)));
    const view = { air, night: 1 - ease((up + 0.5) / 0.6), dusk: ease(1 - Math.abs(up + 0.1) / 0.4), life: 1 };
    canvas.hidden = !living.draw([{ ...view, city: pair[0], box: [0, 0, w * 0.74, 1] }, { ...view, city: pair[1], box: [w * 0.645, 0, w * 0.355, 1] }], { x: w * 0.695, y: 0.5, slope: w * 0.09 }, time, lean);
  });
  return {
    canvas,
    play(on) { playing = on; },
    async show(cities) {
      const mine = ++asked, loaded = await Promise.all(cities.filter((c) => c.credit).map((c) => living.city(c))).catch(() => []);
      if (mine !== asked) return;
      pair = loaded.length === 2 ? loaded : null;
      canvas.hidden = !pair;
    },
  };
}

const load = (id) => new Promise((done, failed) => {
  const image = new Image();
  image.onload = done;
  image.onerror = failed;
  image.src = photo(id);
});
{
  let turn = 0, playing = !still.matches;
  const button = $("pause");
  button.hidden = still.matches;
  button.addEventListener("click", () => {
    playing = !playing;
    button.textContent = playing ? "Pause" : "Play";
    opening?.play(playing);
  });
  setInterval(async () => {
    if (month || !playing || document.hidden || scrollY > innerHeight / 2) return;
    const pair = PAIRS[++turn % PAIRS.length];
    // Wait for both photos, so the picture never blinks.
    if (await Promise.all([load(pair[0]), load(pair[2])]).catch(() => null)) drawPair(pair);
  }, 7000);
}

// The cities and the two of you move by different amounts, which gives depth.
if (!still.matches && matchMedia("(hover: hover)").matches) {
  document.querySelector(".hero").addEventListener("pointermove", (e) => {
    const x = e.clientX / innerWidth - 0.5;
    [...$("stage").querySelectorAll("svg")].forEach((node, i) => { node.style.translate = `${(x * (i ? -30 : 30)).toFixed(1)}px 0`; });
  });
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

const opening = createOpening();
drawPair(PAIRS[0]);

const citiesReady = fetch("/api/cities").then((r) => r.json()).then((list) => {
  for (const [name, country, id, credit] of list) cities.set(`${name}, ${country}`, { name, country, id, credit });
  $("cities").append(...[...cities.keys()].map((label) => new Option(label)));
  $("hero-credit").append("Opening photos, cropped: ", ...PAIRS.flatMap((p) => [creditFor(cityNamed(p[1])), ", ", creditFor(cityNamed(p[3])), ", "]).slice(0, -1), ".");
  drawPair(PAIRS[0]);
}).catch(() => {}); // The form still works without suggestions.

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
  const res = await fetch(path, { method: "POST", body: JSON.stringify(body) })
    .catch(() => { throw new Error("we could not reach the agent, please try again"); });
  if (res.ok) return res;
  const { error } = await res.json().catch(() => ({}));
  throw Object.assign(new Error(error ?? "something went wrong, please try again"), { status: res.status });
}
const sentence = (s) => `${s[0].toUpperCase()}${s.slice(1)}.`;

// The stay plays over the page while the visit is written underneath it.
function openMonth(found) {
  month?.end();
  trip = { places: [] };
  const root = $("month"), before = document.activeElement;
  month = still.matches ? null : createMonth(root, found);
  if (!month) return;
  const mine = month;
  root.classList.remove("leaving");
  root.hidden = false;
  document.body.style.overflow = "hidden";
  document.querySelector("main").inert = true;
  document.querySelector(".hero").inert = true;
  month.say("The agent is copying itself. One of you is going to each city.");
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
    if (!month) { root.hidden = true; root.replaceChildren(); }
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

function drawPlaces(names, countries = []) {
  $("verdict").textContent = "You are on the way";
  $("verdict").classList.remove("landed");
  $("reason").textContent = "The agent is making two copies of itself.";
  $("scale").hidden = true;
  $("credits").textContent = "";
  const found = names.map((name, i) => cityNamed(name, countries[i]));
  places = found.map((city, i) => {
    const card = el("article", "place"), view = el("div", "view checking"), desk = el("div", "desk");
    if (city.credit) setPhoto(view, city.id);
    // Each of you is cut out of the other's city.
    const other = found[1 - i];
    view.insertAdjacentHTML("beforeend", traveller(other.credit && photo(other.id), other.credit));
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
  const text = el("p", "months", `${estimate ? "About " : ""}${count} ${count === "1" ? "month" : "months"}`);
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

let claimUsd, firstCost, countries;
const draw = {
  start(e) { claimUsd = e.claimUsd; drawPlaces(e.cities, countries); trip.claimUsd = claimUsd; $("credits").textContent = `Amounts are in US dollars, using exchange rates from ${e.rates.asOf.slice(5, 16)}.`; },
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
    if (e.quality !== "city") sum.append(el("span", "small", "This is only an estimate, because we have no prices collected in this city."));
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
    $("reason").textContent = `The claim is ${money(claimUsd)} a month in ${places[0].name}. ${sentence(e.reason)}`;
    $("verdict").classList.add("landed");
    drawScale(claimUsd, firstCost);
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
    ring.append(el("span", "", name.slice(0, 11)), el("span", "", facts.date.replace(/^(\d+ \w{3})\w*/, "$1")), el("span", "", `${facts.highC}°C`));
    stamp.append(stampPicture, ring);
    to.append(el("span", "", "To: you"), el("span", "", "at home"));
    side.append(stamp, to);
    back.append(el("p", "", text), side);
    card.append(front, back);
    const note = el("p", "facts", `Real weather in ${name} on ${facts.date}: ${facts.weather}, ${facts.highC}°C. ${writtenBy === "ai" ? "Written by AI from these facts." : "A ready-made card, because the AI was busy."} `);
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

$("visit").addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = $("visit-button");
  button.disabled = true;
  $("visit-note").textContent = "";
  $("saved").hidden = true;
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
    note.textContent = `${sentence(error.message)}${error.status === 429 ? " You can see a saved example at the top of the page." : ""}`;
  }
  button.disabled = false;
});

$("example").addEventListener("click", async () => {
  try {
    const { savedOn, claim, savings, events } = await (await fetch("/example.json")).json();
    await citiesReady;
    $("confirm").hidden = true;
    countries = [];
    // Played at about the speed of a real visit's last steps.
    for (const event of events) {
      if (!still.matches) await new Promise((done) => setTimeout(done, { arrived: 500, city: 600 }[event.type] ?? 0));
      draw[event.type](event);
      if (event.type === "start") {
        $("saved").textContent = `Saved example from ${savedOn}, not a live visit. The claim was "${claim}", with ${savings} in savings.`;
        $("saved").hidden = false;
      }
    }
  } catch (error) {
    console.error(error);
    month?.end();
    $("read-note").textContent = "The saved example did not load. Please try again.";
  }
});
