# What a Basic Month for One Person Should Include

**Author:** Bamietech (`labits-go`)  
**Date:** 2026-12-28  
**Purpose:** Define one clear, fair monthly basket for a single adult living in a city, so prices collected across different cities (for example Lagos, Porto, and Toronto) measure the same standard of living.

---

## Core Principle

A "basic month" means **living safely, independently, and productively as one adult** — not luxury travel, and not extreme survival. It should cover everything a real person must pay every single month to live and work in that city without running into hidden bills.

---

## Included Items (7 Monthly Essentials)

| # | Category | What to include (1 person / 30 days) | Low end of range | High end of range | Local-market notes |
| --- | --- | --- | --- | --- | --- |
| 1 | **Rent (Housing)** | A modest, self-contained **1-bedroom flat** (or studio/mini-flat) on a normal long-term lease. | Outside city centre | City centre | In cities where rent is paid yearly (like Lagos), divide annual rent + mandatory annual service/estate charges by 12. Exclude refundable caution deposits. |
| 2 | **Food (Groceries + Basic Meals)** | 30 days of home-cooked staples (rice/bread/grains, protein, vegetables, fruit, cooking oil, drinking water) plus occasional inexpensive local meals. | Almost all home-cooked | Groceries + a few basic local meals per week | Use local market/supermarket prices, not tourist restaurants. |
| 3 | **Local Transport** | Daily commuting for ~22–26 days plus basic errands (bus, metro, train, BRT, or standard shared transit). | Monthly public transit pass or standard bus/BRT fares | Transit pass + occasional short ride-hailing trips | Exclude car ownership, car loans, and intercity flights. |
| 4 | **Electricity & Backup Power** | Monthly grid electricity for a 1-bedroom home (lighting, fridge, fan/AC or heating depending on season). | Conservative usage | Average seasonal AC/heating usage | In cities with frequent grid outages (like Lagos), **include realistic monthly generator fuel or inverter charging costs** — otherwise the real cost is understated. |
| 5 | **Water, Gas & Basic Utilities** | Running water, cooking gas refill, refuse/waste collection, and mandatory building/estate utility fees. | Shared/basic municipal bill | Full private flat utilities | Include only recurring monthly charges. |
| 6 | **Internet & Mobile Data** | Reliable internet strong enough for daily work/calls (home broadband/fibre or high-cap 4G/5G router) plus a basic mobile SIM voice/data plan. | Basic reliable home/mobile bundle | Standard unlimited fibre + mobile plan | Essential for anyone working remotely or staying connected. |
| 7 | **Personal Care & Basic Health Buffer** | Everyday essentials (soap, toothpaste, detergent, laundry, basic haircuts) plus a modest monthly allowance for basic pharmacy items or local health cover. | Essentials + basic pharmacy buffer | Essentials + basic local health insurance | Keeps the monthly total honest — people still buy soap and basic medicine every month. |

---

## Explicitly Excluded (Keep Claims Fair)

Do **not** include these in the basic monthly total:

- **One-time moving costs:** flights, visas, airport transfers, furniture purchase, or refundable rent security deposits.
- **Discretionary / lifestyle spending:** fine dining, nightlife, alcohol, vacations, luxury shopping, streaming/gym subscriptions, or new electronics.
- **Private vehicle costs:** buying a car, car insurance, parking garages, or loan repayments.
- **Additional people:** partners, children, or family remittances (`Other Me` scores single-person claims; multi-person claims return *not enough evidence*).

---

## How This Maps to `Other Me` Verdicts

**For prices our team collects by hand, such as Lagos:**

- **Low end (`cost.low`):** 1-bedroom outside the centre + home-cooked groceries + public transit + basic utilities/power + reliable internet + essentials. Used to show the *longest* a user's savings could last.
- **High end (`cost.high`):** 1-bedroom in the centre + mixed groceries/basic meals + transit with occasional ride-hailing + full seasonal utilities/backup power + fibre internet + basic health buffer.
- **Data collection rule (for city contributors):** Every price collected for these categories must include a **public link** anyone can open, the **date checked (`YYYY-MM-DD`)**, and the **local currency figure** alongside its USD equivalent.

**For the cities already in Other Me:** the monthly total comes from an outside source, and our data does not say exactly what it includes. The high end is that total. The low end is the same total minus what you save by renting outside the centre. The rules are in [`src/verdict.mjs`](../src/verdict.mjs).
