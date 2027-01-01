// The stay: the room splits in two, and both of you live in your city, day after
// day, on the weather that was really recorded there. As the money goes, so do your
// things, until only the suitcase is left.
import { calm } from "./home.js";
import { money, shortMoney } from "./money.js";
import { STAGES } from "./room.js";

const MONTH = 365 / 12;
const clamp = (n) => Math.min(1, Math.max(0, n));
const date = (from, day) => new Date(Date.parse(from) + day * 86_400_000).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

const SKIES = [[0, "clear sky"], [1, "mostly clear"], [2, "partly cloudy"], [3, "overcast"], [48, "fog"], [57, "drizzle"], [67, "rain"], [77, "snow"], [82, "rain showers"], [86, "snow showers"], [99, "thunderstorms"]];
const skyName = (code) => SKIES.find(([max]) => code <= max)?.[1];
const wetness = (code) => (code >= 51 && code <= 57 ? 0.45 : (code >= 61 && code <= 67) || (code >= 80 && code <= 82) ? 0.8 : code >= 95 ? 1 : 0);
const airFor = (code) => (code == null ? calm : {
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
 * Prepares the stay inside `root`, in the room that `home` lends it. `found` is
 * both cities, as { id, name, credit }. A gentle stay goes from one moment to the
 * next like a set of pictures, for people who want less motion.
 */
export function createMonth(root, found, home) {
  const { room, sides, gentle, lost } = home;
  const huds = found.map((city, i) => {
    const cash = el("b"), sky = el("p", "sky"), promise = el("p", "promise");
    const hud = el("div", `hud ${i ? "second" : "first"}`, el("div", "", el("h2", "", city.name), sky, promise), cash);
    return { hud, cash, sky, promise };
  });
  const day = el("div", "day", el("b"), el("span")), say = el("p", "say"), middle = el("div", "middle", day, say);
  say.setAttribute("role", "status");
  const skip = el("button", "skip", "Skip to the answer"), credit = el("p", "credit", found.every((c) => c.credit) ? "The views are real photos. The room, light and weather are drawn." : "We have no photo of every city here. The room, light and weather are drawn.");
  skip.type = "button";
  root.replaceChildren(...huds.map((h) => h.hud), middle, credit, skip);
  root.dataset.step = "wait";

  let time = 0, ended = false, stay = null, opening = 0, cities = null, claimUsd = 0;
  const now = { day: 0, pace: 0, out: [false, false], left: [1, 1] }, waits = [], bolts = [0, 0];
  const pause = (seconds) => new Promise((done) => waits.push([time + seconds, done]));

  // Words hang on the wall, around the windows.
  function hang() {
    // On a phone the words may be a little wider than the window.
    const more = innerWidth < innerHeight ? 12 : 0;
    room.windows(false).forEach((w, i) => {
      const { style } = huds[i].hud, left = Math.max(16, w.left - more);
      style.left = `${left}px`;
      style.width = `${Math.min(innerWidth - 16, w.right + more) - left}px`;
      style.bottom = `${root.clientHeight - w.top + 22}px`;
    });
    const [a, b] = room.windows(false), tall = innerWidth < innerHeight;
    Object.assign(middle.style, tall ? { left: "", width: "", top: "" } : { left: `${a.right}px`, width: `${b.left - a.right}px`, top: `${a.top}px` });
  }

  const ready = Promise.all([...found.map((c) => room.city(c)), room.load(0), room.load(-1)]).then((all) => {
    cities = all;
    sides[0].city = cities[0];
    if (gentle || !sides[1].city) sides[1].city = cities[1];
    else if (sides[1].city !== cities[1]) Object.assign(sides[1], { nextCity: cities[1], slide: 0.001 });
  });

  function step(dt) {
    time += dt;
    for (let i = waits.length - 1; i >= 0; i--) if (waits[i][0] <= time) waits.splice(i, 1)[0][1]();
    // The sun follows the days, but never fast enough to flicker.
    if (gentle) home.clock = 0.42;
    else home.clock += Math.min(stay ? now.pace : 0.02, 0.26) * dt;
    if (cities && opening < 1) {
      opening = Math.min(1, opening + dt / (gentle ? 0.05 : 2.8));
      sides[0].next = 0;
      sides[0].mix = Math.max(0.001, opening * opening * (3 - 2 * opening));
      if (opening === 1) Object.assign(sides[0], { stage: 0, mix: 0 });
    }
    sides.forEach((s, i) => {
      const today = stay?.places[i].weather?.[Math.min(stay.days - 1, Math.floor(now.day))], aim = stay ? airFor(today?.[0]) : calm;
      for (const key of ["cloud", "rain", "snow", "fog"]) s.air[key] += (aim[key] - s.air[key]) * Math.min(1, dt * 3);
      s.life += ((now.out[i] ? 0.12 : 1) - s.life) * Math.min(1, dt * 1.4);
      // Soft lightning, never more than once every few seconds.
      s.flash = Math.max(0, s.flash - dt * 1.8);
      if (!gentle && today?.[0] >= 95 && s.air.rain > 0.7 && time > bolts[i]) { s.flash = 0.8; bolts[i] = time + 3 + i + (time % 2); }
      // One thing after another leaves the room as the money does.
      if (opening < 1 || !stay) return;
      const last = STAGES - 1, goal = now.out[i] ? last : Math.min(last, Math.floor((1 - now.left[i]) * STAGES));
      if (s.mix > 0) {
        s.mix += dt / 0.9;
        if (s.mix >= 1) {
          Object.assign(s, { stage: s.next, mix: 0 });
          room.keep([-1, 0, ...sides.flatMap((o) => [o.stage, o.stage + 1, o.next])]);
        }
      } else if (s.stage < goal && room.has(s.stage + 1)) Object.assign(s, { next: s.stage + 1, mix: 0.001 });
      if (s.stage < last) room.load(s.stage + 1);
    });
  }

  function numbers() {
    const whole = Math.min(stay.days - 1, Math.floor(now.day));
    day.firstChild.textContent = `Day ${whole + 1}`;
    day.lastChild.textContent = date(stay.from, whole);
    huds.forEach((h, i) => {
      const place = stay.places[i], today = place.weather?.[whole], left = now.out[i] ? 0 : Math.max(0, stay.savingsUsd - now.day * place.perDay);
      now.left[i] = stay.savingsUsd ? left / stay.savingsUsd : 1;
      h.cash.textContent = shortMoney(left);
      h.cash.classList.toggle("long", h.cash.textContent.length > 7);
      h.sky.textContent = today ? `${Math.round(today[1])}°C, ${skyName(today[0])}` : "No weather record";
      h.hud.classList.toggle("out", now.out[i]);
    });
    const { claimDays } = stay.places[0];
    if (claimDays != null) huds[0].promise.textContent = now.day > Math.min(MONTH, claimDays) + 1.5 ? "" : `${shortMoney(claimUsd * clamp(1 - now.day / claimDays))} of the promised ${shortMoney(claimUsd)} left`;
  }

  function tell(text, small) {
    root.classList.toggle("told", Boolean(text));
    if (text) say.replaceChildren(text, ...(small ? [el("small", "", small)] : []));
  }

  let finish;
  const over = new Promise((done) => { finish = done; });
  function end() {
    if (ended) return;
    ended = true;
    sizes.disconnect();
    home.lost = lost;
    finish();
  }
  skip.addEventListener("click", end);
  home.lost = end;
  home.lend(root, step);
  const sizes = new ResizeObserver(hang);
  sizes.observe(root);

  return {
    over,
    end,
    say: (text) => tell(text),
    /** Plays the stay. Resolves when it is over or skipped. */
    async play(trip) {
      const drawn = await Promise.race([ready.then(() => true, () => false), over.then(() => false)]);
      if (!drawn || ended) return end();
      while (opening < 1 && !ended) await pause(0.05);
      stay = trip.stay;
      claimUsd = trip.claimUsd;
      numbers();
      root.dataset.step = "stay";
      now.pace = 0.05;
      const recorded = stay.places.every((p) => p.weather);
      tell(`You moved to both cities on ${date(stay.from, 0)}.`, recorded ? "This is the weather recorded there on each day since." : null);
      await pause(3.4);
      tell("");
      for (const stop of moments(trip)) {
        const from = now.day, length = Math.max(0, stop.day - from), seconds = length < 0.5 ? 0.3 : Math.min(10, Math.max(3.5, 2.6 + Math.sqrt(length) * 1.35));
        if (gentle) {
          now.day = stop.day;
          numbers();
          await pause(1.6);
        } else for (let t = 0; t < seconds;) {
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
