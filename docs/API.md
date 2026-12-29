# The API

The page sends JSON with POST. Errors come back as `{ "error": "..." }`.
Status 400 means the visitor should fix something, and 429 means a limit was reached.

`/api/read-claim` takes `{ text }` and returns what the agent understood.
`readBy` is `ai`, or `code` when no free model answered and ordinary code read the claim instead.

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
| `stay` | the start date, the number of days, and for each city the cost per day, how long the savings and the claimed amount last, and the weather recorded on each day |
| `verdict` | `verdict` and `reason` |
| `postcard` | `postcard.text`, or `postcard: null` if it could not be written |
| `error` | something failed after the visit started |
| `end` | nothing more is coming |
