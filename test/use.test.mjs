import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { test } from "node:test";
import { createUse } from "../src/use.mjs";

const file = () => `${mkdtempSync(`${tmpdir()}/use-`)}/use.json`;

test("daily limits survive a restart and end with the day", () => {
  const path = file();
  let day = "2027-01-02";
  const open = () => createUse(path, { now: () => new Date(`${day}T10:00:00Z`) });
  open().count("visits", 2, "full");
  open().count("visits", 2, "full");
  assert.throws(() => open().count("visits", 2, "full"), /full/);
  day = "2027-01-03";
  open().count("visits", 2, "full");
});

test("nothing more is allowed once the month's money is used, until the next month", () => {
  const path = file();
  let day = "2027-01-02";
  const open = () => createUse(path, { now: () => new Date(`${day}T10:00:00Z`) });
  open().add(2.9);
  assert.equal(open().spent(), false);
  open().add(0.2);
  assert.throws(() => open().count("visits", 9, "full"), /free computer time/);
  day = "2027-02-01";
  open().count("visits", 9, "full");
});
