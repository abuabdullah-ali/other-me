// The proof behind a verdict: a receipt for each city's prices and a postcard from each of you.
export const money = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
export const range = ({ low, high }) => (low === high ? money(high) : `${money(low)} to ${money(high)}`);
export const sentence = (s) => `${s[0].toUpperCase()}${s.slice(1)}.`;

/** Makes an element. Text always goes in as text, never as markup. */
export function el(tag, className, ...inside) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...inside.filter((x) => x != null));
  return node;
}

export const photo = (id) => `/photos/${id}.jpg`;
const setPhoto = (node, city) => { if (city.credit) node.style.backgroundImage = `url("${photo(city.id)}")`; return node; };

const monthName = (asOf) => (/^\d{4}-\d{2}/.test(asOf)
  ? new Date(`${asOf.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
  : asOf);

export function monthsText({ atLeast, atMost, estimate }) {
  const count = atLeast === atMost ? `${atLeast}` : `${atLeast} to ${atMost}`;
  return `${estimate ? "About " : ""}${count} ${count === "1" ? "month" : "months"}`;
}

export function receipt({ name, proof, cost, quality }) {
  const list = el("ul");
  for (const p of proof) {
    const link = el("a", "", p.publisher);
    if (/^https:/.test(p.url)) link.href = p.url;
    link.title = p.source;
    list.append(el("li", "", el("span", "", p.label), el("b", "", money(p.usd)),
      el("span", "small", `${sentence(p.scope).slice(0, -1)}, ${monthName(p.asOf)}. Source: `, link)));
  }
  const good = quality === "city";
  list.append(el("li", "sum", el("span", "", "One person needs"), el("b", "", `${good ? "" : "about "}${range(cost)}`),
    good ? null : el("span", "small", "This is only an estimate, because we have no prices collected in this city.")));
  return el("div", "paper", el("div", "receipt", el("h4", "", `One basic month in ${name}`), list));
}

export function creditFor({ name, credit }) {
  const link = el("a", "", `${name} by ${credit.by}, ${credit.license}`);
  link.href = credit.page;
  return link;
}

export function postcard(city, { text, facts, writtenBy }) {
  const ring = el("div", "mark-ring", el("span", "", city.name.slice(0, 11)), el("span", "", facts.date.replace(/^(\d+ \w{3})\w*/, "$1")), el("span", "", `${facts.highC}°C`));
  const card = el("div", "postcard",
    el("div", "front", setPhoto(el("div", "", el("span", "", `Greetings from ${city.name}`)), city)),
    el("div", "back", el("p", "", text), el("div", "side", el("div", "stamp", setPhoto(el("i"), city), ring), el("p", "to", el("span", "", "To: you"), el("span", "", "at home")))));
  const note = el("p", "facts", `Real weather in ${city.name} on ${facts.date}: ${facts.weather}, ${facts.highC}°C. ${writtenBy === "ai" ? "Written by AI from these facts." : "A ready-made card, because the AI was busy."}`);
  if (city.credit) note.append(" Photo: ", creditFor(city), ", cropped, not taken that day.");
  return [card, note];
}
