// The room behind the opening words. It has one window and a bare wall. When a
// visit starts, the same room is handed to the stay, which opens a second window.
import { createRoom, daylight } from "./room.js";
import { createSimpleRoom } from "./simple.js";

const DAY = 30; // seconds in a day on the opening screen
export const calm = { cloud: 0.3, rain: 0, snow: 0, fog: 0 };
const newSide = (stage) => ({ city: null, nextCity: null, slide: 0, air: { ...calm }, life: 1, flash: 0, lamp: 0, stage, next: 0, mix: 0 });

/**
 * Shows the room in `stage`. With `gentle`, nothing moves until the visitor presses
 * Play. With `simple`, or where the full room cannot be drawn, it is made of pictures.
 */
export function createHome(stage, { gentle = false, simple = false } = {}) {
  let canvas = document.createElement("canvas"), room = simple ? null : createRoom(canvas);
  if (!room) {
    canvas = document.createElement("canvas");
    room = createSimpleRoom(canvas);
  }
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.opacity = 0;
  stage.append(canvas);

  const home = {
    canvas, room, sides: [newSide(-1), newSide(0)], clock: 0.4, time: 0, lean: 0, gentle, playing: !gentle,
    /** Shows another city in the window. Waits until it can be drawn. */
    async show(place) {
      const city = await room.city(place), side = home.sides[1];
      if (tick) return;
      if (!side.city || home.gentle) side.city = city;
      else if (side.city !== city) Object.assign(side, { nextCity: city, slide: 0.001 });
    },
    /** Lets someone else decide what happens between two pictures. */
    lend(root, step) {
      root.prepend(canvas);
      canvas.style.opacity = 1;
      tick = step;
    },
    takeBack() {
      tick = null;
      drawn = "";
      stage.prepend(canvas);
      const city = home.sides[1].nextCity ?? home.sides[1].city;
      home.sides = [newSide(-1), { ...newSide(0), city }];
      home.clock = 0.4;
      room.load(-1); room.load(0);
      room.keep([-1, 0]);
    },
  };
  let tick = null, drawn = "", last = performance.now(), leanTo = 0;
  addEventListener("pointermove", (e) => { leanTo = e.pointerType === "mouse" ? (e.clientX / innerWidth - 0.5) * 1.6 : 0; });

  /** Moves the slides, the lamps and the changes of furniture along. */
  function settle(dt) {
    const { night } = daylight(home.clock);
    for (const side of home.sides) {
      if (side.nextCity) {
        side.slide += dt / 1.5;
        if (side.slide >= 1) Object.assign(side, { city: side.nextCity, nextCity: null, slide: 0 });
      }
      // The lamp comes on in the evening, for as long as there is a lamp.
      const on = night > 0.45 && side.life > 0.5 && (side.stage < 4 || side.mix > 0) ? 1 : 0;
      side.lamp += (on - side.lamp) * Math.min(1, dt * 4);
    }
    home.lean += (leanTo - home.lean) * Math.min(1, dt * 3);
  }

  let next = requestAnimationFrame(function loop(now) {
    next = requestAnimationFrame(loop);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const resting = !tick && (!home.playing || scrollY > innerHeight || document.hidden);
    // A resting room is drawn once, and again only when its shape or its city changes.
    const picture = `${canvas.clientWidth} ${canvas.clientHeight} ${home.sides[1].city?.id}`;
    if (resting && drawn === picture) return;
    if (!home.gentle) home.time += dt;
    if (tick) tick(dt);
    else if (home.playing) home.clock += dt / DAY;
    settle(dt);
    if (!home.sides[1].city) return;
    const only = !tick && innerWidth <= 820;
    if (!room.draw(home.sides, home.clock, home.time, { lean: home.lean, only })) {
      return leave();
    }
    if (canvas.style.opacity === "1") drawn = picture;
  });

  function leave(wrong) {
    if (home.gone) return;
    cancelAnimationFrame(next);
    canvas.remove();
    home.gone = true;
    home.wrong = wrong;
    home.lost?.(wrong);
  }

  Promise.all([room.load(0), room.load(-1)]).then(() => room.check()).then((good) => {
    if (good) canvas.style.opacity = 1;
    else leave(true);
  }, () => leave(true));
  return home;
}
