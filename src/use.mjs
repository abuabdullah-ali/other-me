// Keeps the agent inside Fly.io's free $5 a month. It counts visits and claims,
// estimates what this Sprite has cost, and remembers both when it restarts.
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { cpus } from "node:os";

export class LimitError extends Error {}

// Fly.io has no spending cap. We stop early, because this is only an estimate.
const BUDGET = 3;
// List prices in US dollars: an hour of one processor, and an hour of one GiB.
const CPU = 0.0385, MEMORY = 0.021875, DISK = 0.000683;
const DISK_GIB = 5, VISIT = 0.01, TICK = 15;

/**
 * Reads how much processor time and memory this computer has used. Memory that Fly.io
 * has taken back also counts here, so the estimate is on the high side on purpose.
 */
function measure() {
  const busy = cpus().reduce((sum, { times }) => sum + times.user + times.nice + times.sys + times.irq, 0) / 3_600_000;
  const read = (name) => Number(readFileSync("/proc/meminfo", "utf8").match(new RegExp(`^${name}:\\s+(\\d+)`, "m"))?.[1] ?? 0) / 2 ** 20;
  return { busy, memory: read("MemTotal") - read("MemAvailable") };
}

/** Keeps the counts in `file`, or only in memory without one. */
export function createUse(file, { now = () => new Date() } = {}) {
  let use = {};
  if (file && existsSync(file)) {
    try {
      use = JSON.parse(readFileSync(file, "utf8"));
    } catch (error) {
      console.error(`could not read ${file}: ${error.message}`);
    }
  }
  function today() {
    const day = now().toISOString().slice(0, 10), month = day.slice(0, 7);
    if (use.month !== month) Object.assign(use, { month, cost: 0 });
    if (use.day !== day) Object.assign(use, { day, counts: {} });
    return use;
  }
  function save() {
    if (!file) return;
    writeFileSync(`${file}.new`, JSON.stringify(use));
    renameSync(`${file}.new`, file);
  }
  const spent = () => today().cost >= BUDGET;

  return {
    spent,
    cost: () => today().cost,
    add(dollars) {
      today().cost += dollars;
      save();
    },
    /** Allows something `max` times a day, and not at all once the month's money is used. */
    count(name, max, message) {
      const { counts } = today();
      if (spent()) throw new LimitError("this month's free computer time is used");
      if ((counts[name] ?? 0) >= max) throw new LimitError(message);
      counts[name] = (counts[name] ?? 0) + 1;
      if (name === "visits") use.cost += VISIT;
      save();
    },
    /** Adds up the cost while awake. A sleeping Sprite freezes this clock and costs nothing. */
    watch() {
      let before = measure();
      setInterval(() => {
        const after = measure(), hours = TICK / 3600;
        this.add(Math.max(0, after.busy - before.busy) * CPU + hours * (after.memory * MEMORY + DISK_GIB * DISK));
        before = after;
      }, TICK * 1000).unref();
    },
  };
}
