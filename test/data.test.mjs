// People edit these files by hand, so each message says which entry to mend.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { findCity } from "../src/cities.mjs";

const file = (path) => new URL(`../${path}`, import.meta.url);
const read = (path) => JSON.parse(readFileSync(file(path), "utf8"));

test("every claim names a city we know, an amount and a link", () => {
  for (const claim of read("data/claims.json")) {
    const where = `claim about ${claim.city}`;
    assert.ok(findCity(claim.city, claim.iso2).city, `${where}: city not found`);
    assert.ok(claim.amount > 0, `${where}: amount is not a number above 0`);
    assert.match(claim.currency, /^[A-Z]{3}$/, `${where}: currency needs three capital letters`);
    assert.ok(claim.quote?.trim(), `${where}: quote is empty`);
    assert.match(claim.url, /^https?:\/\//, `${where}: url is not a link`);
  }
});

test("every photo on the site is credited", () => {
  const credits = read("data/photos.json");
  for (const name of readdirSync(file("public/photos/"))) {
    const credit = credits[name.replace(/\.jpg$/, "")];
    assert.ok(credit?.by && credit.license && credit.page, `${name}: author, license or page is missing in data/photos.json`);
  }
});
