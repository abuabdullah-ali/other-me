# Other Me

Before you believe it, send another you to check.

Paste a claim such as "You can live well in Porto on $900 a month". Other Me checks it
against real prices and shows how long your own savings would last.

**Status:** the checks and the AI steps work on a Fly.io Sprite. The page and the copies
the agent makes of itself are not built yet.

- `npm test` runs the tests.
- `node scripts/check-claims.mjs` checks the real claims in `data/claims.json`.

## For the page

Start with `npm start`, then POST JSON to port 8080. Errors come back as `{ "error": "..." }`.

| Address | Send | Get |
| --- | --- | --- |
| `/api/read-claim` | `{ text }` | what the agent understood, for the visitor to correct |
| `/api/check` | `{ claim: { city: { name, country }, amount, currency, people }, otherCity: { name, country }, savings: { amount, currency } }` | verdict, months, proof cards and weather. `amount` is per month |
| `/api/postcard` | `{ city: { name, country } }` | a postcard about a real day last week |

The AI steps only work on a Sprite, through its OpenRouter connector. The key is never in
this code. The AI does not decide the verdict and is never sent the visitor's savings.

## Prices

Verdicts are only given for the 76 cities with prices collected locally. Every other
city answers "not enough evidence" and shows the estimate it has.

City data: Nostos (Navoy), nomad-cities-2026, CC BY 4.0. Each figure keeps its own source.
Exchange rates: exchangerate-api.com. Weather: open-meteo.com.
