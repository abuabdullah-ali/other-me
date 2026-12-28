// The traveller is a paper cut-out. You see one city through a person who is
// standing in the other, so the two of you always belong together.
const PARTS = [
  // Hat, head and neck
  "M92 8c10-3 20-1 25 5 4 5 6 13 7 21 9 2 16 5 16 8 0 4-10 6-17 6 1 12-3 22-11 28l1 12H87l1-12c-8-6-12-16-11-28-7 0-17-2-17-6 0-3 7-6 16-8 1-12 6-23 16-26z",
  // Coat, with the far arm bent to hold the bag strap
  "M86 84h28c14 3 28 8 33 24 6 22 12 50 14 76l5 62c4 3 6 8 5 14-1 6-6 9-11 8-6-1-8-6-8-12l-3-10-13-60-6-26c0 34 6 80 14 122-24 9-64 9-88 0 8-42 14-88 14-122l-9 40-11 58-3 10c0 6-2 11-8 12-5 1-10-2-11-8-1-6 1-11 5-14l5-70c2-26 6-50 9-80 5-16 19-21 39-24z",
  // Legs, one a step ahead
  "M66 278h32l-3 84-5 82c8 5 14 8 14 14 0 4-3 6-7 6H70c-5 0-7-3-7-7l3-15-4-78zM102 278h34l-4 86 2 74c9 5 20 9 20 16 0 4-3 6-7 6h-29c-5 0-7-3-7-7l-1-15-6-78z",
  // Suitcase
  "M160 262h12v44h12c6 0 10 4 10 10v126c0 6-4 10-10 10h-2v9h-11v-9h-20v9h-11v-9c-5-2-6-6-6-10V316c0-6 4-10 10-10h16z",
];
// Hat band, collar, coat seam, pockets and case ribs.
const LINES = "M77 42q23 9 46 0M84 90q16 13 32 0M100 104v178M62 214h22M116 214h22M150 322v114M164 322v114M178 322v114";

let count = 0;

export function traveller(photo) {
  const id = `cut${count++}`;
  const shape = PARTS.map((d) => `<path d="${d}"/>`).join("");
  const inside = photo
    ? `<g clip-path="url(#${id})"><image href="${photo}" x="-220" y="0" width="660" height="480" preserveAspectRatio="xMidYMid slice"/></g>`
    : `<g fill="#d3122e">${shape}</g>`;
  return `<svg class="traveller" viewBox="20 -4 188 480" aria-hidden="true"><defs><clipPath id="${id}">${shape}</clipPath></defs>
<g fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round">${shape}</g>${inside}
<path d="${LINES}" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round" opacity=".75"/></svg>`;
}
