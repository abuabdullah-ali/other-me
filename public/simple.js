// The same room for devices whose graphics cannot draw it well: finished pictures
// of the room, by day and by night, laid over the real photo of the city.
import { horizon, image } from "/living.js";
import { WINDOW, daylight, ease, layout, windowsOf } from "/room.js";

const names = (stage) => ["day", "night"].map((light) => `/room/simple-${stage === -1 ? "wall" : stage}-${light}.webp`);

/** The windows of a city that are lit at night, found in its scene file. */
function lampsOf(scene) {
  const lamps = Object.assign(document.createElement("canvas"), { width: 720, height: Math.round((720 * scene.height) / scene.width) });
  const pen = lamps.getContext("2d", { willReadFrequently: true });
  pen.drawImage(scene, 0, 0, lamps.width, lamps.height);
  const points = pen.getImageData(0, 0, lamps.width, lamps.height), { data } = points;
  for (let i = 0; i < data.length; i += 4) {
    const n = i / 4, cell = Math.floor((n % 720) / 3) * 12.9898 + Math.floor(n / 720 / 3) * 78.233, luck = Math.abs(Math.sin(cell) * 43758.5453) % 1;
    data[i + 3] = luck < 0.6 ? data[i + 1] : data[i + 1] * 0.12;
    data[i] = 255;
    data[i + 1] = 178 + luck * 60;
    data[i + 2] = 92 + luck * 110;
  }
  pen.putImageData(points, 0, 0);
  return lamps;
}

/** Prepares the simple room on a canvas. It is used exactly like the one in room.js. */
export function createSimpleRoom(canvas) {
  const pen = canvas.getContext("2d", { alpha: false }), stages = new Map(), known = new Map();

  function load(stage) {
    if (!stages.has(stage)) {
      const one = { pictures: null };
      one.loading = Promise.all(names(stage).map(image)).then((pictures) => { one.pictures = pictures; });
      // If a picture is missing, the room stays as it was.
      one.loading.catch(() => {});
      stages.set(stage, one);
    }
    return stages.get(stage).loading;
  }

  function cover(colour, [x, y, w, h], strength) {
    if (strength < 0.01) return;
    pen.globalAlpha = Math.min(1, strength);
    pen.fillStyle = colour;
    pen.fillRect(x, y, w, h);
    pen.globalAlpha = 1;
  }

  /** The photo behind the glass, in the weather and the light of the moment. */
  function view(city, box, { air, flash }, { night, dusk }, time) {
    const [x, y, w, h] = box, tall = Math.max(h, w / city.shape), wide = tall * city.shape;
    const place = [x + Math.min(0, Math.max(w - wide, w * 0.5 - wide * city.focus)), y + (h - tall) * 0.6, wide, tall];
    pen.drawImage(city.photo, ...place);
    cover("#8e9aa5", box, Math.max(0, air.cloud - 0.4) * 0.45);
    cover("#c3cbd0", box, air.fog * 0.75 + air.snow * 0.35);
    cover("#d9803f", box, dusk * (1 - night) * 0.28);
    // A photo taken in the evening is dark already.
    if (!city.evening) {
      pen.globalCompositeOperation = "multiply";
      cover("#1c2a5c", box, night);
      pen.globalCompositeOperation = "lighter";
      pen.globalAlpha = night * (1 - air.fog * 0.7);
      if (night > 0.01 && city.lamps) pen.drawImage(city.lamps, ...place);
      pen.globalAlpha = 1;
      pen.globalCompositeOperation = "source-over";
    }
    cover("#cfd8ff", box, flash * 0.3);
    for (const [much, count, speed, long, colour] of [[air.rain, 70, 1.5, 0.07, "#dfe8f0"], [air.snow, 90, 0.16, 0.006, "#fff"]]) {
      if (much < 0.02) continue;
      pen.strokeStyle = colour;
      pen.globalAlpha = (colour === "#fff" ? 0.9 : 0.4) * much;
      pen.lineWidth = Math.max(1, h * (colour === "#fff" ? 0.01 : 0.003));
      pen.beginPath();
      for (let i = 0; i < count; i++) {
        const at = x + ((i * 0.618034) % 1) * w, down = y + ((i * 0.754878 + time * speed * (0.8 + (i % 5) * 0.1)) % 1) * h;
        pen.moveTo(at, down);
        pen.lineTo(at - h * long * 0.12, down + h * long);
      }
      pen.stroke();
      pen.globalAlpha = 1;
    }
  }

  /** One stage of the room, `mirrored` for the left half. */
  function furniture(stage, [x, y, w, h], mirrored, strength, night) {
    const pictures = stages.get(stage)?.pictures;
    if (!pictures) return;
    pen.save();
    pen.translate(mirrored ? x + w : x, y);
    pen.scale(mirrored ? -1 : 1, 1);
    [[pictures[0], 1], [pictures[1], night]].forEach(([picture, much]) => {
      pen.globalAlpha = strength * much;
      if (pen.globalAlpha > 0.004) pen.drawImage(picture, 0, 0, w, h);
    });
    pen.restore();
  }

  return {
    async city({ id, credit }) {
      const key = credit ? id : "";
      if (!known.has(key)) {
        known.set(key, (credit ? Promise.all([image(`/photos/${id}.jpg`), image(`/scenes/${id}.jpg`)]) : Promise.resolve([horizon()[0]]))
          .then(([photo, scene]) => ({ photo, lamps: scene && !credit.evening && lampsOf(scene), shape: photo.width / photo.height, focus: credit?.focus ?? 0.5, evening: credit?.evening })));
        known.get(key).catch(() => known.delete(key));
      }
      return known.get(key);
    },
    load,
    has: (stage) => Boolean(stages.get(stage)?.pictures),
    keep() {},
    check: async () => true,
    windows: (only) => windowsOf(canvas, only),
    draw(sides, clock, time, { only = false } = {}) {
      const wide = canvas.clientWidth, high = canvas.clientHeight, sharp = Math.min(devicePixelRatio || 1, 2);
      if (!wide || !high) return true;
      const w = Math.round(wide * sharp), h = Math.round(high * sharp), day = daylight(clock), [x0, y0, x1, y1] = WINDOW;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      layout(w, h, only, sharp).forEach(({ clip, place }, i) => {
        const s = sides[i], [x, y, rw, rh] = place;
        if (!clip || !stages.get(s.stage)?.pictures) return;
        pen.save();
        pen.beginPath();
        pen.rect(...clip);
        pen.clip();
        const box = [x + (i ? 1 - x1 : x0) * rw, y + y0 * rh, (x1 - x0) * rw, (y1 - y0) * rh];
        pen.save();
        pen.beginPath();
        pen.rect(...box);
        pen.clip();
        if (s.city) view(s.city, box, s, day, time);
        if (s.nextCity && s.slide > 0) {
          const from = 1 - ease(s.slide);
          pen.beginPath();
          pen.rect(box[0] + box[2] * from, box[1], box[2], box[3]);
          pen.clip();
          view(s.nextCity, box, s, day, time);
        }
        pen.restore();
        // Things only ever leave, so what stays goes underneath and the rest fades off it.
        const night = Math.max(day.night, s.lamp);
        const next = s.mix > 0 && stages.get(s.next)?.pictures;
        if (next) furniture(s.next, place, !i, 1, night);
        furniture(s.stage, place, !i, next ? 1 - s.mix : 1, night);
        if (s.life < 0.99) {
          pen.globalCompositeOperation = "saturation";
          cover("#808080", clip, 1 - s.life);
          pen.globalCompositeOperation = "source-over";
          cover("#0b0c10", clip, (1 - s.life) * 0.45);
        }
        pen.restore();
      });
      return true;
    },
  };
}
