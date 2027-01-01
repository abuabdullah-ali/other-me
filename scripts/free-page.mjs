// Builds the free page: the same site as plain files, for GitHub Pages. Looking at it
// costs nothing. Only a visitor's own claim wakes the agent on its Sprite. Usage:
//   node scripts/free-page.mjs <folder>
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const AGENT = "https://other-me-main-cai42.sprites.app";
const out = process.argv[2];
if (!out) throw new Error("name the folder to build in");
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
mkdirSync(out, { recursive: true });
cpSync(here("public"), out, { recursive: true });

// The same list of cities that the server gives.
const { citiesPage } = await import("../src/server.mjs");
writeFileSync(`${out}/cities.json`, citiesPage());

// GitHub Pages serves the site from a folder, so every address must be relative.
for (const name of ["app", "home", "month", "living", "room", "simple", "scene", "weather", "money"]) {
  const path = `${out}/${name}.js`;
  let code = readFileSync(path, "utf8").replace(/(from ")\//g, "$1./").replace(/`\/(photos|scenes|room)\//g, "`$1/");
  if (name === "app") code = code.replace('"/api/cities"', '"cities.json"').replace('"/example.json"', '"example.json"').replace('const AGENT = "";', `const AGENT = "${AGENT}";`);
  writeFileSync(path, code);
}
/** Changes one piece of the page, and stops if that piece is not there any more. */
const swap = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`the page has changed: ${from}`);
  return text.replace(from, to);
};
let page = readFileSync(`${out}/index.html`, "utf8");
page = swap(page, 'href="/style.css"', 'href="style.css"');
page = swap(page, 'src="/app.js"', 'src="app.js"');
writeFileSync(`${out}/index.html`, page);
writeFileSync(`${out}/.nojekyll`, "");
