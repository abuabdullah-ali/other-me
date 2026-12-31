// Draws a postcard picture from the real weather. The buildings depend only on
// the city's name, so a city always looks the same. They are not a real skyline.
const SKIES = {
  clear: ["#4fb3e8", "#cdeefb"], cloud: ["#8fb4c7", "#dfe9ee"], fog: ["#b9c4c9", "#e9ecec"],
  rain: ["#4c6b80", "#a9bfca"], snow: ["#9fb6c6", "#eef4f7"], storm: ["#343e55", "#8790a6"],
};
const WALLS = ["#f3c9a8", "#e98f72", "#f7e3c0", "#d96459", "#f0b48a", "#c98b7c"];

function kind(weather) {
  if (/thunder/.test(weather)) return "storm";
  if (/snow/.test(weather)) return "snow";
  if (/rain|drizzle/.test(weather)) return "rain";
  if (/fog/.test(weather)) return "fog";
  return /clear/.test(weather) ? "clear" : "cloud";
}

function randomFrom(text) {
  let n = 7;
  for (const c of text) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return () => (n = (n * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

const cloud = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><circle cx="0" cy="0" r="22"/><circle cx="28" cy="-12" r="28"/><circle cx="60" cy="0" r="22"/><rect x="-10" y="0" width="82" height="22" rx="11"/></g>`;

const traveller = (umbrella) => `<g transform="translate(300 262)">
  <ellipse cx="4" cy="112" rx="52" ry="7" fill="#0003"/>
  <path d="M-12 70h10v40h-14zM4 70h10l4 40H6z" fill="#2b2a3a"/>
  <path d="M-20 14q20-14 40 0l6 62h-52z" fill="#c4122f"/><path d="M4 8q10 0 16 6l6 62H8z" fill="#930c22"/>
  <circle cx="0" cy="-10" r="16" fill="#8a5a3c"/><path d="M-17-12q0-18 18-18t16 18q-16-8-34 0z" fill="#22161a"/>
  <path d="M34 66v-18h16v18" fill="none" stroke="#22161a" stroke-width="4"/><rect x="24" y="66" width="38" height="44" rx="5" fill="#2f6f8f"/><rect x="48" y="66" width="14" height="44" rx="5" fill="#235570"/>
  <path d="M20 28l18 20" stroke="#930c22" stroke-width="9" stroke-linecap="round"/>
  ${umbrella ? '<path d="M-22 40v-92" stroke="#22161a" stroke-width="4"/><path d="M-78-48q56-62 112 0-14-9-28 0-14-9-28 0-14-9-28 0-14-9-28 0z" fill="#ffd166"/><path d="M-22-79q36 0 56 31-14-9-28 0-10-22-28-31z" fill="#e0a92e"/><path d="M-18 24l-6 18" stroke="#c4122f" stroke-width="9" stroke-linecap="round"/>' : ""}
</g>`;

let count = 0;

export function scene(weather, city) {
  const sky = kind(weather);
  const random = randomFrom(city);
  const id = `sky${count++}`;
  let far = "", near = "";
  for (let x = -10; x < 600; ) {
    const w = 40 + random() * 40, h = 70 + random() * 110;
    far += `<rect x="${x.toFixed()}" y="${(330 - h).toFixed()}" width="${w.toFixed()}" height="${h.toFixed()}"/>`;
    x += w + 4;
  }
  for (let x = -20; x < 600; ) {
    const w = 62 + random() * 44, h = 70 + random() * 90, y = 350 - h;
    const wall = WALLS[Math.floor(random() * WALLS.length)];
    const roof = random();
    if (roof < 0.5) near += `<path d="M${x - 4} ${y + 1}l${w / 2 + 4}-${22 + roof * 30} ${w / 2 + 4} ${22 + roof * 30}z" fill="#a8452f"/>`;
    near += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${wall}"/><rect x="${x + w * 0.72}" y="${y}" width="${w * 0.28}" height="${h}" fill="#0002"/>`;
    for (let wy = y + 14; wy < 320; wy += 28)
      for (let wx = x + 10; wx < x + w - 16; wx += 22) near += `<rect x="${wx}" y="${wy}" width="10" height="15" fill="${sky === "clear" ? "#48687a" : "#ffe7a3"}"/>`;
    x += w;
  }
  let air = "";
  if (sky === "clear") air = '<circle cx="470" cy="84" r="42" fill="#fff3b8"/>' + cloud(90, 90, 0.7, "#fff");
  if (sky === "cloud") air = cloud(80, 90, 1.2, "#fff") + cloud(300, 70, 1.5, "#f3f7f9") + cloud(480, 120, 1, "#fff");
  if (["rain", "storm", "snow"].includes(sky)) air = cloud(60, 60, 1.5, "#e2e8ec") + cloud(260, 50, 1.8, "#cbd5dc") + cloud(470, 70, 1.4, "#e2e8ec");
  if (sky === "storm") air += '<path d="M330 90l-26 54h20l-14 46 46-62h-22l18-38z" fill="#ffd166"/>';
  let front = "";
  if (sky === "rain" || sky === "storm")
    for (let i = 0; i < 60; i++) front += `<path d="M${(random() * 600).toFixed()} ${(90 + random() * 300).toFixed()}l-5 18"/>`;
  if (sky === "snow")
    for (let i = 0; i < 60; i++) front += `<circle cx="${(random() * 600).toFixed()}" cy="${(80 + random() * 310).toFixed()}" r="4"/>`;
  if (sky === "fog") front = '<rect x="-10" y="190" width="620" height="60" rx="30" opacity=".6"/><rect x="60" y="270" width="620" height="50" rx="25" opacity=".55"/>';
  const wet = sky === "rain" || sky === "storm";
  return `<svg viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${SKIES[sky][0]}"/><stop offset="1" stop-color="${SKIES[sky][1]}"/></linearGradient></defs>
<rect width="600" height="400" fill="url(#${id})"/>${air}<g fill="${SKIES[sky][0]}" opacity=".55">${far}</g>${near}
<rect y="346" width="600" height="54" fill="${wet ? "#5b6670" : sky === "snow" ? "#f4f7f9" : "#b9a79a"}"/>${traveller(wet)}
<g ${wet ? 'stroke="#e8f2f7" stroke-width="2.5" stroke-linecap="round" opacity=".7"' : 'fill="#fff"'}>${front}</g></svg>`;
}
