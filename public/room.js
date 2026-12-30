// One room, two windows. The room was drawn once for every light that falls into
// it (the sky, the sun at four times of day, the lamp) and once for every thing
// that leaves it. Here those lights get their colours and are added up, and a
// living city is painted into the glass. The right half is the left one mirrored.
import { createLiving, createProgram, image } from "/living.js";

const LAYERS = ["sky", "far", "sun0", "sun1", "sun2", "sun3", "lamp", "glass", "sunfar", "lampfar"];
export const STAGES = 6;
// The half room, and where its window is in it, as measured in the drawings.
const HALF = 960 / 1080;
export const WINDOW = [0.21, 0.264, 0.795, 0.734];

const SHADER = `#version 300 es
precision highp float;
precision highp sampler2DArray;
out vec4 result;
uniform sampler2DArray uNow, uNext;
uniform sampler2D uCity;
uniform vec4 uPlace;       // canvas points to the half room: x, y, width, height
uniform vec4 uWindow;
uniform float uMirror, uMix, uOpening, uTime, uRain, uLean, uCanvas, uLife, uLifeFar, uLamp, uLampFar, uSunAt, uGlow;
uniform vec3 uSky, uFar, uSun, uSunFar;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec3 raw(sampler2DArray room, vec2 uv, float layer) { vec3 c = texture(room, vec3(uv, layer)).rgb; return c * c; }

vec3 lit(sampler2DArray room, vec2 uv) {
  float a = floor(uSunAt), b = min(a + 1.0, 3.0);
  vec3 c = raw(room, uv, 0.0) * uSky + raw(room, uv, 1.0) * uFar * 0.25;
  c += mix(raw(room, uv, 2.0 + a), raw(room, uv, 2.0 + b), smoothstep(0.0, 1.0, fract(uSunAt))) * uSun * 6.0;
  c += raw(room, uv, 8.0) * uSunFar * 0.5;
  vec3 warm = vec3(1.0, 0.62, 0.30);
  return c + (raw(room, uv, 6.0) * uLamp * 1.6 + raw(room, uv, 9.0) * uLampFar * 0.47) * warm;
}

// Rain on the glass: still drops, and some that run down.
vec2 drops(vec2 uv) {
  vec2 push = vec2(0.0);
  for (int i = 0; i < 2; i++) {
    vec2 p = uv * (i == 0 ? vec2(34.0, 30.0) : vec2(16.0, 5.0));
    float run = i == 0 ? 0.0 : 1.0;
    p.y -= run * uTime * (0.25 + 0.3 * hash(vec2(floor(p.x), 3.0)));
    vec2 id = floor(p), f = fract(p) - 0.5;
    float seed = hash(id + run * 31.0);
    f -= (vec2(hash(id + 5.0), hash(id + 9.0)) - 0.5) * 0.55;
    f.y *= mix(1.0, 0.55, run) * (i == 0 ? 1.0 : 3.2);
    float size = mix(0.10, 0.24, hash(id + 2.0)), fade = i == 0 ? smoothstep(0.0, 0.3, fract(seed * 7.0 + uTime * 0.05)) : 1.0;
    push += step(1.0 - 0.55 * uRain, seed) * fade * smoothstep(size, size * 0.4, length(f)) * f * 0.55;
  }
  return push;
}

// A film-like curve, after AgX by Troy Sobotka.
vec3 film(vec3 c) {
  c = mat3(0.842479, 0.0423283, 0.0423757, 0.0784336, 0.878469, 0.0784336, 0.0792237, 0.0791661, 0.879143) * c;
  c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 a = c * c, b = a * a;
  c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + 0.4298 * a + 0.1191 * c - 0.00232;
  float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = grey + 1.28 * (pow(max(c, 0.0), vec3(1.24)) - grey);
  return mat3(1.19688, -0.0528969, -0.0529716, -0.0980209, 1.1519, -0.0980435, -0.0990297, -0.0989612, 1.15107) * c;
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, uCanvas - gl_FragCoord.y);
  vec2 uv = (at - uPlace.xy) / uPlace.zw, room = vec2(mix(uv.x, 1.0 - uv.x, uMirror), uv.y);
  // The second window opens as a line of light that widens over the wall.
  float mixed = uMix, seam = 0.0;
  if (uOpening > 0.5) {
    float d = abs(room.x - 0.473) - uMix * 0.62;
    mixed = smoothstep(0.03, -0.03, d);
    seam = exp(-abs(d) * 130.0) * smoothstep(0.0, 0.08, uMix) * smoothstep(1.0, 0.7, uMix);
  }
  vec3 c = vec3(0.0);
  float glass = 0.0;
  if (mixed < 0.999) { c += (1.0 - mixed) * lit(uNow, room); glass += (1.0 - mixed) * texture(uNow, vec3(room, 7.0)).r; }
  if (mixed > 0.001) { c += mixed * lit(uNext, room); glass += mixed * texture(uNext, vec3(room, 7.0)).r; }

  vec2 pane = (uv - uWindow.xy) / (uWindow.zw - uWindow.xy);
  vec2 view = mix(vec2(0.03, 0.02), vec2(0.97, 0.98), pane);
  view.x += uLean * 0.022;
  if (glass > 0.002) {
    vec2 bent = uRain > 0.02 ? drops(pane * vec2(1.08, 1.0)) : vec2(0.0);
    vec3 city = textureLod(uCity, view + bent, length(bent) > 0.0 ? 1.0 : 0.0).rgb;
    c += glass * pow(city, vec3(2.2)) * uGlow * (1.0 + length(bent) * 3.0);
  }
  // Light from the glass blooms over the frame.
  vec2 off = max(abs(pane - 0.5) - 0.5, 0.0);
  float exists = uOpening > 0.5 ? smoothstep(0.3, 1.0, uMix) : 1.0;
  c += exists * pow(textureLod(uCity, clamp(view, 0.02, 0.98), 5.0).rgb, vec3(2.2)) * uGlow * 0.07 * exp(-length(off) * 7.0);
  c += seam * vec3(1.0, 0.72, 0.42) * 1.3;

  float grey = dot(c, vec3(0.3, 0.59, 0.11));
  // The colour fades across the wall in the middle, not along a line.
  float life = mix(uLife, uLifeFar, 0.5 * smoothstep(0.76, 1.0, room.x));
  c = mix(vec3(grey) * vec3(0.92, 0.98, 1.08) * 0.5, c, life);
  c = film(c * 2.7);
  result = vec4(c + (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.014, 1.0);
}`;

const NAMES = ["uNow", "uNext", "uCity", "uPlace", "uWindow", "uMirror", "uMix", "uOpening", "uTime", "uRain", "uLean", "uCanvas", "uLife", "uLifeFar", "uLamp", "uLampFar", "uSunAt", "uGlow", "uSky", "uFar", "uSun", "uSunFar"];

// How bright 4 by 5 parts of the room are, from the bottom up, on a computer that draws it well.
const PROOFS = [
  { clock: 0.4, rain: 0, lamp: 0, cells: [105, 86, 74, 145, 135, 127, 174, 162, 152, 82, 55, 41, 105, 87, 77, 151, 117, 112, 135, 141, 137, 111, 97, 83, 119, 103, 95, 192, 207, 216, 188, 204, 214, 144, 133, 121, 102, 92, 90, 135, 152, 171, 146, 159, 173, 122, 114, 106, 105, 89, 78, 124, 110, 99, 129, 116, 103, 119, 105, 92] },
  { clock: 0.95, rain: 1, lamp: 1, cells: [32, 18, 23, 55, 37, 48, 92, 64, 68, 51, 25, 13, 37, 20, 22, 66, 31, 49, 49, 43, 70, 109, 76, 51, 48, 26, 27, 63, 64, 107, 64, 66, 110, 163, 126, 92, 49, 25, 21, 69, 54, 72, 93, 73, 81, 146, 99, 57, 58, 28, 17, 97, 55, 32, 134, 83, 44, 142, 88, 43] },
];

const clamp = (n) => Math.min(1, Math.max(0, n));
export const ease = (n) => clamp(n) ** 2 * (3 - 2 * clamp(n));
const blend = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

/** What the light of the day is like. `clock` counts days, and .5 is noon. */
export function daylight(clock) {
  const part = ((clock % 1) + 1) % 1, up = Math.sin((part - 0.25) * Math.PI * 2);
  return { up, night: 1 - ease((up + 0.22) / 0.42), dusk: ease(1 - Math.abs(up - 0.05) / 0.3), sunAt: Math.min(2.999, Math.max(0, ((part - 0.27) / 0.46) * 3)) };
}

/** The colours one window lets in. */
function lightOf({ air, life, flash = 0 }, { up, night, dusk }) {
  let sky = blend([1.25, 1.36, 1.50], [0.86, 0.92, 1.0], air.cloud);
  sky = blend(sky, [1.05, 0.62, 0.45], dusk * (1 - air.cloud * 0.5));
  sky = blend(sky, [0.06, 0.10, 0.24], night).map((v) => v * (1 - air.rain * 0.25) + flash * 0.9);
  const shine = ease((up - 0.02) / 0.3) * (1 - ease((air.cloud - 0.35) / 0.5)) * life;
  const sun = blend([1.0, 0.50, 0.20], [1.0, 0.84, 0.64], ease((up - 0.1) / 0.7)).map((v) => v * shine);
  return { sky: sky.map((v) => v * (0.35 + 0.65 * life)), sun };
}

/** Where each half of the room lies on a canvas of w by h points. */
export function layout(w, h, only, point = 1) {
  // On a tall screen the halves are stacked. `only` shows just the second half.
  if (only || w < h) {
    const high = only ? h : h / 2, scale = Math.max(w, high * HALF);
    const [rw, rh] = [scale, scale / HALF];
    // In the stay, leave bare wall above each window for the words that hang there.
    const up = only ? (high - rh) * 0.6 : Math.min(0, Math.max((high - rh) * 0.6, 100 * point - WINDOW[1] * rh));
    return [0, 1].map((i) => ({ clip: only ? (i ? [0, 0, w, h] : null) : [0, i * high, w, high], place: [(w - rw) * (i ? 0.52 : 0.48), (only ? 0 : i * high) + up, rw, rh] }));
  }
  const rh = Math.max(h, w / 2 / HALF), rw = rh * HALF, top = (h - rh) * 0.15, middle = Math.round(w / 2);
  return [{ clip: [0, 0, middle, h], place: [w / 2 - rw, top, rw, rh] }, { clip: [middle, 0, w - middle, h], place: [w / 2, top, rw, rh] }];
}

/** Where the windows are now, in CSS points, so that words can sit on the wall around them. */
export function windowsOf(canvas, only) {
  return layout(canvas.clientWidth, canvas.clientHeight, only).map(({ place: [x, y, w, h] }, i) => {
    const [a, b] = i ? [1 - WINDOW[2], 1 - WINDOW[0]] : [WINDOW[0], WINDOW[2]];
    return { left: x + a * w, right: x + b * w, top: y + WINDOW[1] * h, bottom: y + WINDOW[3] * h };
  });
}

/** Prepares a room on a canvas. Returns null where the browser cannot draw it. */
export function createRoom(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const living = createLiving(gl), made = living && createProgram(gl, SHADER, NAMES);
  if (!made) return null;
  const { program, at } = made, phone = matchMedia("(pointer: coarse)").matches;
  let lost = false;
  canvas.addEventListener("webglcontextlost", () => { lost = true; });

  // Each stage of the room is one stack of drawings, and is kept only while it is needed.
  const [W, H] = phone ? [640, 720] : [960, 1080], stacks = new Map();
  function stack(stage) {
    if (!stacks.has(stage)) {
      const name = stage === -1 ? "wall" : stage;
      const one = { ready: false, texture: gl.createTexture() };
      one.loading = (async () => {
        const files = LAYERS.map((layer) => {
          if (stage === -1) return ["far", "sunfar", "lampfar"].includes(layer) ? `wall-${layer}` : null;
          if (layer === "lamp" && stage > 3) return null;
          return layer.endsWith("far") && layer !== "far" ? layer : `${name}-${layer}`;
        });
        const pictures = await Promise.all(files.map((file) => file && image(`/room/${file}.webp`)));
        const pen = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
        pen.canvas.width = W;
        pen.canvas.height = H;
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D_ARRAY, one.texture);
        gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, W, H, LAYERS.length);
        pictures.forEach((picture, i) => {
          pen.fillStyle = "#000";
          pen.fillRect(0, 0, W, H);
          if (picture) pen.drawImage(picture, 0, 0, W, H);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D_ARRAY, one.texture);
          gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, W, H, 1, gl.RGBA, gl.UNSIGNED_BYTE, pen.canvas);
        });
        for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D_ARRAY, key, value);
        one.ready = true;
      })();
      // If a drawing is missing, the room stays as it was.
      one.loading.catch(() => {});
      stacks.set(stage, one);
    }
    return stacks.get(stage);
  }

  const panes = [0, 1].map(() => ({ texture: gl.createTexture(), frame: gl.createFramebuffer(), w: 0, h: 0 }));
  function sizePane(pane, w, h) {
    if (pane.w === w && pane.h === h) return;
    Object.assign(pane, { w, h });
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pane.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, way, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pane.frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pane.texture, 0);
  }

  // Start sharp, and draw fewer points if this device cannot keep up.
  let sharp = Math.min(devicePixelRatio || 1, phone ? 1.5 : 1.5), slow = 0, last = 0;

  /** Draws both halves on a canvas of w by h points. */
  function render(sides, clock, time, w, h, { lean = 0, only = false, point = 1 } = {}) {
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const day = daylight(clock), halves = layout(w, h, only, point), light = sides.map((s) => lightOf(s, day));
    const [x0, y0, x1, y1] = WINDOW;
    gl.disable(gl.SCISSOR_TEST);
    sides.forEach((s, i) => {
      if (!halves[i].clip || !s.city || (s.stage === -1 && !(s.mix > 0))) return;
      const pane = panes[i], [, , rw, rh] = halves[i].place;
      sizePane(pane, Math.min(1100, Math.round((x1 - x0) * rw)), Math.min(1100, Math.round((y1 - y0) * rh)));
      gl.bindFramebuffer(gl.FRAMEBUFFER, pane.frame);
      gl.viewport(0, 0, pane.w, pane.h);
      const how = { time, lean, side: i, fine: !phone && sharp >= 0.8 }, look = { ...s, night: day.night, dusk: day.dusk };
      living.paint(look, pane.w, pane.h, how);
      // A new city slides in like the view from a train.
      if (s.nextCity && s.slide > 0) {
        gl.enable(gl.SCISSOR_TEST);
        gl.scissor(Math.round(pane.w * (1 - ease(s.slide))), 0, pane.w, pane.h);
        living.paint({ ...look, city: s.nextCity }, pane.w, pane.h, how);
        gl.disable(gl.SCISSOR_TEST);
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, pane.texture);
      gl.generateMipmap(gl.TEXTURE_2D);
    });

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(program);
    gl.enable(gl.SCISSOR_TEST);
    sides.forEach((s, i) => {
      const { clip, place } = halves[i], here = stack(s.stage);
      if (!clip || !here.ready) return;
      const next = s.mix > 0 && stack(s.next).ready ? stack(s.next) : here, other = sides[1 - i], blank = (one) => one.stage === -1;
      // A bare wall lets no light in, until its window opens.
      const open = (one) => (blank(one) ? ease((one.mix - 0.3) / 0.7) : 1);
      gl.scissor(clip[0], h - clip[1] - clip[3], clip[2], clip[3]);
      [[gl.TEXTURE_2D_ARRAY, here.texture], [gl.TEXTURE_2D_ARRAY, next.texture], [gl.TEXTURE_2D, panes[i].texture]].forEach(([kind, t], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(kind, t); });
      gl.uniform1i(at.uNow, 0);
      gl.uniform1i(at.uNext, 1);
      gl.uniform1i(at.uCity, 2);
      gl.uniform4f(at.uPlace, ...place);
      gl.uniform4f(at.uWindow, i ? 1 - x1 : x0, y0, i ? 1 - x0 : x1, y1);
      gl.uniform1f(at.uMirror, i);
      gl.uniform1f(at.uMix, next === here ? 0 : s.mix);
      gl.uniform1f(at.uOpening, blank(s) ? 1 : 0);
      gl.uniform1f(at.uTime, time);
      gl.uniform1f(at.uRain, s.air.rain);
      gl.uniform1f(at.uLean, lean);
      gl.uniform1f(at.uCanvas, h);
      gl.uniform1f(at.uLife, s.life);
      gl.uniform1f(at.uLifeFar, w < h ? s.life : other.life);
      gl.uniform1f(at.uLamp, s.lamp);
      gl.uniform1f(at.uLampFar, other.lamp * open(other));
      gl.uniform1f(at.uSunAt, day.sunAt);
      gl.uniform1f(at.uGlow, 1.15 - day.night * 0.15);
      gl.uniform3f(at.uSky, ...light[i].sky);
      gl.uniform3f(at.uFar, ...light[1 - i].sky.map((v) => v * open(other)));
      gl.uniform3f(at.uSun, ...light[i].sun);
      gl.uniform3f(at.uSunFar, ...light[1 - i].sun.map((v) => v * open(other) * (0.87 + 0.16 * day.sunAt)));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
  }

  /**
   * Draws a small room by day and in a rainy night and compares it with what it
   * must look like, because some phones accept these programs but paint them wrong.
   */
  async function check(seen) {
    const city = await living.city({}), [w, h] = [160, 180], points = new Uint8Array(w * h * 4);
    return PROOFS.every(({ clock, rain, lamp, cells }) => {
      const side = { city, nextCity: null, slide: 0, air: { cloud: rain, rain, snow: 0, fog: 0 }, life: 1, flash: 0, lamp, stage: 0, next: 0, mix: 0 };
      render([{ ...side, stage: -1 }, side], clock, 0, w, h, { only: true });
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, points);
      const found = Array(60).fill(0);
      for (let i = 0; i < w * h; i++) {
        const cell = Math.floor((i % w) / 40) + 4 * Math.floor(i / w / 36);
        for (let c = 0; c < 3; c++) found[cell * 3 + c] += points[i * 4 + c] / 1440;
      }
      seen?.(found.map(Math.round));
      return cells.every((v, i) => Math.abs(v - found[i]) < 40) && cells.reduce((sum, v, i) => sum + Math.abs(v - found[i]), 0) / 60 < 14;
    });
  }

  return {
    city: living.city,
    /** Loads a stage of the room. -1 is the bare wall, 0 has everything and 5 only the suitcase. */
    load: (stage) => stack(stage).loading,
    /** Whether a stage can be drawn already. */
    has: (stage) => Boolean(stacks.get(stage)?.ready),
    keep(stages) {
      for (const [stage, one] of stacks) if (!stages.includes(stage) && one.ready) { gl.deleteTexture(one.texture); stacks.delete(stage); }
    },
    windows: (only) => windowsOf(canvas, only),
    check,
    /**
     * Draws one picture. Each side is { city, air, life, flash, lamp, stage, next, mix },
     * and { nextCity, slide } while its view changes.
     * While `mix` runs from 0 to 1, the room changes from `stage` to `next`.
     */
    draw(sides, clock, time, { lean = 0, only = false } = {}) {
      if (lost) return false;
      const wide = canvas.clientWidth, high = canvas.clientHeight;
      if (!wide || !high) return true;
      // Measure real time between pictures, leaving out pauses.
      const now = performance.now(), took = now - last;
      last = now;
      if (took < 400) slow = slow * 0.95 + (took > 27 ? 1 : 0) * 0.05;
      if (slow > 0.6 && sharp > 0.6) { sharp = Math.max(0.6, sharp * 0.8); slow = 0.2; }
      const w = Math.round(wide * sharp), h = Math.round(high * sharp);
      render(sides, clock, time, w, h, { lean, only, point: w / wide });
      return true;
    },
  };
}
