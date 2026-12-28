// The stage: one Earth for the opening and the flight, then two small planets
// side by side for the stay. next.js decides what happens; this file draws it.
import * as THREE from "/vendor/three.module.js";
import { GLOBE, PLANET, cityPlanet, cloud, earth, newMood, onGlobe, randomFrom, traveller } from "/miniature.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
export const ease = (n) => { const t = clamp(n); return t * t * (3 - 2 * t); };
const mixColor = (a, b, t) => a.clone().lerp(b, t);
const color = (hex) => new THREE.Color(hex);

const SKY = {
  night: [color("#0b1533"), color("#2b3f6b")], dusk: [color("#3b5486"), color("#ff9a62")],
  day: [color("#2b7fcb"), color("#b4e2f2")], grey: [color("#66788a"), color("#b7c4cb")],
};

export const weatherKind = (code) => ({
  cover: code == null ? 0.2 : code <= 1 ? 0.12 : code === 2 ? 0.45 : 1,
  rain: (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95,
  snow: (code >= 71 && code <= 77) || code === 85 || code === 86,
  fog: code === 45 || code === 48,
});

function sun(scene, reach, lite) {
  const light = new THREE.DirectionalLight("#ffffff", 3);
  light.castShadow = !lite;
  light.shadow.mapSize.setScalar(2048);
  Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 70 });
  light.shadow.bias = -0.0006;
  light.shadow.normalBias = 0.03;
  const sky = new THREE.HemisphereLight("#cfe9ff", "#8a7a5c", 1.3);
  scene.add(light, light.target, sky);
  return { light, sky };
}

/** Rain or snow that falls inside a box around the traveller. */
function falling(kind, count) {
  const g = new THREE.BufferGeometry(), at = [], end = [], random = randomFrom(kind);
  for (let i = 0; i < count; i++) {
    const x = random() * 22 - 11, y = random() * 14, z = random() * 12 - 5;
    for (let k = 0; k < (kind === "rain" ? 2 : 1); k++) { at.push(x, y, z); end.push(k); }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("end", new THREE.Float32BufferAttribute(end, 1));
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uShow: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: kind === "rain"
      ? "attribute float end; uniform float uTime; void main() { vec3 p = position; p.y = mod(p.y - uTime * 13.0, 14.0) + end * 0.55; p.x += p.y * 0.06; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }"
      : "attribute float end; uniform float uTime; void main() { vec3 p = position; p.y = mod(p.y - uTime * 1.5, 14.0); p.x += sin(uTime * 0.9 + position.z * 3.0) * 0.4; vec4 q = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * q; gl_PointSize = 95.0 / -q.z; }",
    fragmentShader: kind === "rain"
      ? "uniform float uShow; void main() { gl_FragColor = vec4(0.86, 0.94, 1.0, 0.55 * uShow); }"
      : "uniform float uShow; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(1.0, 0.5, d) * uShow); }",
  });
  const mesh = kind === "rain" ? new THREE.LineSegments(g, m) : new THREE.Points(g, m);
  mesh.position.y = PLANET - 3;
  mesh.frustumCulled = false;
  return mesh;
}

/** One city's planet, with its own sky, sun, weather, traveller and falling coins. */
class Stay {
  constructor(place, lite) {
    this.place = place;
    this.mood = newMood();
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog("#b4e2f2", 14, 42);
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 120);
    Object.assign(this, sun(this.scene, 9, lite));
    this.planet = cityPlanet(place, this.mood, lite);
    this.scene.add(this.planet);
    this.person = traveller(this.mood);
    this.person.root.position.y = PLANET + 0.02;
    this.person.root.scale.setScalar(1.12);
    this.scene.add(this.person.root);

    // The nearest street lamp, which keeps you visible at night.
    this.lamp = new THREE.PointLight("#ffd9a0", 0, 9, 1.4);
    this.lamp.position.set(1.6, PLANET + 2.7, 3.2);
    this.scene.add(this.lamp);

    this.dome = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { uTop: { value: color("#2b7fcb") }, uLow: { value: color("#b4e2f2") }, uSun: { value: V(0, 1, 0) }, uGlow: { value: 1 }, uLife: this.mood.uLife },
      vertexShader: "varying vec3 vAt; void main() { vAt = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 uTop, uLow, uSun; uniform float uGlow, uLife; varying vec3 vAt;
        void main() {
          vec3 c = mix(uLow, uTop, smoothstep(-0.22, 0.34, vAt.y));
          float d = distance(normalize(vAt), normalize(uSun));
          c += vec3(1.0, 0.75, 0.45) * (smoothstep(0.75, 0.0, d) * 0.35 + smoothstep(0.075, 0.062, d) * 1.2) * uGlow;
          c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))) * 0.62, c, uLife);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.scene.add(this.dome);
    const random = randomFrom("stars"), stars = Array.from({ length: 500 }, () => V(random() - 0.5, random() * 0.7 - 0.1, -random() * 0.9 - 0.05).setLength(56));
    this.stars = new THREE.Points(new THREE.BufferGeometry().setFromPoints(stars), new THREE.PointsMaterial({ color: "#fff", size: 2, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false }));
    this.scene.add(this.stars);

    this.clouds = Array.from({ length: lite ? 6 : 11 }, (_, i) => {
      const c = cloud(this.mood), turn = new THREE.Group();
      c.position.set(0, PLANET + 3.1 + random() * 2.1, -1.5 - random() * 5.5);
      c.userData.size = 0.75 + random() * 0.75;
      turn.rotation.z = (i / 11) * Math.PI * 2 + random() * 0.3;
      turn.add(c);
      this.scene.add(turn);
      return { turn, c, rank: i / 11 };
    });
    this.rain = falling("rain", lite ? 350 : 900);
    this.snow = falling("snow", lite ? 200 : 520);
    this.scene.add(this.rain, this.snow);

    this.coins = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 20), new THREE.MeshStandardMaterial({ color: "#ffc93d", emissive: "#a86400", emissiveIntensity: 0.55, roughness: 0.35, metalness: 0.25 }), 60);
    this.coins.castShadow = true;
    this.coins.frustumCulled = false;
    this.scene.add(this.coins);
    this.flying = Array.from({ length: 60 }, () => ({ age: 9 }));
    this.next = 0;
    this.state = { day: 0, light: 0.3, cover: 0.2, rain: 0, snow: 0, fog: 0, white: 0, spent: 0, walked: 0, out: 0 };
    this.look = 0;
  }

  drop() {
    const coin = this.flying[this.next++ % this.flying.length], r = Math.random;
    Object.assign(coin, { age: 0, at: V(-0.05 + r() * 0.3, PLANET + 0.62, 0.42), speed: V(-1.4 - r() * 1.3, 1.6 + r() * 1.4, 0.9 + r() * 1.3), spin: r() * 9 });
  }

  /**
   * `day` counts from 0, `pace` is days a second, `money` runs from 1 to 0,
   * and `out` is true once there is nothing left.
   */
  frame(dt, time, { day, pace, money, out, walking }) {
    const s = this.state, near = (key, to, rate) => { s[key] += (to - s[key]) * Math.min(1, dt * rate); };
    const code = this.place.weather?.[Math.floor(day)]?.[0], now = weatherKind(code), high = this.place.weather?.[Math.floor(day)]?.[1];
    near("cover", now.cover, 3); near("rain", now.rain ? 1 : 0, 4); near("snow", now.snow ? 1 : 0, 4); near("fog", now.fog ? 1 : 0, 3);
    near("white", now.snow ? 1 : high > 4 ? 0 : s.white, now.snow ? 0.9 : 0.35);
    near("out", out ? 1 : 0, 1.1);
    // The sun follows the days, but never faster than half a turn a second, so the light does not flash.
    s.light += Math.min(pace, 0.42) * dt;
    if (out) near("light", Math.floor(s.light) + 0.735, 1.2);
    const angle = (s.light - 0.25) * Math.PI * 2, up = Math.sin(angle);
    const dayness = ease((up + 0.12) / 0.4), dusk = ease(1 - Math.abs(up - 0.02) / 0.34) * (1 - s.cover * 0.65);
    const m = this.mood;
    m.uNight.value = clamp(1 - dayness * 1.25 + s.cover * 0.12);
    m.uSnow.value = s.white;
    m.uLife.value = 1 - s.out;

    const tone = (i) => {
      const day = mixColor(SKY.day[i], SKY.grey[i], s.cover * 0.8 + s.fog * 0.2);
      return mixColor(mixColor(SKY.night[i], day, dayness), SKY.dusk[i], dusk * 0.85);
    };
    const u = this.dome.material.uniforms, sunAt = V(-Math.cos(angle) * 0.9, up * 0.75 + 0.02, -0.8);
    u.uTop.value.copy(tone(0)); u.uLow.value.copy(tone(1)); u.uSun.value.copy(sunAt);
    u.uGlow.value = clamp(up * 3 + 0.6) * (1 - s.cover * 0.85);
    this.scene.fog.color.copy(u.uLow.value).lerp(color("#3a3f49"), s.out * 0.8);
    this.scene.fog.near = 14 - s.fog * 8;
    this.scene.fog.far = 42 - s.fog * 20;
    this.stars.material.opacity = clamp(1 - dayness * 1.6) * (1 - s.cover) * (1 - s.out * 0.5);

    // At night the same light plays the moon.
    const moon = up < -0.06;
    this.light.position.set((moon ? 1 : -1) * Math.cos(angle) * 14, PLANET + Math.abs(up) * 15 + 3, 11);
    this.light.target.position.set(0, PLANET - 1, 0);
    this.light.color.copy(moon ? color("#9db8ff") : mixColor(color("#ffb070"), color("#fff3dc"), ease(up * 2)));
    this.light.intensity = (moon ? 0.9 * clamp((-up - 0.06) * 6) : 3.6 * clamp(up * 5 + 0.3)) * (1 - s.cover * 0.55);
    this.sky.color.copy(u.uTop.value).lerp(color("#ffffff"), 0.35);
    this.sky.intensity = 0.75 + dayness * 1.05;

    this.lamp.intensity = 26 * m.uNight.value * (1 - s.out * 0.35);

    for (const { turn, c, rank } of this.clouds) {
      turn.rotation.z -= dt * (0.03 + Math.min(pace, 3) * 0.035);
      const size = clamp((s.cover * 1.15 - rank) * 5) * c.userData.size;
      c.scale.setScalar(Math.max(0.001, size));
      c.material.color.set("#ffffff").lerp(color("#76828f"), Math.max(s.rain, s.cover * 0.35) * 0.75);
    }
    for (const [mesh, show] of [[this.rain, s.rain], [this.snow, s.snow]]) {
      mesh.visible = show > 0.02;
      mesh.material.uniforms.uTime.value = time;
      mesh.material.uniforms.uShow.value = show * (1 - s.out * 0.6);
    }

    const effort = walking && !out ? clamp(0.55 + pace * 0.09, 0, 1.1) : 0;
    s.walked += dt * (walking && !out ? 1.15 + Math.min(pace, 14) * 0.13 : 0);
    this.planet.rotation.z = s.walked / PLANET;
    this.person.pose({ step: s.walked * 4.3, effort, wet: s.rain > 0.4, sitting: out, time, dt });
    // Sitting down on the suitcase.
    this.person.root.rotation.y += ((out ? -1.1 : -0.6) - this.person.root.rotation.y) * Math.min(1, dt * 2);

    // A coin falls for every fiftieth of the savings that is spent.
    const spent = (1 - money) * 50;
    if (walking && spent > s.spent + 1) { this.drop(); s.spent = Math.floor(spent); }
    const dummy = new THREE.Object3D();
    this.flying.forEach((coin, i) => {
      coin.age += dt;
      if (coin.age < 3) {
        coin.speed.y -= 6.5 * dt;
        coin.at.addScaledVector(coin.speed, dt);
        const r = Math.hypot(coin.at.x, coin.at.y);
        if (r < PLANET + 0.1 && Math.abs(coin.at.z) < 1.5 && coin.speed.y < 0) { coin.speed.y *= -0.45; coin.at.y += 0.03; }
        dummy.position.copy(coin.at);
        dummy.rotation.set(coin.age * coin.spin, coin.age * 3, 1);
        dummy.scale.setScalar(1);
      } else dummy.scale.setScalar(0);
      dummy.updateMatrix();
      this.coins.setMatrixAt(i, dummy.matrix);
    });
    this.coins.instanceMatrix.needsUpdate = true;
  }

  shoot(aspect, time, tilt) {
    const wide = aspect < 0.9 ? 1 + (0.9 - aspect) * 0.9 : 1, d = 13.6 * wide;
    this.camera.aspect = aspect;
    this.camera.position.set(Math.sin(time * 0.11) * 0.5 + tilt * 0.8, PLANET + 2.9, d);
    this.camera.lookAt(0, PLANET + (aspect < 0.9 ? 1.5 : 2), 0);
    this.camera.updateProjectionMatrix();
  }
}

export function createWorld(canvas, { land, places, lite }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !lite, alpha: true, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = !lite;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setScissorTest(true);

  // The opening and the flight.
  const scene = new THREE.Scene(), mood = newMood(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  const { light, sky } = sun(scene, 13, lite);
  light.color.set("#ffe2bd");
  const world = earth(land, places, mood, lite);
  world.quaternion.setFromUnitVectors(onGlobe(38, 6), V(0, 1, 0));
  scene.add(world);
  const halo = new THREE.Mesh(new THREE.SphereGeometry(GLOBE * 1.09, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false,
    // Adds light without making the page behind it darker.
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: "varying vec3 n; varying vec3 e; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); e = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
    fragmentShader: "varying vec3 n; varying vec3 e; void main() { float a = pow(clamp(dot(n, -e) * 2.4, 0.0, 1.0), 2.4); gl_FragColor = vec4(vec3(0.62, 0.86, 1.0) * a * 0.4, 0.0); }",
  }));
  scene.add(halo);
  const drift = randomFrom("drift"), puffs = Array.from({ length: lite ? 9 : 20 }, (_, i) => {
    const c = cloud(mood), turn = new THREE.Group();
    c.position.y = GLOBE + 1.1 + drift() * 0.7;
    c.scale.setScalar(0.42 + drift() * 0.42);
    // Behind the travellers or far below them, so the air in front stays clear.
    turn.rotation.set(i % 2 ? -0.12 - drift() * 0.7 : 1 + drift() * 1.6, 0, drift() * Math.PI * 2);
    turn.add(c);
    scene.add(turn);
    return turn;
  });
  const people = [traveller(mood), traveller(mood)];
  for (const p of people) scene.add(p.root);
  people[1].root.visible = false;
  const trailPaint = new THREE.MeshBasicMaterial({ color: "#fff6e4", transparent: true, opacity: 0.9 });
  const trails = [0, 1].map(() => { const t = new THREE.Mesh(new THREE.BufferGeometry(), trailPaint); scene.add(t); return t; });

  let time = 0, tilt = 0, flight = null, stays = null, sinceFlight = 0, sinceSplit = -1;
  const top = V(0, 1, 0);

  function route(i, goal) {
    // Up from the top of the world, along a great circle, and down on the city.
    const from = V(i ? 0.09 : -0.09, 1, 0.02).normalize(), angle = from.angleTo(goal), axis = V().crossVectors(from, goal).normalize();
    return (s) => from.clone().applyAxisAngle(axis, angle * s).multiplyScalar(GLOBE + 0.1 + Math.sin(Math.PI * s) * (1.1 + angle * 1.5));
  }

  function drawEarth(dt, w, h) {
    const aspect = w / h, portrait = aspect < 0.9;
    let away = 0;
    if (sinceSplit >= 0) sinceSplit += dt;
    if (flight) {
      flight.t += dt;
      away = ease((flight.t - 0.4) / 2.6);
      world.quaternion.slerpQuaternions(flight.from, flight.to, ease((flight.t - 0.2) / 3));
    } else {
      world.rotateOnWorldAxis(V(0, 0, 1), dt * 0.055);
    }
    for (const [i, p] of people.entries()) {
      const apart = sinceSplit >= 0 ? ease(sinceSplit / 0.9) * 0.95 * (i ? 1 : -1) : 0;
      if (flight && flight.t > 0.9) {
        const s = ease((flight.t - 0.9 - i * 0.25) / 4.1), path = flight.routes[i], at = path(s), ahead = path(Math.min(1, s + 0.012));
        const up = at.clone().normalize(), along = ahead.sub(at);
        if (along.lengthSq() > 1e-8) {
          along.normalize();
          const side = V().crossVectors(along, up).normalize();
          p.root.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, V().crossVectors(side, along).normalize(), side)), Math.min(1, dt * 7));
        }
        p.root.position.copy(at);
        p.pose({ flying: clamp(Math.sin(Math.PI * s) * 4), effort: 0, time, dt });
        if (s > 0.02) {
          const points = Array.from({ length: 28 }, (_, k) => path((k / 27) * s));
          trails[i].geometry.dispose();
          trails[i].geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 48, 0.045, 6);
        }
      } else {
        p.root.position.set(apart, GLOBE + 0.09 - (1 - Math.cos(apart / GLOBE)) * GLOBE, 0);
        p.root.rotation.set(0, -0.6 * (1 - away), -apart / GLOBE);
        const pop = sinceSplit >= 0 ? 1 + Math.sin(clamp(sinceSplit / 0.7) * Math.PI) * 0.12 : 1;
        p.root.scale.set(pop, 2 - pop, pop);
        p.pose({ step: time * 5, effort: flight ? 0 : 0.75, time, dt });
      }
    }
    for (const [i, c] of puffs.entries()) c.rotateOnWorldAxis(V(0, 0.2, 1).normalize(), dt * (0.03 + (i % 4) * 0.008));
    const near = portrait ? 18.5 : 14.2, dist = near + away * (portrait ? 62 : 33);
    camera.aspect = aspect;
    camera.position.set(tilt * 1.4 * (1 - away) + Math.sin(time * 0.2) * 0.2, GLOBE + 2.7 - away * 6.5, dist);
    camera.lookAt(0, (GLOBE + (portrait ? -0.6 : 0.55)) * (1 - away) + away * 0.9, 0);
    camera.updateProjectionMatrix();
    light.position.set(-15, 17 - away * 5, 17);
    light.intensity = 3.5;
    sky.intensity = 1.25;
    mood.uNight.value = 0.35;
    renderer.setViewport(0, 0, w, h);
    renderer.setScissor(0, 0, w, h);
    renderer.render(scene, camera);
  }

  return {
    get time() { return time; },
    size() {
      renderer.setPixelRatio(Math.min(devicePixelRatio, lite ? 1 : 1.75));
      renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    },
    lean(x) { tilt = x; },
    split() { sinceSplit = 0; people[1].root.visible = true; },
    /** Sends both travellers to [{ lat, lng }, …]. */
    fly(goals) {
      const dirs = goals.map(({ lat, lng }) => onGlobe(lat, lng)), middle = dirs[0].clone().add(dirs[1]);
      if (middle.length() < 0.2) middle.copy(dirs[0]);
      // Face the middle of the two cities, and keep north up.
      const front = middle.normalize(), east = V().crossVectors(top, front).normalize(), north = V().crossVectors(front, east);
      const to = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(east, north, front)).invert();
      to.premultiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -0.12));
      flight = { t: 0, from: world.quaternion.clone(), to, routes: dirs.map((d, i) => route(i, d.clone().applyQuaternion(to))) };
    },
    get flown() { return flight ? flight.t : 0; },
    /** Where a flying traveller is on the screen, from 0 to 1. */
    where(i) {
      const p = people[i].root.position.clone().multiplyScalar(1.05).project(camera);
      return [(p.x + 1) / 2, (1 - p.y) / 2];
    },
    async settle(list) { stays = list.map((place) => new Stay(place, lite)); for (const s of stays) await renderer.compileAsync(s.scene, s.camera); },
    reset() { stays = null; flight = null; sinceSplit = -1; people[1].root.visible = false; for (const t of trails) t.geometry = new THREE.BufferGeometry(); for (const p of people) p.root.rotation.set(0, 0, 0); },
    /** Draws one frame. `show` is null for the Earth, or how both stays look now. */
    frame(dt, show) {
      time += dt;
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!show) return drawEarth(dt, w, h);
      const tallScreen = w / h < 0.9;
      stays.forEach((stay, i) => {
        stay.frame(dt, time, show.places[i]);
        const share = i ? 1 - show.share : show.share, before = i ? show.share : 0;
        if (share < 0.01) return;
        // Side by side on a wide screen, one above the other on a phone.
        const box = tallScreen ? [0, Math.round((1 - before - share) * h), w, Math.ceil(share * h)] : [Math.round(before * w), 0, Math.ceil(share * w), h];
        renderer.setViewport(...box);
        renderer.setScissor(...box);
        stay.shoot(box[2] / box[3], time, tilt);
        renderer.render(stay.scene, stay.camera);
      });
    },
  };
}
