// Everything in the miniature world is modelled here from simple shapes:
// the traveller, the buildings, the trees, the Earth and the two city planets.
import * as THREE from "/vendor/three.module.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const color = (hex) => new THREE.Color(hex);

/** Repeatable random numbers, so a city always looks the same. */
export function randomFrom(text) {
  let n = 7;
  for (const c of String(text)) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** What a place shares with everything standing on it: night, snow, and how much money is left. */
export const newMood = () => ({ uNight: { value: 0 }, uSnow: { value: 0 }, uLife: { value: 1 } });

/** A matt material that lights its windows at night, takes snow, and loses its colour as the money goes. */
export function material(mood, options = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, ...options });
  const windows = Boolean(options.vertexColors);
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, mood);
    if (windows) {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec3 pane;\nvarying vec3 vPane;\nvarying float vTop;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPane = pane;\nvTop = dot(normalize(position), normal);");
    }
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform float uNight, uSnow, uLife;
        ${windows ? "varying vec3 vPane; varying float vTop;" : ""}
        float roll(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float glass = 0.0, lit = 0.0;
        ${windows ? `if (vPane.z > 0.0) {
          vec2 cell = fract(vPane.xy);
          glass = step(0.26, cell.x) * step(cell.x, 0.74) * step(0.24, cell.y) * step(cell.y, 0.78);
          float seed = roll(floor(vPane.xy) + vPane.z);
          // Fewer windows are lit as the money runs out.
          lit = step(seed, 0.08 + 0.62 * uLife);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.25, 0.32), glass * 0.85);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.96, 1.0), uSnow * smoothstep(0.45, 0.8, vTop));` : ""}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1.0, 0.68, 0.28) * 1.7 * glass * lit * uNight;`)
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>
        gl_FragColor.rgb = mix(vec3(dot(gl_FragColor.rgb, vec3(0.3, 0.59, 0.11))) * 0.85, gl_FragColor.rgb, uLife);`);
  };
  m.customProgramCacheKey = () => `mood${windows}`;
  return m;
}

/** Joins many small shapes into one mesh, which keeps phones fast. */
class Builder {
  positions = []; normals = []; colors = []; panes = []; index = [];

  add(geometry, matrix, tint, pane) {
    const g = geometry, start = this.positions.length / 3;
    const p = g.attributes.position, n = g.attributes.normal, turn = new THREE.Matrix3().getNormalMatrix(matrix), v = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.positions.push(v.x, v.y, v.z);
      v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize();
      this.normals.push(v.x, v.y, v.z);
      this.colors.push(tint.r, tint.g, tint.b);
      this.panes.push(...(pane ? pane(i, g.attributes.uv.getX(i), g.attributes.uv.getY(i)) : [0, 0, 0]));
    }
    const order = g.index ? g.index.array : Array.from({ length: p.count }, (_, i) => i);
    for (const i of order) this.index.push(start + i);
  }

  mesh(mood, shadows) {
    const g = new THREE.BufferGeometry();
    for (const [name, list] of [["position", this.positions], ["normal", this.normals], ["color", this.colors], ["pane", this.panes]])
      g.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
    g.setIndex(this.index);
    const mesh = new THREE.Mesh(g, material(mood, { vertexColors: true }));
    mesh.castShadow = mesh.receiveShadow = shadows;
    return mesh;
  }
}

const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const ROOF = (() => { // A pitched roof, one unit in each direction.
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  return new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5);
})();
const HIP = new THREE.ConeGeometry(0.72, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0);
const BLOB = new THREE.IcosahedronGeometry(1, 2);
const PINE = new THREE.ConeGeometry(0.5, 1, 9).translate(0, 0.5, 0);
const TRUNK = new THREE.CylinderGeometry(0.5, 0.7, 1, 7).translate(0, 0.5, 0);
const DOME = new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);

/** Where something stands on a ball: turned so that "up" points away from its middle. */
export function standing(dir, height, spin = 0) {
  const turn = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
  turn.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), spin));
  return new THREE.Matrix4().compose(dir.clone().multiplyScalar(height), turn, V(1, 1, 1));
}
const part = (base, x, y, z, w, h, d, turn = 0) => base.clone()
  .multiply(new THREE.Matrix4().makeTranslation(x, y, z))
  .multiply(new THREE.Matrix4().makeRotationY(turn))
  .multiply(new THREE.Matrix4().makeScale(w, h, d));

function building(b, base, { w, d, h, wall, roof, style, seed, pane = 0.19 }) {
  const walls = (w, h, d) => (i, u, v) => {
    const face = Math.floor(i / 4);
    if (face === 2 || face === 3) return [0, 0, 0];
    const across = Math.max(1, Math.round((face < 2 ? d : w) / pane));
    return [u * across, v * Math.max(1, Math.round(h / (pane * 1.25))), 1 + seed];
  };
  const block = (x, y, z, w, h, d, tint) => b.add(BOX, part(base, x, y, z, w, h, d), tint, walls(w, h, d));
  const trim = wall.clone().lerp(color("#ffffff"), 0.35);
  if (style === "tower") {
    block(0, 0, 0, w, h * 0.72, d, wall);
    block(0, h * 0.72, 0, w * 0.72, h * 0.28, d * 0.72, trim);
    b.add(BOX, part(base, 0, h, 0, w * 0.06, h * 0.16, w * 0.06), roof);
    return;
  }
  block(0, 0, 0, w, h, d, wall);
  b.add(BOX, part(base, 0, h, 0, w * 1.08, 0.05, d * 1.08), trim);
  if (style === "pitched") b.add(ROOF, part(base, 0, h + 0.05, 0, d * 1.12, w * 0.55, w * 1.08, Math.PI / 2), roof);
  else if (style === "hip") b.add(HIP, part(base, 0, h + 0.05, 0, w * 1.08, w * 0.5, d * 1.08), roof);
  else if (style === "dome") b.add(DOME, part(base, 0, h + 0.05, 0, w * 0.8, w * 0.8, w * 0.8), roof);
  else b.add(BOX, part(base, w * 0.18, h + 0.05, 0, w * 0.35, 0.16, d * 0.4), roof);
  if (style === "pitched" || style === "hip") b.add(BOX, part(base, w * 0.26, h, d * 0.1, 0.09, w * 0.6, 0.09), trim);
}

function tree(b, base, size, kind, tint) {
  const bark = color("#6b4a35");
  if (kind === "pine") {
    b.add(TRUNK, part(base, 0, 0, 0, 0.1 * size, 0.3 * size, 0.1 * size), bark);
    for (let i = 0; i < 3; i++) b.add(PINE, part(base, 0, (0.22 + i * 0.3) * size, 0, (0.95 - i * 0.24) * size, 0.55 * size, (0.95 - i * 0.24) * size), tint.clone().offsetHSL(0, 0, i * 0.03));
  } else if (kind === "palm") {
    b.add(TRUNK, part(base, 0, 0, 0, 0.09 * size, 1.25 * size, 0.09 * size), bark.clone().offsetHSL(0, 0, 0.12));
    for (let i = 0; i < 7; i++) {
      const leaf = part(base, 0, 1.25 * size, 0, 1, 1, 1, (i / 7) * Math.PI * 2)
        .multiply(new THREE.Matrix4().makeRotationZ(-0.32)).multiply(new THREE.Matrix4().makeTranslation(0.32 * size, 0, 0))
        .multiply(new THREE.Matrix4().makeScale(0.36 * size, 0.035 * size, 0.1 * size));
      b.add(BLOB, leaf, tint);
    }
  } else {
    b.add(TRUNK, part(base, 0, 0, 0, 0.1 * size, 0.5 * size, 0.1 * size), bark);
    for (const [x, y, z, s] of [[0, 0.75, 0, 0.36], [0.2, 0.62, 0.08, 0.26], [-0.2, 0.64, -0.06, 0.28]])
      b.add(BLOB, part(base, x * size, y * size, z * size, s * size, s * size, s * size), tint.clone().offsetHSL(0, 0, x * 0.1));
  }
}

/** A soft cloud, seven puffs with flat bottoms. */
const CLOUD = (() => {
  const b = new Builder();
  for (const [x, y, z, s] of [[0, 0.1, 0, 0.62], [0.62, 0, 0.1, 0.46], [-0.62, 0, 0, 0.5], [0.28, 0.28, -0.12, 0.44], [-0.28, 0.22, 0.16, 0.4], [1.02, -0.06, 0, 0.28], [-1.05, -0.05, 0.06, 0.3]])
    b.add(BLOB, new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(s, s * 0.78, s)), color("#ffffff"));
  return b;
})();
export function cloud(mood) {
  const mesh = CLOUD.mesh(mood, false);
  mesh.material.transparent = true;
  return mesh;
}

/** The traveller: about two units tall, standing on y = 0 and facing +x. */
export function traveller(mood) {
  const body = new THREE.Group(), root = new THREE.Group();
  const paint = (hex, more) => material(mood, { color: hex, ...more });
  const red = paint("#d3122e"), darkRed = paint("#9c0c20"), skin = paint("#8a5637"), ink = paint("#241a1e"), felt = paint("#33262c");
  const cream = paint("#f6ead6"), leather = paint("#c98a3b", { roughness: 0.55 }), blue = paint("#2b4a63");
  const add = (parent, geometry, m, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(geometry, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const lathe = (points) => new THREE.LatheGeometry(points.map(([r, y]) => new THREE.Vector2(r, y)), 28);

  add(body, lathe([[0, 0.5], [0.4, 0.5], [0.41, 0.54], [0.35, 0.8], [0.29, 1.05], [0.27, 1.2], [0.2, 1.31], [0.1, 1.35], [0, 1.35]]), red);
  add(body, lathe([[0.36, 0.76], [0.375, 0.76], [0.36, 0.84], [0.345, 0.84]]), darkRed);
  for (const y of [0.68, 0.92, 1.1]) add(body, new THREE.SphereGeometry(0.026, 10, 8), cream, 0.375 - (y - 0.68) * 0.22, y, 0);
  add(body, new THREE.TorusGeometry(0.13, 0.062, 10, 24).rotateX(Math.PI / 2), cream, 0, 1.36, 0);
  const tail = new THREE.Group();
  tail.position.set(-0.12, 1.36, 0.05);
  add(tail, new THREE.BoxGeometry(0.42, 0.03, 0.12), cream, -0.2, 0, 0);
  body.add(tail);

  const head = new THREE.Group();
  head.position.y = 1.58;
  add(head, new THREE.SphereGeometry(0.19, 28, 22), skin);
  add(head, new THREE.SphereGeometry(0.2, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55).rotateZ(0.5), ink, -0.012, 0.01, 0);
  add(head, new THREE.SphereGeometry(0.032, 10, 8), skin, 0.195, -0.02, 0);
  for (const z of [-0.075, 0.075]) add(head, new THREE.SphereGeometry(0.02, 10, 8), ink, 0.176, 0.035, z);
  add(head, lathe([[0, 0.12], [0.33, 0.1], [0.345, 0.115], [0.2, 0.14], [0.19, 0.29], [0.15, 0.33], [0, 0.31]]), felt).rotation.z = 0.08;
  add(head, lathe([[0.2, 0.135], [0.208, 0.135], [0.203, 0.185], [0.193, 0.185]]), red).rotation.z = 0.08;
  body.add(head);

  const legs = [-0.12, 0.12].map((z) => {
    const leg = new THREE.Group();
    leg.position.set(0, 0.6, z);
    add(leg, new THREE.CapsuleGeometry(0.085, 0.38, 6, 14), blue, 0, -0.26, 0);
    add(leg, new THREE.SphereGeometry(0.11, 16, 12).scale(1.5, 0.75, 0.9), ink, 0.055, -0.52, 0);
    body.add(leg);
    return leg;
  });
  const arms = [-0.27, 0.27].map((z) => {
    const arm = new THREE.Group();
    arm.position.set(0, 1.2, z);
    add(arm, new THREE.CapsuleGeometry(0.075, 0.36, 6, 14), red, 0, -0.22, 0);
    add(arm, new THREE.SphereGeometry(0.07, 14, 12), skin, 0, -0.48, 0);
    body.add(arm);
    return arm;
  });
  const bag = new THREE.Group();
  add(bag, new THREE.BoxGeometry(0.62, 0.44, 0.2), leather, 0, -0.3, 0);
  for (const x of [-0.17, 0.17]) add(bag, new THREE.BoxGeometry(0.055, 0.455, 0.215), darkRed, x, -0.3, 0);
  add(bag, new THREE.TorusGeometry(0.08, 0.018, 8, 16, Math.PI), ink, 0, -0.08, 0);
  bag.position.set(0, -0.44, -0.03);
  arms[0].add(bag);

  const umbrella = new THREE.Group();
  const cover = new THREE.SphereGeometry(0.82, 10, 6, 0, Math.PI * 2, 0, 1.05).scale(1, 0.72, 1);
  add(umbrella, cover, paint("#ffc93d", { side: THREE.DoubleSide, flatShading: true }), 0, 0.5, 0);
  add(umbrella, new THREE.CylinderGeometry(0.014, 0.014, 1.15, 8), ink, 0, 0.42, 0);
  umbrella.position.set(0.05, -0.46, 0);
  umbrella.scale.setScalar(0.001);
  arms[1].add(umbrella);
  root.add(body);

  let open = 0, sit = 0;
  return {
    root, body, bag,
    /** `step` is how far through a stride, `effort` from 0 (still) to 1, `wet` opens the umbrella. */
    pose({ step = 0, effort = 0, wet = false, sitting = false, flying = 0, time = 0, dt = 0 }) {
      open += ((wet && !sitting ? 1 : 0) - open) * Math.min(1, dt * 6);
      sit += ((sitting ? 1 : 0) - sit) * Math.min(1, dt * 3);
      const swing = Math.sin(step) * 0.62 * effort;
      legs[0].rotation.z = swing * (1 - sit) + sit * 1.45 + flying * -0.5;
      legs[1].rotation.z = -swing * (1 - sit) + sit * 1.45 + flying * -0.9;
      body.position.y = Math.abs(Math.cos(step)) * 0.06 * effort - sit * 0.32;
      body.rotation.z = -0.05 * effort - sit * 0.12;
      head.rotation.z = -0.35 * sit + Math.sin(time * 1.4) * 0.03;
      arms[1].rotation.z = -swing * 0.8 * (1 - open) + open * 1.35 + sit * 0.7 + flying * 2.5;
      arms[0].rotation.z = swing * 0.35 + sit * 0.35 - flying * 0.3;
      umbrella.rotation.z = -arms[1].rotation.z - body.rotation.z;
      umbrella.scale.setScalar(Math.max(0.001, open));
      bag.rotation.z = -arms[0].rotation.z * 0.8;
      tail.rotation.z = 0.5 - 0.5 * Math.max(effort, flying) + Math.sin(time * 7) * 0.12 + sit * 0.7;
      tail.rotation.y = Math.sin(time * 5) * 0.2;
    },
  };
}

/** The main colours in a photo, brightest and strongest first. Each miniature city is painted with its own. */
export async function coloursOf(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 48; canvas.height = 32;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.drawImage(image, 0, 0, 48, 32);
  const { data } = pen.getImageData(0, 10, 48, 22); // Skip the sky.
  const groups = new Map();
  for (let i = 0; i < data.length; i += 4) {
    const key = `${data[i] >> 5},${data[i + 1] >> 5},${data[i + 2] >> 5}`;
    const g = groups.get(key) ?? [0, 0, 0, 0];
    for (let c = 0; c < 3; c++) g[c] += data[i + c];
    g[3]++;
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b[3] - a[3]).slice(0, 18)
    .map(([r, g, b, n]) => new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace));
}

const WALLS = ["#f2c9a1", "#e98f6f", "#f5e2bd", "#dd6a55", "#8fb7c4", "#f0b27f"].map(color);
const hsl = (c) => c.getHSL({}, THREE.SRGBColorSpace);

/** The photo's colours, lifted until they work as painted walls and roofs. */
function paints(found) {
  const strong = (found ?? []).filter((c) => hsl(c).s > 0.16 && hsl(c).l > 0.12);
  if (strong.length < 3) return { walls: WALLS, roofs: ["#b5452f", "#8f3a2c", "#4d5b68"].map(color) };
  const lift = (c, s, l) => new THREE.Color().setHSL(hsl(c).h, Math.min(0.72, hsl(c).s * s), Math.min(0.82, Math.max(l, hsl(c).l)), THREE.SRGBColorSpace);
  const walls = strong.slice(0, 7).map((c, i) => lift(c, 1.25, 0.56 + (i % 3) * 0.1));
  // Every city also gets some warm plaster, so a photo taken at night does not paint it all blue.
  walls.push(...WALLS.slice(0, 4), color("#f7ecdb"), color("#fff8ee"));
  const roofs = [...strong].sort((a, b) => hsl(b).s - hsl(a).s).slice(0, 3)
    .map((c) => new THREE.Color().setHSL(hsl(c).h, Math.min(0.75, hsl(c).s * 1.3), Math.min(0.46, Math.max(0.3, hsl(c).l)), THREE.SRGBColorSpace));
  return { walls, roofs };
}

export const PLANET = 6;
const EUROPE = /Portugal|Spain|France|Germany|Italy|Austria|Switzerland|Czech|Estonia|Denmark|Sweden|Norway|Finland|Ireland|United Kingdom|Netherlands|Belgium|Poland|Hungary|Greece|Croatia|Slov|Latvia|Lithuania|Romania|Bulgaria/;

/** A small planet for one city. It is a miniature, not a map: its size follows the city's population. */
export function cityPlanet({ name, country, lat, population, colours }, mood, lite) {
  const random = randomFrom(name), pick = (list) => list[Math.floor(random() * list.length)];
  const { walls, roofs } = paints(colours);
  const group = new THREE.Group(), b = new Builder();
  const warm = Math.abs(lat) < 27, cold = Math.abs(lat) > 46;
  const grass = color(warm ? "#8fae4c" : cold ? "#6f9a5c" : "#84a855");
  const size = Math.min(1, Math.max(0, Math.log10(population / 40_000) / 2.4)); // 0 for a village, 1 for ten million.

  const ground = new THREE.IcosahedronGeometry(PLANET, lite ? 14 : 28);
  const g = new Builder();
  g.add(ground, new THREE.Matrix4(), grass);
  const p = ground.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const n = Math.sin(p.getX(i) * 1.7) * Math.sin(p.getY(i) * 1.3 + 2) * Math.sin(p.getZ(i) * 1.9 + 1);
    const c = grass.clone().offsetHSL(n * 0.03, 0, n * 0.06);
    g.colors.splice(i * 3, 3, c.r, c.g, c.b);
  }
  const earth = g.mesh(mood, true);
  earth.castShadow = false;
  group.add(earth);

  const at = (along, side) => V(Math.sin(along) * Math.cos(side), Math.cos(along) * Math.cos(side), Math.sin(side));
  const facing = (along, side, height, spin = 0) => {
    const up = at(along, side), x = V(Math.cos(along), -Math.sin(along), 0), z = V().crossVectors(x, up);
    return new THREE.Matrix4().makeBasis(x, up, z).setPosition(up.multiplyScalar(height)).multiply(new THREE.Matrix4().makeRotationY(spin));
  };

  // The road all the way round, with stones along both edges.
  const road = new Builder();
  road.add(new THREE.CylinderGeometry(PLANET + 0.02, PLANET + 0.02, 1.15, 160, 1, true).rotateX(Math.PI / 2), new THREE.Matrix4(), color("#d9c6a8"));
  for (let i = 0; i < 180; i++) for (const side of [-0.1, 0.1])
    road.add(BOX, part(facing((i / 180) * Math.PI * 2, side, PLANET - 0.02), 0, 0, 0, 0.17, 0.09, 0.09), color(i % 2 ? "#f4e9d6" : "#e4d3b8"));
  const way = road.mesh(mood, true);
  way.castShadow = false;
  group.add(way);

  const tall = country.match(EUROPE) ? 0.35 : 1;
  const rows = [[-0.23, 0.9, 1], [-0.42, 1.35, 1.1], [-0.63, 1.9, 1.2], [-0.86, 2.2, 1.3], [0.46, 0.6, 0.85], [0.68, 0.7, 0.9]];
  for (const [side, height, width] of rows) {
    const around = Math.cos(side) * PLANET * Math.PI * 2;
    for (let along = random() * 0.1; along < Math.PI * 2 - 0.08;) {
      const w = (0.62 + random() * 0.4) * width, turn = w / around * Math.PI * 2;
      const gap = random() > 0.5 + size * 0.38;
      if (!gap) {
        const skyscraper = side < -0.35 && random() < size * tall * 0.75;
        const h = skyscraper ? height * (1.1 + random() * 1.2) : height * (0.6 + random() * 0.45) * (0.8 + size * 0.35);
        const style = skyscraper ? "tower" : tall < 1 ? pick(["pitched", "pitched", "hip"]) : pick(["flat", "flat", "hip", warm ? "dome" : "pitched"]);
        building(b, facing(along + turn / 2, side + (random() - 0.5) * 0.04, PLANET - 0.06), { w: w * 0.94, d: 0.62 + random() * 0.3, h, wall: pick(walls), roof: pick(roofs), style, seed: random() * 50 });
      } else {
        const kind = warm ? pick(["palm", "round"]) : cold ? pick(["pine", "pine", "round"]) : pick(["round", "round", "pine"]);
        for (const shift of [0.25, 0.7]) tree(b, facing(along + turn * shift, side + (random() - 0.5) * 0.1, PLANET - 0.03, random() * 6), side > 0 ? 0.5 + random() * 0.35 : 0.75 + random() * 0.5, kind, grass.clone().offsetHSL((random() - 0.5) * 0.05, 0.08, -0.13 + random() * 0.06));
      }
      along += turn * 1.04;
    }
  }
  // Low bushes in front of the road, and the rest of the ball.
  for (let i = 0; i < (lite ? 60 : 150); i++) {
    const side = i % 3 ? 0.2 + random() * 0.18 : -0.95 - random() * 0.4;
    const s = 0.12 + random() * 0.16, base = facing(random() * Math.PI * 2, side, PLANET);
    b.add(BLOB, part(base, 0, s * 0.5, 0, s, s * 0.8, s), grass.clone().offsetHSL((random() - 0.5) * 0.08, 0.05, -0.1 + random() * 0.08));
  }
  // Lamps beside the road.
  const bulbs = [], iron = color("#2e2a33");
  for (let i = 0; i < 18; i++) {
    const base = facing((i / 18) * Math.PI * 2 + 0.17, -0.125, PLANET);
    b.add(TRUNK, part(base, 0, 0, 0, 0.05, 1.2, 0.05), iron);
    b.add(BLOB, part(base, 0, 1.24, 0, 0.09, 0.11, 0.09), color("#fff2cf"));
    bulbs.push(V(0, 1.24, 0).applyMatrix4(base));
  }
  group.add(b.mesh(mood, true));
  const glow = new THREE.Points(new THREE.BufferGeometry().setFromPoints(bulbs), glowing(mood, "#ffc56b", 95));
  group.add(glow);
  return group;
}

/** Soft round lights that come on at night. */
export function glowing(mood, tint, size) {
  return new THREE.ShaderMaterial({
    uniforms: { ...mood, uTint: { value: color(tint) }, uSize: { value: size } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: "uniform float uSize; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = uSize * 10.0 / -p.z; }",
    fragmentShader: "uniform vec3 uTint; uniform float uNight, uLife; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.2); gl_FragColor = vec4(uTint * a * uNight * (0.15 + 0.85 * uLife), a * uNight); }",
  });
}

export const GLOBE = 10;
export const onGlobe = (lat, lng) => {
  const a = (lat * Math.PI) / 180, o = (lng * Math.PI) / 180;
  return V(Math.cos(a) * Math.sin(o), Math.sin(a), Math.cos(a) * Math.cos(o));
};

/** Turns the packed country outlines into lists of [longitude, latitude]. */
function outlines({ transform: { scale, translate }, arcs, objects }) {
  const lines = arcs.map((arc) => {
    let x = 0, y = 0;
    return arc.map(([dx, dy]) => [(x += dx) * scale[0] + translate[0], (y += dy) * scale[1] + translate[1]]);
  });
  const ring = (ids) => {
    const line = ids.flatMap((i) => (i < 0 ? [...lines[~i]].reverse() : lines[i])).map((p) => [...p]);
    // Where a coast crosses the date line, carry on past 180 degrees instead of jumping back.
    for (let i = 1; i < line.length; i++) line[i][0] -= Math.round((line[i][0] - line[i - 1][0]) / 360) * 360;
    // Antarctica goes all the way round, so close it through the pole.
    const [first, last] = [line[0], line.at(-1)];
    if (Math.abs(last[0] - first[0]) > 180) line.push([last[0], -90], [first[0], -90]);
    return line;
  };
  return objects.land.geometries.flatMap((g) => (g.type === "Polygon" ? [g.arcs] : g.arcs)).map((polygon) => polygon.map(ring));
}

/** The whole Earth in miniature: real coastlines, raised land, small trees and towns. */
export function earth(land, places, mood, lite) {
  const w = lite ? 1024 : 2048, h = w / 2, group = new THREE.Group(), random = randomFrom("earth");
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  pen.fillStyle = "#000";
  pen.fillRect(0, 0, w, h);
  pen.fillStyle = "#fff";
  for (const polygon of outlines(land)) for (const shift of [-w, 0, w]) {
    pen.beginPath();
    for (const line of polygon) {
      line.forEach(([x, y], i) => pen[i ? "lineTo" : "moveTo"](((x + 180) / 360) * w + shift, ((90 - y) / 180) * h));
      pen.closePath();
    }
    pen.fill("evenodd");
  }
  const mask = pen.getImageData(0, 0, w, h).data;
  const isLand = (lat, lng) => mask[(Math.min(h - 1, Math.floor(((90 - lat) / 180) * h)) * w + (Math.floor(((lng + 540) % 360) / 360 * w) % w)) * 4] > 127;

  // Paint the land by latitude: ice, forest, dry belt, tropics.
  const paint = pen.createImageData(w, h);
  const bands = [[0, "#4f9a4b"], [12, "#7aa84a"], [20, "#d8b26a"], [31, "#d2ab66"], [38, "#93ab56"], [52, "#5f9455"], [64, "#7e9c78"], [72, "#eef3f4"], [90, "#ffffff"]].map(([lat, c]) => [lat, color(c).convertLinearToSRGB()]);
  const sea = [color("#0d5d80").convertLinearToSRGB(), color("#2fa0b4").convertLinearToSRGB()];
  for (let y = 0; y < h; y++) {
    const lat = Math.abs(90 - (y / h) * 180);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4, wave = Math.sin(x * 0.031) * Math.sin(y * 0.043 + x * 0.011) * 5 + Math.sin(x * 0.12 + y * 0.09) * 1.2;
      let c;
      if (mask[i] > 127) {
        const l = Math.min(89, Math.max(0, lat + wave)), k = bands.findIndex(([edge]) => edge > l);
        const [a, from] = bands[k - 1], [z, to] = bands[k];
        c = from.clone().lerp(to, (l - a) / (z - a));
      } else {
        // Shallow water near the coast.
        let near = 0;
        for (const [dx, dy] of [[9, 0], [-9, 0], [0, 9], [0, -9], [5, 5], [-5, -5]]) near += mask[(((y + dy + h) % h) * w + ((x + dx + w) % w)) * 4] > 127 ? 1 : 0;
        c = sea[0].clone().lerp(sea[1], near / 7 + wave * 0.012);
      }
      paint.data[i] = c.r * 255; paint.data[i + 1] = c.g * 255; paint.data[i + 2] = c.b * 255; paint.data[i + 3] = 255;
    }
  }
  pen.putImageData(paint, 0, 0);
  const skin = new THREE.CanvasTexture(canvas);
  skin.colorSpace = THREE.SRGBColorSpace;
  skin.anisotropy = 8;

  const ball = new THREE.SphereGeometry(GLOBE, lite ? 160 : 360, lite ? 80 : 180), p = ball.attributes.position, uv = ball.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const lng = uv.getX(i) * 360 - 180, lat = uv.getY(i) * 180 - 90;
    const v = onGlobe(lat, lng).multiplyScalar(isLand(lat, lng) ? GLOBE + 0.09 : GLOBE);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  ball.computeVertexNormals();
  const globe = new THREE.Mesh(ball, material(mood, { map: skin, roughness: 0.62 }));
  globe.receiveShadow = true;
  group.add(globe);

  const b = new Builder(), lights = [];
  for (let i = 0; i < (lite ? 500 : 1500); i++) {
    const lat = Math.asin(random() * 1.86 - 0.93) * 57.3, lng = random() * 360 - 180, dry = Math.abs(lat) > 17 && Math.abs(lat) < 34;
    if (!isLand(lat, lng) || (dry && random() > 0.12) || lat < -60) continue;
    const base = standing(onGlobe(lat, lng), GLOBE + 0.07, random() * 6);
    tree(b, base, 0.2 + random() * 0.16, Math.abs(lat) < 24 ? "palm" : Math.abs(lat) > 46 ? "pine" : "round", color("#3f7d45").offsetHSL((random() - 0.5) * 0.06, 0, (random() - 0.5) * 0.08));
  }
  for (const { lat, lng, name } of places) {
    const r = randomFrom(name), dir = onGlobe(lat, lng);
    lights.push(dir.clone().multiplyScalar(GLOBE + 0.2));
    for (let i = 0; i < (lite ? 3 : 7); i++) {
      const base = standing(dir.clone().add(V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.055)).normalize(), GLOBE + 0.06, r() * 6);
      building(b, base, { w: 0.11 + r() * 0.07, d: 0.12, h: 0.14 + r() * 0.36, wall: WALLS[Math.floor(r() * 6)], roof: color("#b5452f"), style: r() < 0.5 ? "tower" : "hip", seed: r() * 50, pane: 0.05 });
    }
  }
  group.add(b.mesh(mood, true));
  group.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(lights), glowing(mood, "#ffb65c", 42)));
  return group;
}
