// Downloads one photo for each city in data/photo-files.txt from Wikimedia
// Commons into photos-original, and records who took it in data/photos.json.
// Safe to run again: files that are already here are skipped. Run
// scripts/make-scenes.py afterwards to prepare them for the page.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const at = (path) => new URL(`../${path}`, import.meta.url);
const headers = { "user-agent": "photo-lookup/1.0" };
const WIDTH = 1920;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const plainText = (html = "") => html.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

async function get(url) {
  for (let tries = 0; tries < 8; tries++) {
    const res = await fetch(url, { headers });
    if (res.ok) return res;
    if (res.status !== 429 && res.status < 500) throw new Error(`${res.status} for ${url}`);
    await wait(1000 * Math.max(Number(res.headers.get("retry-after")) || 0, 5 * (tries + 1)));
  }
  throw new Error(`gave up on ${url}`);
}

const photos = existsSync(at("data/photos.json")) ? JSON.parse(readFileSync(at("data/photos.json"), "utf8")) : {};
const wanted = readFileSync(at("data/photo-files.txt"), "utf8").trim().split("\n").map((line) => line.split("|"));

const missing = wanted.filter(([id, file]) => photos[id]?.file !== file || !photos[id].width);
for (let i = 0; i < missing.length; i += 40) {
  const batch = missing.slice(i, i + 40);
  const { query } = await (await get(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: "query", format: "json", formatversion: 2, prop: "imageinfo", iiprop: "url|size|extmetadata", iiurlwidth: WIDTH,
    iiextmetadatafilter: "Artist|LicenseShortName|LicenseUrl", titles: batch.map(([, file]) => `File:${file}`).join("|"),
  })}`)).json();
  const original = new Map((query.normalized ?? []).map((n) => [n.to, n.from]));
  const pages = new Map(query.pages.map((p) => [original.get(p.title) ?? p.title, p.imageinfo?.[0]]));
  for (const [id, file] of batch) {
    const info = pages.get(`File:${file}`);
    if (!info) { console.error(`no photo for ${id}`); continue; }
    const m = info.extmetadata;
    photos[id] = {
      file, page: info.descriptionurl, image: (info.width > WIDTH ? info.thumburl : info.url).split("?")[0].replace("//thumb.wikimedia.org/", "//upload.wikimedia.org/"),
      width: Math.min(info.width, WIDTH), by: plainText(m.Artist?.value).slice(0, 60) || "Unknown", license: m.LicenseShortName?.value ?? "", licenseUrl: m.LicenseUrl?.value ?? "",
    };
  }
  writeFileSync(at("data/photos.json"), `${JSON.stringify(photos, null, 1)}\n`);
  await wait(2000);
}

mkdirSync(at("photos-original"), { recursive: true });
for (const [id] of wanted) {
  const target = at(`photos-original/${id}.jpg`);
  if (!photos[id] || existsSync(target)) continue;
  try {
    writeFileSync(target, Buffer.from(await (await get(photos[id].image)).arrayBuffer()));
  } catch (error) {
    console.error(`${id}: ${error.message}`);
  }
  await wait(1500);
}
