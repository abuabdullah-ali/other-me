import { existsSync, readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { gzipSync } from "node:zlib";
import { cities } from "./cities.mjs";
import { InputError, inspectCity, readRequest, runVisit, sendPostcard, services } from "./visit.mjs";

// OpenRouter gives 50 free requests a day. A visit uses three, or more when a model is busy.
const DAILY_VISITS = 10;
const DAILY_CLAIMS = 15;
// Each copy writes one postcard. This stops strangers from using up the AI directly.
const DAILY_POSTCARDS = 3;

// Libraries the page needs, straight from npm.
const VENDOR = {
  "/vendor/three.module.js": "three/build/three.module.js",
  "/vendor/three.core.js": "three/build/three.core.js",
  "/vendor/land.json": "world-atlas/land-110m.json",
};

const TYPES = { html: "text/html", css: "text/css", js: "text/javascript", json: "application/json" };
const file = (name) => ({
  type: `${TYPES[name.split(".").pop()]}; charset=utf-8`,
  body: readFileSync(new URL(`../public/${name}`, import.meta.url)),
});
const photos = JSON.parse(readFileSync(new URL("../data/photos.json", import.meta.url), "utf8"));
for (const id of Object.keys(photos)) if (!existsSync(new URL(`../public/photos/${id}.jpg`, import.meta.url))) delete photos[id];
const PAGES = {
  "/": file("index.html"),
  "/api/cities": {
    type: "application/json; charset=utf-8",
    body: JSON.stringify([...cities].sort((a, b) => b.population - a.population).map((c) => {
      const p = photos[c.id];
      return p ? [c.name, c.country, c.id, { by: p.by, license: p.license, page: p.page }] : [c.name, c.country];
    })),
  },
};
for (const name of ["style.css", "app.js", "scene.js", "traveller.js", "weather.js", "example.json", "next.css", "next.js", "world.js", "miniature.js", "cards.js", "journey.json"]) PAGES[`/${name}`] = file(name);
PAGES["/next"] = file("next.html");
for (const [path, name] of Object.entries(VENDOR)) PAGES[path] = file(`../node_modules/${name}`);
for (const page of Object.values(PAGES)) page.small = gzipSync(page.body);

const SAFETY = {
  "content-security-policy": "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

async function readJson(req) {
  let text = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 10_000) throw new InputError("the request is too large");
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new InputError("the request is not valid JSON");
  }
}

class LimitError extends Error {}

function dailyLimit(max, message) {
  let day, used;
  return () => {
    const today = new Date().toISOString().slice(0, 10);
    if (day !== today) [day, used] = [today, 0];
    if (used >= max) throw new LimitError(message);
    used++;
  };
}

export function createApp(deps = services) {
  const countVisit = dailyLimit(DAILY_VISITS, "all of today's free visits are used");
  const countClaim = dailyLimit(DAILY_CLAIMS, "all of today's free claim readings are used");
  const countPostcard = dailyLimit(DAILY_POSTCARDS, "postcards are only written during a visit");
  let busy = false;

  const answers = {
    async "/api/read-claim"(body) {
      if (typeof body?.text !== "string" || !body.text.trim()) throw new InputError("paste a claim first");
      if (body.text.length > 500) throw new InputError("keep the claim under 500 characters");
      countClaim();
      return deps.readClaim(body.text);
    },
    "/api/city": (body) => inspectCity(body, deps),
    async "/api/postcard"(body) {
      countPostcard();
      return sendPostcard(body, deps);
    },
  };

  async function visit(req, res) {
    const request = await readRequest(await readJson(req), deps);
    if (busy) throw new LimitError("another visit is running, please try again in a minute");
    countVisit();
    busy = true;
    try {
      res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" });
      await runVisit(request, (event) => res.write(`${JSON.stringify(event)}\n`), deps);
    } finally {
      busy = false;
    }
    res.end();
  }

  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method === "GET" && req.url === "/health") return send(200, { ok: true });
      const path = req.url.split("?")[0];
      if (req.method === "GET" && Object.hasOwn(PAGES, path)) {
        const zip = /\bgzip\b/.test(req.headers["accept-encoding"] ?? "");
        res.writeHead(200, {
          "content-type": PAGES[path].type, "cache-control": path.startsWith("/vendor/") ? "public, max-age=86400" : "no-cache",
          vary: "accept-encoding", ...(zip && { "content-encoding": "gzip" }), ...SAFETY,
        });
        return res.end(zip ? PAGES[path].small : PAGES[path].body);
      }
      const photo = req.method === "GET" && path.match(/^\/photos\/([a-z-]+)\.jpg$/)?.[1];
      if (photo && Object.hasOwn(photos, photo)) {
        const body = await readFile(new URL(`../public/photos/${photo}.jpg`, import.meta.url));
        res.writeHead(200, { "content-type": "image/jpeg", "cache-control": "public, max-age=86400", ...SAFETY });
        return res.end(body);
      }
      if (req.method === "POST" && req.url === "/api/visit") return await visit(req, res);
      if (req.method === "POST" && Object.hasOwn(answers, req.url))
        return send(200, await answers[req.url](await readJson(req)));
      send(404, { error: "not found" });
    } catch (error) {
      const status = error instanceof InputError ? 400 : error instanceof LimitError ? 429 : 502;
      const message = status === 502 ? "one of our sources did not answer, please try again" : error.message;
      if (status === 502) console.error(error);
      if (!res.headersSent) return send(status, { error: message });
      res.end(`${JSON.stringify({ type: "error", error: message })}\n`);
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  createApp().listen(process.env.PORT ?? 8080, () => console.log("Other Me is running"));
  // Copies need a saved state to start from. Copies themselves skip this.
  services.prepare().catch((error) => console.error(error.message));
}
