<div align="center">

<img src="docs/logo.svg" width="132" alt="Other Me logo: one traveller stepping out of another">

# Other Me

**Before you believe it, send another you to check.**

[![Tests](https://github.com/abuabdullah-ali/other-me/actions/workflows/tests.yml/badge.svg)](https://github.com/abuabdullah-ali/other-me/actions/workflows/tests.yml)
![Fly.io Hack-mas 2026](https://img.shields.io/badge/Fly.io-Hack--mas_2026-c4301a)
![Runs on Sprites](https://img.shields.io/badge/runs_on-Sprites-1c1214)
![Node 20 or newer](https://img.shields.io/badge/Node-20+-40616f)
![No npm dependencies](https://img.shields.io/badge/npm_dependencies-0-40616f)
[![MIT license](https://img.shields.io/badge/license-MIT-40616f)](LICENSE)

[The problem](#the-problem) · [How it works](#how-it-works) · [Architecture](#architecture) · [Verdicts](#how-the-verdict-is-decided) · [Run it](#run-it) · [Limits](#what-it-cannot-do) · [Team](#team)

**[Try it live](https://abuabdullah-ali.github.io/other-me/)**

The page is on GitHub, and every claim you send wakes the [agent on its Fly.io Sprite](https://other-me-main-cai42.sprites.app).

<img src="docs/stay.webp" width="800" alt="One room with two windows, Porto on the left and Toronto on the right. Days turn to nights, rain falls on the glass, the savings count down and the furniture disappears.">

</div>

## The problem

"You can live well in Porto on $900 a month." Posts like this travel fast, and people make real
decisions with them: they quit a job, book a flight, spend their savings.

Checking one properly takes an evening. You need current rents, a fair monthly total, the exchange
rate, and an honest answer to the question that matters: **how long would my money last?**

Other Me does that check. It is an agent that lives on a Fly.io Sprite. Give it a claim, your
savings and a second city to compare. It copies itself, sends one of you to each city, and comes
back with a verdict, the price behind every number, and two postcards.

You watch the answer happen. Your room gets two windows, one for each city. Sun, rain and night
move across it as they were recorded there, and your things disappear as the money runs out, until
only the suitcase is left. In our saved example, the $900 promised for a month in Porto is gone on
day 17.

<img src="docs/home.jpg" alt="The homepage: the headline, a box to paste a claim into, and a furnished room whose window looks out on Toronto">

## How it works

| Step | What happens | Who does it |
| --- | --- | --- |
| 1. Paste | A claim becomes a city, an amount and a period. You correct anything it got wrong. | A free AI model |
| 2. Split | The Sprite saves itself as it is now and makes two copies, one for each city. | The main Sprite |
| 3. Check | Each copy collects its city's prices and the past year of recorded weather. | The copies |
| 4. Decide | The claim is compared with real prices, and your savings are counted down. | Ordinary code, not AI |
| 5. Live it | The room splits in two, and you watch the stay day by day in the weather recorded there. | Your browser |
| 6. Prove it | A receipt for each city, where every price names its source and date. | Ordinary code |
| 7. Write home | Each copy sends a postcard about one real day last week, then is deleted. | The copies, with a free AI model |

<img src="docs/proof.jpg" alt="Two till receipts listing the price of a basic month in Porto and in Toronto, each line with its source, above two postcards">

## Architecture

<img src="docs/architecture.png" alt="The browser talks to the main Sprite, which copies itself once per city, reaches OpenRouter through a Sprites connector, and decides the verdict itself">

Copying is the heart of it. The main Sprite makes a checkpoint of itself when it starts, and
[`src/copies.mjs`](src/copies.mjs) forks that checkpoint for each visit, waits until both copies
answer, gives them their jobs and deletes them afterwards. Only Sprites whose name starts with
`other-me-visit-` can ever be deleted. If copying fails, the main Sprite does the work itself and
the page says so.

**What we were careful about**

- **Your savings stay put.** The AI and the copies never see them. A test checks this.
- **The AI does not judge.** It reads the claim and writes postcards. It cannot change a verdict.
- **The key stays in the connector.** OpenRouter is reached through a Sprites connector, so the key
  is never in this code.
- **A claim is data.** The model is told to treat the pasted text as data, and you confirm what it
  understood before anything runs.

The messages between the page and the server are described in [docs/API.md](docs/API.md).

## How the verdict is decided

| Verdict | Rule |
| --- | --- |
| **Supported** | The claimed amount covers the top of our price range. |
| **Not supported** | It is more than 10% below the bottom of the range. |
| **Not enough evidence** | It is too close to call, the claim is about more than one person, or we have no locally collected price for that city. |

We know 1,950 cities, but only 76 have a full month of prices collected locally, and only those can get a clear
yes or no. The other cities show the estimate we have and say that it is one. The rules are in
[`src/verdict.mjs`](src/verdict.mjs).

The stay counts your money down at the *low* end of the range, so it always shows the longest your
savings could last.

## Run it

You need Node 20 or newer. There is nothing to install.

```sh
git clone https://github.com/abuabdullah-ali/other-me.git
cd other-me
npm start        # then open http://localhost:8080
npm test
```

On your own computer the prices, the verdict, the stay and the saved example all work. Copying and
the AI steps need a Sprite, so there you fill in the claim by hand and the postcards are ready-made.

`node scripts/check-claims.mjs` checks ten real claims we found online, listed in `data/claims.json`.

[Twelve more claims from Reddit](docs/adam-claims.md), collected by Adam, show what people say and what Other Me answers.

[A review of the website](docs/website-review.md) by Abdulmuqsit lists what was confusing and what we changed.

[The demo film](docs/demo-film.md) is by Abdulganiyyu.

<details>
<summary><b>On a Sprite</b></summary>

1. Put this repository on a Sprite and run `node src/server.mjs` as a service on port 8080.
2. Add an OpenRouter connection in the Sprites dashboard, and let Sprites with your name prefix use it.
3. Allow the main Sprite to fork, start, reach over HTTP and destroy Sprites with that prefix.
4. Restart the service after every change, because copies are made from the checkpoint taken at the start.

To stay inside free plans, the server runs one visit at a time and at most ten a day.

</details>

<details>
<summary><b>Making the pictures again</b></summary>

**The room** is modelled in Blender. Each light is drawn on its own, in plain white: the sky from each
window, four positions of the sun, and the lamp, for six stages of an emptying room. The page adds
them together in the colours of the moment, so one set of drawings gives every hour and weather.

```sh
pip install bpy OpenEXR numpy pillow
sh scripts/room/make-room.sh       # about an hour, writes public/room
```

**The cities** are real photos. The page relights each photo in a shader: day, night, rain, snow, fog and depth. For that it needs a
map of the sky, the windows and the distance in each photo.

```sh
node scripts/get-photos.mjs        # large photos, into photos-original/
pip install numpy onnxruntime opencv-contrib-python-headless
python3 scripts/make-scenes.py     # writes public/photos and public/scenes
```

</details>

## What is where

```
src/
  server.mjs      the web server, its limits and its safety headers
  visit.mjs       one visit, from a confirmed claim to a verdict and two postcards
  copies.mjs      copies this Sprite, talks to the copies and deletes them
  verdict.mjs     price ranges, verdicts, and how long savings last
  live.mjs        exchange rates and recorded weather
  ai.mjs          reads claims and writes postcards
  plain-reader.mjs  reads a claim without AI when no free model answers
  cities.mjs      finds a city by name
public/
  app.js          the page: the claim, the visit and the answer
  home.js         the room on the homepage
  month.js        the stay, day by day
  room.js         the shader that lights the room
  living.js       the shader that relights the city photos
data/             city prices with sources, real claims, photo credits
scripts/          rebuild the data, the photos and the saved example
test/             tests that need no network and no Sprite
.github/          automatic tests and the forms for prices, claims and problems
docs/             pictures and the API
```

## What it cannot do

- Prices are for **one person** and a basic month. Your life may cost more or less.
- No African city has a full month of locally collected prices yet, so none can get a clear yes or no.
  [Lagos has rent, food and transport](docs/lagos-prices.md), shown on its receipt. Power, water, internet and personal care are still missing.
- Prices have dates, and some are older than others. Every receipt shows them.
- The city photos are real, but the room is drawn and the light and weather are effects. The page says so.
- It is not financial or immigration advice.

## Contributing

You can send a price, a claim or a problem without writing code. [CONTRIBUTING.md](CONTRIBUTING.md) shows how.

## Team

Built for **Fly.io Hack-mas 2026** by six people. Each person owns one area.

<table>
<tr>
<td align="center" width="260"><a href="https://github.com/abuabdullah-ali"><img src="https://github.com/abuabdullah-ali.png?size=200" width="100" alt=""><br><b>Abdullahi Afolabi Aliyu</b></a><br><code>abuabdullah-ali</code><br>Project Lead &amp; Lead Designer · Frontend, Fly.io Sprites &amp; Backend</td>
<td align="center" width="260"><a href="https://github.com/itzsoftwaredevops-sys"><img src="https://github.com/itzsoftwaredevops-sys.png?size=200" width="100" alt=""><br><b>Abdulganiyyu Mustapha</b></a><br><code>itzsoftwaredevops-sys</code><br>Demo Video &amp; Backup Page</td>
<td align="center" width="260"><a href="https://github.com/Adeyemi7-11"><img src="https://github.com/Adeyemi7-11.png?size=200" width="100" alt=""><br><b>Ajibade Abdulmuqsit Adeyemi</b></a><br><code>Adeyemi7-11</code><br>Frontend · Website &amp; Phone Experience</td>
</tr>
<tr>
<td align="center" width="260"><a href="https://github.com/ajulaybeeb"><img src="https://github.com/ajulaybeeb.png?size=200" width="100" alt=""><br><b>Abu Julaybeeb</b></a><br><code>ajulaybeeb</code><br>Data · City Prices &amp; Sources</td>
<td align="center" width="260"><a href="https://github.com/Labits-go"><img src="https://github.com/Labits-go.png?size=200" width="100" alt=""><br><b>Labits</b></a><br><code>Labits-go</code><br>Backend · Claims, Verdicts &amp; Savings</td>
<td align="center" width="260"><a href="https://github.com/El-Khaleefa"><img src="https://github.com/El-Khaleefa.png?size=200" width="100" alt=""><br><b>Adam</b></a><br><code>El-Khaleefa</code><br>Quality · Testing, Real Claims &amp; Launch</td>
</tr>
</table>

## Credits and license

The code is under the [MIT license](LICENSE). The data and photos keep their own licenses.

- **City prices:** Nostos (Navoy), nomad-cities-2026, CC BY 4.0. Each figure keeps its own source.
- **Lagos prices:** rent from the [Nigeria Property Centre Rent Index](https://nigeriapropertycentre.com/market-trends/average-prices/for-rent/flats-apartments/lagos?bedrooms=1), CC BY 4.0. Food and bus fares from the [National Bureau of Statistics](https://microdata.nigerianstat.gov.ng/index.php/catalog/146), Nigeria.
- **Exchange rates:** [ExchangeRate-API](https://www.exchangerate-api.com). **Weather:** [Open-Meteo](https://open-meteo.com).
- **Photos:** Wikimedia Commons. Authors and licenses are in [`data/photos.json`](data/photos.json) and shown on the page.
- **Furniture:** the chair, the plant and the flowers are from [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets), CC BY 4.0 and CC0.
- **Depth maps:** made with [MiDaS](https://github.com/isl-org/MiDaS) v2.1, MIT license.
