// The agent splits: it copies its own Sprite once per city, gives each copy one
// job, and deletes the copies when they have reported back.
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const PREFIX = "other-me-visit-";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const spriteEnv = async (...args) => JSON.parse((await run("sprite-env", args, { timeout: 10_000 })).stdout);

async function control(name, action, body = {}) {
  const res = await fetch(`http://sprite.internal/v1/sprites/${name}/control/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return;
  const code = (await res.json().catch(() => ({}))).error?.code;
  throw Object.assign(new Error(`${action} ${name}: ${code ?? res.status}`), { code });
}

/** Names of copies we may delete. The main Sprite never has the visit prefix. */
export function copiesIn(discovered) {
  const grant = discovered.service_grants.find((g) => g.service_name === "sprite.destroy");
  return (grant?.destinations ?? []).map((d) => d.name).filter((name) => name.startsWith(PREFIX));
}

const destroy = (names) => Promise.allSettled(names.map((name) => control(name, "destroy")));

let ready;
/** Saves this Sprite as it is now, so that copies start with the current code. */
export function prepare() {
  ready ??= (async () => {
    const self = (await spriteEnv("info")).name;
    if (self.startsWith(PREFIX)) throw new Error("copies do not make more copies");
    const checkpoint = (await spriteEnv("checkpoint", "create")).drives[0].local_id;
    return { self, checkpoint };
  })();
  ready.catch(() => (ready = undefined));
  return ready;
}

async function fork(name) {
  const { self, checkpoint } = await prepare();
  for (let attempt = 1; ; attempt++) {
    try {
      await control(self, "fork", { checkpoint_id: checkpoint, new_sprite_name: name });
      break;
    } catch (error) {
      // A copy that was just deleted counts towards the limit for a moment.
      if (error.code !== "dollar_trial_limit" || attempt === 20) throw error;
      await wait(300);
    }
  }
  await control(name, "start");
  for (let attempt = 1; attempt <= 40; attempt++) {
    const health = await fetch(`http://http--${name}.sprite.internal/health`, { signal: AbortSignal.timeout(2_000) }).catch(() => null);
    if (health?.ok) return;
    await wait(250);
  }
  throw new Error(`${name} did not start`);
}

/** Calls `job(send, index)` in one new copy per item. `send` posts JSON to that copy. */
export async function withCopies(count, job) {
  await destroy(copiesIn(await spriteEnv("discover")));
  const id = Date.now().toString(36);
  const names = Array.from({ length: count }, (_, i) => `${PREFIX}${id}-${i + 1}`);
  try {
    // Let every copy finish before reporting that one of them failed.
    const results = await Promise.allSettled(names.map(async (name, index) => {
      await fork(name);
      const send = async (path, body) => {
        const res = await fetch(`http://http--${name}.sprite.internal${path}`, {
          method: "POST", body: JSON.stringify(body), signal: AbortSignal.timeout(60_000),
        });
        if (!res.ok) throw new Error(`${name} answered ${res.status}`);
        return res.json();
      };
      return job(send, index);
    }));
    const failed = results.find((r) => r.status === "rejected");
    if (failed) throw failed.reason;
    return results.map((r) => r.value);
  } finally {
    await destroy(names);
  }
}
