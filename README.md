# Other Me

Before you believe it, send another you to check.

Paste a claim such as "You can live well in Porto on $900 a month". Other Me checks it
against real prices and shows how long your own savings would last.

**Status:** the price data, verdict rules, savings calculation and live weather and
exchange rates work. The page, the AI steps and the Fly.io Sprites are not built yet.

- `npm test` runs the tests.
- `node scripts/check-claims.mjs` checks the real claims in `data/claims.json`.

Verdicts are only given for the 76 cities with prices collected locally. Every other
city answers "not enough evidence" and shows the estimate it has.

City data: Nostos (Navoy), nomad-cities-2026, CC BY 4.0. Each figure keeps its own source.
Exchange rates: exchangerate-api.com. Weather: open-meteo.com.
