// Writes amounts in the currency of the visitor's savings. All sums are done in US dollars.
let shown = { code: "USD", perUsd: 1 };

/** Chooses the currency for every amount from now on. */
export const showIn = (currency) => { shown = currency ?? { code: "USD", perUsd: 1 }; };
export const currencyShown = () => shown;

/** Writes an amount of any currency, such as $1,939 or ₦2,800,000. */
export function amountIn(amount, code) {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: code, currencyDisplay: "narrowSymbol", maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${Math.round(amount).toLocaleString("en-US")} ${code}`;
  }
}

/** Writes an amount given in US dollars. Converted amounts are rounded to three figures. */
export function money(usd) {
  const amount = usd * shown.perUsd;
  return amountIn(shown.code === "USD" ? amount : Number(amount.toPrecision(3)), shown.code);
}

/** The same, short enough for a small space: ₦5.21M. */
export function shortMoney(usd) {
  const amount = usd * shown.perUsd;
  if (amount < 1e6) return amountIn(amount, shown.code);
  const [size, letter] = amount >= 1e9 ? [1e9, "B"] : [1e6, "M"];
  return `${amountIn(0, shown.code).replace(/0/, () => (amount / size).toFixed(2))}${letter}`;
}
