import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { InputError, inspectCity, readRequest, runVisit, sendPostcard, services } from "./visit.mjs";

// OpenRouter gives 50 free requests a day. A visit uses three, or six if the first model is busy.
const DAILY_VISITS = 10;
const DAILY_CLAIMS = 15;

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
  let busy = false;

  const answers = {
    async "/api/read-claim"(body) {
      if (typeof body?.text !== "string" || !body.text.trim()) throw new InputError("paste a claim first");
      if (body.text.length > 500) throw new InputError("keep the claim under 500 characters");
      countClaim();
      return deps.readClaim(body.text);
    },
    "/api/city": (body) => inspectCity(body, deps),
    "/api/postcard": (body) => sendPostcard(body, deps),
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
