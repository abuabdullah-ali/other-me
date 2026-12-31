// Builds the backup page: the same site as plain files, for GitHub Pages. It plays
// the saved example, because nothing there can run the agent. Usage:
//   node scripts/backup-page.mjs <folder>
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const out = process.argv[2];
if (!out) throw new Error("name the folder to build in");
const here = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
mkdirSync(out, { recursive: true });
cpSync(here("public"), out, { recursive: true });

// The same list of cities that the server gives.
const { citiesPage } = await import("../src/server.mjs");
writeFileSync(`${out}/cities.json`, citiesPage());

// GitHub Pages serves the site from a folder, so every address must be relative.
for (const name of ["app", "home", "month", "living", "room", "simple", "scene", "weather"]) {
  const path = `${out}/${name}.js`;
  let code = readFileSync(path, "utf8").replace(/(from ")\//g, "$1./").replace(/`\/(photos|scenes|room)\//g, "`$1/");
  if (name === "app") code = code.replace('"/api/cities"', '"cities.json"').replace('"/example.json"', '"example.json"');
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
// The form asks for the live agent, so here it gives way to the saved example.
page = swap(page, '<label for="claim">', '<label for="claim" hidden>');
page = swap(page, '<textarea id="claim"', '<textarea hidden id="claim"');
page = swap(page, 'id="chips"><span>', 'id="chips" hidden><span>');
page = swap(page, '<button id="read-button">', '<button id="read-button" hidden disabled>');
page = swap(page, 'class="quiet" id="example">See a saved example', 'id="example">See a saved example');
page = swap(page, '<p id="read-note"', '<p>This is our backup page. It plays a visit that the agent really made and that we saved. To check your own claim, <a href="https://other-me-main-cai42.sprites.app">open the live agent</a>.</p>\n      <p id="read-note"');
writeFileSync(`${out}/index.html`, page);
writeFileSync(`${out}/.nojekyll`, "");
