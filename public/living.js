// Draws real city photos as places where time passes: the light turns from day
// to night, windows light up, and rain, snow and fog come and go. The photo is
// always the real one. Each city's scene file says where its sky and windows are
// and how near everything is, which is what lets the weather sit inside it.

const SHADER = `#version 300 es
precision highp float;
out vec4 result;
uniform vec2 uSize;        // the canvas, in units where its height is 1
uniform float uPixel, uTime, uFine;
uniform vec3 uEdge;        // the line between the cities: point x, y and slope
uniform float uTurned;     // 1 when the cities are one above the other
uniform sampler2D uPhotoA, uSceneA, uPhotoB, uSceneB;
uniform vec4 uBoxA, uBoxB; // where each photo lies: x, y, width, height
uniform vec4 uAirA, uAirB; // cloud, rain, snow, fog
uniform vec4 uLifeA, uLifeB; // night, dusk, colour left, evening photo
uniform float uFlashA, uFlashB, uLean;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float clouds(vec2 p) {
  float size = 0.5, sum = 0.0;
  int steps = uFine > 0.5 ? 6 : 4;
  for (int i = 0; i < steps; i++) { sum += size * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; size *= 0.5; }
  return sum;
}
vec3 rgb(float r, float g, float b) { return pow(vec3(r, g, b), vec3(2.2)); }
float grey(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }

vec3 city(sampler2D photo, sampler2D scene, vec4 box, vec2 at, vec4 air, vec4 life, float flash, float side) {
  float cloud = air.x, rain = air.y, snow = air.z, fog = air.w, night = life.x, dusk = life.y, evening = life.w;
  vec2 uv = (at - box.xy) / box.zw;
  // Near things move more than far ones, as they do when you walk.
  float lean = sin(uTime * 0.21 + side * 2.0) * 0.6 + uLean;
  uv.x += lean * 0.016 * (texture(scene, uv).b - 0.3);
  uv.x += lean * 0.004 * (texture(scene, uv).b - 0.3);
  vec3 c = pow(texture(photo, uv).rgb, vec3(2.2)), found = texture(scene, uv).rgb;
  float sky = found.r, window = found.g, near = found.b;
  float down = clamp((at.y - max(box.y, 0.0)) / 0.55, 0.0, 1.0);

  // The sky
  vec2 p = vec2(at.x * 1.3 + side * 7.0 + uTime * 0.02, at.y * 3.2 / (0.55 + at.y));
  float f = clouds(p * 1.7 + uTime * 0.01), g = clouds(p * 3.1 + f * 1.5);
  vec3 clear = mix(rgb(0.20, 0.42, 0.68), rgb(0.70, 0.82, 0.89), pow(down, 1.1));
  clear = mix(clear, vec3(0.85), smoothstep(0.5, 0.95, noise(vec2(at.x * 2.0 + 4.0 + uTime * 0.02, at.y * 9.0 + at.x * 2.0))) * 0.25);
  float bank = smoothstep(0.25, 0.8, f * 0.6 + g * 0.45 + down * 0.15);
  vec3 cover = mix(rgb(0.36, 0.41, 0.47), rgb(0.76, 0.79, 0.81), bank) * mix(1.0, 0.55, rain);
  cover = mix(cover, rgb(0.60, 0.64, 0.68), snow * 0.7);
  vec3 broken = mix(c, mix(clear, vec3(0.86), smoothstep(0.45, 0.7, f * 0.6 + g * 0.4)), evening);
  vec3 air3 = mix(clear, broken, smoothstep(0.02, 0.12, cloud));
  air3 = mix(air3, cover, smoothstep(0.55, 0.95, cloud));
  vec3 low = mix(rgb(0.98, 0.62, 0.38), rgb(0.72, 0.60, 0.60), smoothstep(0.5, 1.0, cloud));
  air3 = mix(air3, mix(air3 * rgb(0.72, 0.66, 0.84), low, down * down), dusk * 0.85);
  vec3 dark = mix(rgb(0.03, 0.06, 0.15), rgb(0.15, 0.19, 0.33), down);
  dark = mix(dark, mix(rgb(0.05, 0.07, 0.13), rgb(0.23, 0.22, 0.27), bank), cloud);
  vec2 star = floor(at * 480.0);
  dark += step(0.9985, hash(star + side)) * (1.0 - cloud) * (1.0 - down) * 0.7;
  dark += flash * vec3(0.30, 0.33, 0.45) * bank;
  air3 = mix(air3, dark, night);

  // The city
  float light = grey(c), fine = noise(uv * vec2(420.0, 300.0));
  vec3 land = c * mix(1.0, 2.6, evening * (1.0 - night));
  land = mix(land, mix(vec3(grey(land)), land, 0.72) * vec3(0.80, 0.86, 0.93) * 0.72, smoothstep(0.4, 1.0, cloud));
  land *= mix(1.0, 0.72, rain);
  land = mix(land, land * rgb(1.12, 0.84, 0.66), dusk * (1.0 - cloud * 0.6));
  float leaves = smoothstep(0.0, 0.05, c.g - max(c.r * 0.95, c.b));
  land = mix(land, rgb(0.80, 0.85, 0.91) * (0.55 + 0.6 * fine), snow * clamp(leaves * 1.5 + smoothstep(0.62, 0.72, fine) * 0.5 * smoothstep(0.2, 0.5, near), 0.0, 0.92));
  if (night > 0.01) {
    vec3 unlit = mix(vec3(light), c, 0.55) * vec3(0.058, 0.086, 0.172) + vec3(0.0012, 0.002, 0.005);
    unlit = mix(unlit, c * 0.7, evening) * (1.0 + flash * 2.5);
    vec2 room = floor(uv * vec2(210.0, 120.0));
    // Windows come on one after another as it gets dark.
    float on = step(hash(room), 0.66 * smoothstep(0.1, 1.0, night)) * (1.0 - evening);
    vec3 lamp = mix(rgb(1.0, 0.66, 0.28), rgb(1.0, 0.90, 0.70), hash(room + 9.0));
    vec3 glow = vec3(0.0), water = vec3(0.0);
    int looks = uFine > 0.5 ? 24 : 10;
    for (int i = 0; i < looks; i++) {
      float a = float(i) * 2.4, r = sqrt((float(i) + 0.5) / float(looks)) * 0.023;
      glow += textureLod(scene, uv + vec2(cos(a), sin(a) * 1.5) * r, 3.0).g * rgb(1.0, 0.62, 0.27);
      float t = (float(i) + 0.7) / float(looks) * 0.27;
      float wave = (hash(vec2(floor(uv.y * 320.0 - uTime * 2.0), float(i))) - 0.5) * 0.004;
      water += textureLod(scene, uv + vec2(wave, -t), 4.0).g * exp(-t * 7.0) * rgb(1.0, 0.63, 0.3);
    }
    glow /= float(looks);
    water *= 2.4 / float(looks);
    unlit += (lamp * window * on * 1.5 + (glow * 0.8 + water * smoothstep(0.36, 0.6, near) * (1.0 - window) * 0.75 * (0.6 + 0.8 * fine)) * (1.0 - evening));
    land = mix(land, unlit, night);
  }

  // Far things fade first in rain, snow and fog.
  vec3 mist = mix(mix(rgb(0.72, 0.78, 0.83), rgb(0.66, 0.70, 0.73), fog), rgb(0.13, 0.16, 0.24), night);
  float haze = (1.0 - smoothstep(0.0, 0.55, near)) * (0.10 + 0.35 * rain + 0.5 * snow);
  haze += fog * mix(0.10, 0.93, smoothstep(0.50, 0.10, near + (f - 0.5) * 0.30));
  land = mix(land, mist, clamp(haze, 0.0, 0.97));
  air3 = mix(air3, mist, clamp(fog * 0.80 + snow * 0.35 * down, 0.0, 1.0));
  vec3 all = mix(land, air3, sky);

  if (rain > 0.01) {
    float drops = 0.0;
    for (int i = 0; i < 4; i++) {
      float s = 1.0 + float(i) * 0.65;
      vec2 r = vec2((at.x + at.y * 0.13) * 32.0 * s, at.y * 4.7 * s - uTime * (5.0 + float(i)));
      float lane = floor(r.x);
      r.y += hash(vec2(lane, float(i))) * 9.0;
      vec2 u = vec2(fract(r.x), fract(r.y));
      float thin = 0.0016 * 32.0 * s;
      drops += step(0.62, hash(vec2(lane, floor(r.y)) + float(i) * 17.0)) * smoothstep(thin, 0.0, abs(u.x - 0.5)) * smoothstep(0.0, 0.25, 1.0 - u.y) * smoothstep(0.0, 0.5, u.y) * (0.55 / s + 0.12);
    }
    all += drops * rain * mix(vec3(0.42, 0.47, 0.52), vec3(0.17, 0.20, 0.27), night);
  }
  if (snow > 0.01) {
    float flakes = 0.0;
    int depths = uFine > 0.5 ? 7 : 5;
    for (int i = 0; i < depths; i++) {
      float s = 1.0 + float(i) * 0.75;
      vec2 r = at * 7.2 * s + vec2(sin(uTime * 0.7 + float(i)) * 0.4 + float(i) * 3.7, -uTime * 1.1);
      vec2 id = floor(r), u = fract(r) - 0.5, o = (vec2(hash(id + 3.0 * s), hash(id + 7.0 * s)) - 0.5) * 0.7;
      float size = mix(0.03, 0.085, hash(id + s));
      flakes += smoothstep(size, size * 0.35, length(u - o)) * (i == 0 ? 0.6 : 0.95);
    }
    all = mix(all, vec3(0.93, 0.95, 0.98) * mix(1.0, 0.45, night), clamp(flakes, 0.0, 1.0) * snow);
  }

  // When the money is gone, so is the colour.
  float left = grey(all);
  all = mix((left * left * 0.4 + left * 0.25) * vec3(0.95, 1.0, 1.06), all, life.z);
  return all;
}

void main() {
  vec2 at = vec2(gl_FragCoord.x, uSize.y / uPixel - gl_FragCoord.y) * uPixel;
  float d = uTurned > 0.5 ? (at.y - uEdge.y) + (at.x - uEdge.x) * uEdge.z : (at.x - uEdge.x) + (at.y - uEdge.y) * uEdge.z;
  bool second = d > 0.0;
  vec3 c = second ? city(uPhotoB, uSceneB, uBoxB, at, uAirB, uLifeB, uFlashB, 1.0) : city(uPhotoA, uSceneA, uBoxA, at, uAirA, uLifeA, uFlashA, 0.0);
  float night = second ? uLifeB.x : uLifeA.x;
  vec3 film = c * 1.12;
  film = clamp(film * (2.51 * film + 0.03) / (film * (2.43 * film + 0.59) + 0.14), 0.0, 1.0);
  c = pow(mix(min(c, 1.0), film, night), vec3(1.0 / 2.2));
  c = mix(c, vec3(1.0), smoothstep(uPixel * 1.2 + 0.0022, 0.0022, abs(d)));
  result = vec4(c + (hash(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.016, 1.0);
}`;

const NAMES = ["uSize", "uPixel", "uTime", "uFine", "uEdge", "uTurned", "uBoxA", "uBoxB", "uAirA", "uAirB", "uLifeA", "uLifeB", "uFlashA", "uFlashB", "uLean", "uPhotoA", "uSceneA", "uPhotoB", "uSceneB"];

const image = (url) => new Promise((done, failed) => {
  const node = new Image();
  node.onload = () => done(node);
  node.onerror = failed;
  node.src = url;
});

/** For a city without a photo: an empty horizon, so the weather still has somewhere to be. */
function horizon() {
  const [photo, scene] = [0, 1].map(() => Object.assign(document.createElement("canvas"), { width: 900, height: 600 }));
  const [a, b] = [photo.getContext("2d"), scene.getContext("2d")];
  a.fillStyle = "#8fb2c4"; a.fillRect(0, 0, 900, 600);
  b.fillStyle = "#f00"; b.fillRect(0, 0, 900, 600);
  for (const [y, colour, near] of [[390, "#8296a0", 30], [440, "#647c80", 80], [510, "#4b6262", 150]]) {
    for (const [pen, fill] of [[a, colour], [b, `rgb(0 0 ${near})`]]) {
      pen.fillStyle = fill;
      pen.beginPath();
      pen.moveTo(0, 600);
      for (let x = 0; x <= 900; x += 10) pen.lineTo(x, y + Math.sin(x * 0.008 + y) * 18 + Math.sin(x * 0.021 + y * 2) * 7);
      pen.lineTo(900, 600);
      pen.fill();
    }
  }
  return [photo, scene];
}

/**
 * Starts drawing on a canvas. Returns null where the browser cannot do it, and
 * the page then keeps its plain photos.
 */
export function createLiving(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }"], [gl.FRAGMENT_SHADER, SHADER]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.error(gl.getProgramInfoLog(program), ...gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s)));
    return null;
  }
  gl.useProgram(program);
  const at = Object.fromEntries(NAMES.map((name) => [name, gl.getUniformLocation(program, name)]));
  ["uPhotoA", "uSceneA", "uPhotoB", "uSceneB"].forEach((name, i) => gl.uniform1i(at[name], i));

  const known = new Map();
  function texture(source) {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const way of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, way, gl.MIRRORED_REPEAT);
    return t;
  }

  // Start sharp, and draw fewer points if this device cannot keep up.
  let sharp = Math.min(devicePixelRatio || 1, 1.5), slow = 0, last = 0, lost = false;
  const phone = matchMedia("(pointer: coarse)").matches;
  if (phone) sharp = Math.min(sharp, 1.25);
  canvas.addEventListener("webglcontextlost", () => { lost = true; });

  return {
    /** Loads a city's photo and scene. Cities without a photo get an empty horizon. */
    async city({ id, credit }) {
      const key = credit ? id : "";
      if (!known.has(key)) {
        known.set(key, (async () => {
          const [photo, scene] = credit ? await Promise.all([image(`/photos/${id}.jpg`), image(`/scenes/${id}.jpg`)]) : horizon();
          return { photo: texture(photo), scene: texture(scene), shape: photo.width / photo.height, focus: credit?.focus ?? 0.5, evening: credit?.evening ? 1 : 0 };
        })());
        known.get(key).catch(() => known.delete(key));
      }
      return known.get(key);
    },
    /**
     * Draws one picture. `edge` is { x, y, slope, turned } and each side is
     * { city, box: [x, y, width, height], air, night, dusk, life, flash }, all
     * measured in heights of the canvas. The photo covers its box.
     */
    draw(sides, edge, time, lean = 0, zoom = 1) {
      if (lost) return false;
      const wide = canvas.clientWidth, high = canvas.clientHeight;
      if (!wide || !high) return true;
      // Measure real time between pictures, leaving out pauses.
      const now = performance.now(), took = now - last;
      last = now;
      if (took < 400) slow = slow * 0.95 + (took > 27 ? 1 : 0) * 0.05;
      if (slow > 0.6 && sharp > 0.5) { sharp = Math.max(0.5, sharp * 0.8); slow = 0.2; }
      const w = Math.round(wide * sharp), h = Math.round(high * sharp);
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(at.uSize, w / h, 1);
      gl.uniform1f(at.uPixel, 1 / h);
      gl.uniform1f(at.uTime, time);
      gl.uniform1f(at.uFine, phone || sharp < 0.8 ? 0 : 1);
      gl.uniform1f(at.uLean, lean);
      gl.uniform3f(at.uEdge, edge.x, edge.y, edge.slope);
      gl.uniform1f(at.uTurned, edge.turned ? 1 : 0);
      sides.forEach(({ city, box: [x, y, bw, bh], air, night, dusk, life, flash = 0 }, i) => {
        const letter = "AB"[i];
        [city.photo, city.scene].forEach((t, k) => { gl.activeTexture(gl.TEXTURE0 + i * 2 + k); gl.bindTexture(gl.TEXTURE_2D, t); });
        // Cover the box, keep the landmark in it, and leave a margin for the movement.
        const height = Math.max(bh, (bw * 1.05) / city.shape) * zoom, width = height * city.shape;
        const left = Math.min(x - 0.012, Math.max(x + bw - width + 0.012, x + bw * 0.6 - width * city.focus));
        gl.uniform4f(at[`uBox${letter}`], left, y + (bh - height) * 0.45, width, height);
        gl.uniform4f(at[`uAir${letter}`], air.cloud, air.rain, air.snow, air.fog);
        gl.uniform4f(at[`uLife${letter}`], night, dusk, life, city.evening);
        gl.uniform1f(at[`uFlash${letter}`], flash);
      });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
  };
}
