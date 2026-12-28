# Other Me

Before you believe it, send another you to check.

Paste a claim such as "You can live well in Porto on $900 a month". Other Me checks it
against real prices and shows how long your own savings would last.

**Status:** the agent works on a Fly.io Sprite: it copies itself, checks both cities and
writes the postcards. The first version of the page is in `public/`.

- `npm test` runs the tests.
- `node scripts/check-claims.mjs` checks the real claims in `data/claims.json`.

## How a visit works

1. The visitor pastes a claim. A free AI model turns it into a city, an amount and a period,
   and the visitor corrects anything it got wrong.
2. The main Sprite makes two copies of itself, one for each city.
3. Each copy collects its city's prices and the past week's weather, and writes a postcard.
4. The main Sprite gives the verdict with ordinary code, not AI, and deletes the copies.

The visitor's savings stay in the main Sprite. The AI and the copies never see them.

## Working on the page

Run `npm start` and open http://localhost:8080. Without a Sprite, the prices, verdict and
saved example still work, but postcards are ready-made and claims are filled in by hand.

The page sends JSON with POST. Errors come back as `{ "error": "..." }`.
Status 400 means the visitor should fix something, and 429 means a limit was reached.

`/api/read-claim` takes `{ text }` and returns what the agent understood.

`/api/visit` takes this, where the claimed amount is per month:

```json
{
  "claim": { "city": { "name": "Porto", "country": "Portugal" }, "amount": 900, "currency": "USD", "people": 1 },
  "otherCity": { "name": "Lagos", "country": "Nigeria" },
  "savings": { "amount": 5000, "currency": "USD" }
}
```

It answers with one JSON object per line, as each part arrives. `city` is 0 for the claimed
city and 1 for the second one.

| `type` | What it holds |
| --- | --- |
| `start` | city names, the claim in US dollars, and the exchange rate credit, which must be shown |
| `arrived` | a copy is ready. `by` is `main` if copying failed and the main Sprite did the work |
| `city` | `quality`, `cost`, `months`, `proof` cards and `weather` |
| `verdict` | `verdict` and `reason` |
| `postcard` | `postcard.text`, or `postcard: null` if it could not be written |
| `error` | something failed after the visit started |
| `end` | nothing more is coming |

The AI steps and copies only work on a Sprite. The OpenRouter key stays in Fly.io's
connector and is never in this code.

## Prices

Verdicts are only given for the 76 cities with prices collected locally. Every other
city answers "not enough evidence" and shows the estimate it has.

City data: Nostos (Navoy), nomad-cities-2026, CC BY 4.0. Each figure keeps its own source.
Exchange rates: exchangerate-api.com. Weather: open-meteo.com.

City photos come from Wikimedia Commons. Run `node scripts/get-photos.mjs` to download any that
are missing from `public/photos`. Their authors and licenses are in `data/photos.json`.

## The stay in both cities

Before the answer, the page plays your stay in both cities, day by day, inside real photos of them.
`public/living.js` relights each photo in a shader (day, night, rain, snow, fog, depth) and
`public/month.js` tells the story. Browsers without WebGL2, and people who ask for less motion, go
straight to the answer.

The shader needs a map of the sky, windows and depth of each photo. To make them again:

    node scripts/get-photos.mjs                                    # large photos, into photos-original/
    pip install numpy onnxruntime opencv-contrib-python-headless
    python3 scripts/make-scenes.py                                 # public/photos and public/scenes

The money falls at the low end of our price range, so each stay is the longest it could last. The
weather is Open-Meteo's record for those dates.
