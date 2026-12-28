// The stay: both of you live in your city, day after day, on the weather that was
// really recorded there, until the money runs out.
import { createLiving } from "/living.js";
import { traveller } from "/traveller.js";

const MONTH = 365 / 12;
const money = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const clamp = (n) => Math.min(1, Math.max(0, n));
const ease = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const date = (from, day) => new Date(Date.parse(from) + day * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

const SKIES = [[0, "clear sky"], [1, "mostly clear"], [2, "partly cloudy"], [3, "overcast"], [48, "fog"], [57, "drizzle"], [67, "rain"], [77, "snow"], [82, "rain showers"], [86, "snow showers"], [99, "thunderstorms"]];
const skyName = (code) => SKIES.find(([max]) => code <= max)?.[1];
const wetness = (code) => (code >= 51 && code <= 57 ? 0.45 : (code >= 61 && code <= 67) || (code >= 80 && code <= 82) ? 0.8 : code >= 95 ? 1 : 0);
const airFor = (code) => (code == null ? { cloud: 0.3, rain: 0, snow: 0, fog: 0 } : {
  cloud: [0, 0.2, 0.45][code] ?? 1,
  rain: wetness(code),
  snow: (code >= 71 && code <= 77) || code === 85 || code === 86 ? 1 : 0,
  fog: code === 45 || code === 48 ? 1 : 0,
});

function el(tag, className, ...inside) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...inside.filter((x) => x != null));
  return node;
}

/** Everything the stay stops for, in the order it happens. */
export function moments({ stay, places, claimUsd }) {
  const list = [], claim = stay.places[0].claimDays, name = places[0].name;
  const price = (i) => (places[i].quality === "city" ? "at the lowest price we found" : "by our estimate");
  const cost = `${places[0].quality === "city" ? "Even at the lowest price we found" : "By our estimate"}, ${name} costs ${money(places[0].cost.low)} a month.`;
  if (claim != null && claim < MONTH) list.push({ day: claim, text: `The ${money(claimUsd)} they promised for a month is gone on day ${Math.floor(claim) + 1}.`, small: cost });
  else if (claim != null) list.push({ day: Math.min(MONTH, stay.days), text: `A month in, the ${money(claimUsd)} they promised has lasted.`, small: cost.replace("Even at", "At") });
  if (stay.savingsUsd > 0) {
    stay.places.forEach((p, i) => {
      if (p.savingsDays <= stay.days) list.push({ day: p.savingsDays, out: i, text: `You have run out of money in ${places[i].name}.`, small: `${money(stay.savingsUsd)} lasted ${Math.floor(p.savingsDays)} days, ${price(i)}.` });
    });
    const lasting = [0, 1].filter((i) => stay.places[i].savingsDays > stay.days);
    if (lasting.length) list.push({ day: stay.days, text: `After ${stay.days === 365 ? "a year" : `${stay.days} days`}, you still have money left in ${lasting.map((i) => places[i].name).join(" and ")}.` });
  }
  return list.sort((a, b) => a.day - b.day);
}

/**
 * Prepares the stay inside `root`. `found` is both cities, as { id, name, credit }.
 * Returns null if this browser cannot draw it.
 */
export function createMonth(root, found) {
  const canvas = el("canvas");
  canvas.setAttribute("aria-hidden", "true");
  const living = createLiving(canvas);
  if (!living) return null;

  const photo = (i) => found[i].credit && `/photos/${found[i].id}.jpg`;
  const sides = found.map((city, i) => {
    const you = el("div", "you"), cash = el("b"), sky = el("p", "sky");
    // Each of you is filled with the other city. The filling is the money you have left.
    you.innerHTML = traveller(photo(1 - i), found[1 - i].credit, true);
    const hud = el("div", "hud", el("h2", "", city.name), cash, sky);
    return { you, hud, cash, sky, level: you.querySelectorAll(".level"), promise: null };
  });
  const day = el("div", "day", el("b"), el("span")), say = el("p", "say");
  say.setAttribute("role", "status");
  const skip = el("button", "skip", "Skip to the answer"), credit = el("p", "credit", "Real photos. The light and weather on them are effects.");
  skip.type = "button";
  root.replaceChildren(canvas, ...sides.flatMap((s) => [s.you, s.hud]), day, say, credit, skip);
  root.dataset.step = "wait";
  sides.forEach((s, i) => { s.you.classList.add(i ? "second" : "first"); s.hud.classList.add(i ? "second" : "first"); });

  // Everything that changes smoothly from one picture to the next.
  const look = sides.map(() => ({ cloud: 0.3, rain: 0, snow: 0, fog: 0, life: 1, flash: 0, stride: 0 }));
  let cities, light = 0.36, time = 0, share = 0.5, goal = 0.5, zoom = 1, lean = 0, leanTo = 0, frame = 0, ended = false, stay = null;
  let now = { day: 0, pace: 0, out: [false, false] };
  const waits = [];
  const pause = (seconds) => new Promise((done) => waits.push([time + seconds, done]));

  const ready = Promise.all(found.map((c) => living.city(c))).then((list) => { cities = list; });
  const pointer = (e) => { leanTo = e.pointerType === "mouse" ? (e.clientX / innerWidth - 0.5) * 1.6 : 0; };
  root.addEventListener("pointermove", pointer);

  function step(dt) {
    time += dt;
    for (let i = waits.length - 1; i >= 0; i--) if (waits[i][0] <= time) waits.splice(i, 1)[0][1]();
    // The sun follows the days, but never fast enough to flicker.
    light += Math.min(now.pace, 0.3) * dt;
    zoom += dt * 0.0016;
    share += (goal - share) * Math.min(1, dt * 1.8);
    lean += (leanTo - lean) * Math.min(1, dt * 3);
    if (!cities) return;

    const up = Math.sin((light - 0.25) * Math.PI * 2), night = 1 - ease((up + 0.22) / 0.42), dusk = ease(1 - Math.abs(up - 0.05) / 0.3);
    const w = canvas.clientWidth / canvas.clientHeight, turned = w < 0.9;
    const edge = turned ? { x: w / 2, y: share, slope: -0.09, turned } : { x: w * share, y: 0.5, slope: 0.16, turned };
    const views = sides.map((s, i) => {
      const l = look[i], today = stay?.places[i].weather?.[Math.min(stay.days - 1, Math.floor(now.day))], aim = airFor(stay ? today?.[0] : 1);
      for (const key of ["cloud", "rain", "snow", "fog"]) l[key] += (aim[key] - l[key]) * Math.min(1, dt * 3);
      l.life += ((now.out[i] ? 0.06 : 1) - l.life) * Math.min(1, dt * 1.4);
      // Soft lightning, never more than once every few seconds.
      l.flash = Math.max(0, l.flash - dt * 1.8);
      if (today?.[0] >= 95 && l.rain > 0.7 && time > (l.bolt ?? 0)) { l.flash = 0.8; l.bolt = time + 3 + i + (time % 2); }
      // You step like a paper puppet, and stop when the money is gone.
      const walking = stay && !now.out[i] && now.pace > 0;
      l.stride += dt * (walking ? 5 + Math.min(now.pace, 6) * 0.5 : 0);
      s.you.style.rotate = `${(Math.sin(l.stride) * 1.3).toFixed(2)}deg`;
      s.you.style.translate = `0 ${(-Math.abs(Math.cos(l.stride)) * 0.9 * (l.stride ? 1 : 0)).toFixed(2)}%`;
      const box = turned
        ? (i ? [0, share - 0.05, w, 1.05 - share] : [0, 0, w, share + 0.05])
        : (i ? [w * share - 0.09, 0, w * (1 - share) + 0.09, 1] : [0, 0, w * share + 0.09, 1]);
      return { city: cities[i], box, air: l, night, dusk, life: l.life, flash: l.flash };
    });
    root.style.setProperty("--share", share);
    if (!living.draw(views, edge, time, lean, zoom)) end();
  }

  function numbers() {
    const whole = Math.min(stay.days - 1, Math.floor(now.day));
    day.firstChild.textContent = `Day ${whole + 1}`;
    day.lastChild.textContent = date(stay.from, whole);
    sides.forEach((s, i) => {
      const place = stay.places[i], today = place.weather?.[whole], left = now.out[i] ? 0 : Math.max(0, stay.savingsUsd - now.day * place.perDay);
      s.cash.textContent = money(left);
      s.sky.textContent = today ? `${Math.round(today[1])}°C, ${skyName(today[0])}` : "No weather record for this day";
      const top = 2 + (1 - (stay.savingsUsd ? left / stay.savingsUsd : 0)) * 474;
      s.level[0].setAttribute("y", top);
      s.level[1].setAttribute("d", left > 0 && left < stay.savingsUsd ? `M0 ${top}h240` : "");
      s.hud.classList.toggle("out", now.out[i]);
      if (s.promise) {
        const rest = clamp(1 - now.day / place.claimDays);
        s.promise.firstChild.textContent = `The promised ${money(s.claimUsd)}: ${money(s.claimUsd * rest)} left`;
        s.promise.style.setProperty("--left", rest);
        s.promise.classList.toggle("done", now.day > Math.min(MONTH, place.claimDays) + 1.5);
      }
    });
  }

  function tell(text, small) {
    say.classList.toggle("on", Boolean(text));
    root.classList.toggle("told", Boolean(text));
    if (text) say.replaceChildren(text, ...(small ? [el("small", "", small)] : []));
  }

  let finish;
  const over = new Promise((done) => { finish = done; });
  function end() {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(frame);
    finish();
  }
  skip.addEventListener("click", end);

  let last = performance.now();
  const loop = (t) => {
    const dt = Math.min(0.1, Math.max(0, (t - last) / 1000));
    last = t;
    step(dt);
    if (!ended) frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);

  return {
    over,
    end,
    say: (text) => tell(text),
    /** Plays the stay. Resolves when it is over or skipped. */
    async play(trip) {
      const drawn = await Promise.race([ready.then(() => true, () => false), over.then(() => false)]);
      if (!drawn || ended) return end();
      stay = trip.stay;
      if (stay.places[0].claimDays != null) {
        sides[0].promise = el("p", "promise", el("span"), el("i"));
        sides[0].claimUsd = trip.claimUsd;
        sides[0].hud.append(sides[0].promise);
      }
      numbers();
      root.dataset.step = "stay";
      now.pace = 0.05;
      const recorded = stay.places.every((p) => p.weather);
      tell(`You moved to both cities on ${date(stay.from, 0)}.`, recorded ? "This is the weather recorded there on each day since." : null);
      await pause(3.4);
      tell("");
      for (const stop of moments(trip)) {
        const from = now.day, length = Math.max(0, stop.day - from), seconds = length < 0.5 ? 0.3 : Math.min(10, Math.max(3.5, 2.6 + Math.sqrt(length) * 1.35));
        for (let t = 0; t < seconds;) {
          const before = now.day, at = time;
          await pause(0.001);
          const dt = time - at, k = Math.min(1, (t += dt) / seconds);
          // Begin slowly enough to see single days, then hurry, then slow down for the stop.
          now.day = from + length * (from === 0 ? k * k * (1.9 - 0.9 * k) : k * k * (3 - 2 * k));
          now.pace = dt ? (now.day - before) / dt : 0;
          numbers();
        }
        now.pace = 0.04;
        if (stop.out != null) {
          now.out[stop.out] = true;
          goal = now.out.every(Boolean) ? 0.5 : stop.out ? 0.6 : 0.4;
          numbers();
        }
        tell(stop.text, stop.small);
        await pause(3.8);
        tell("");
      }
      await pause(0.4);
      end();
    },
  };
}
