// Live facts that need no key: exchange rates and the past week's weather.
const HOUR = 3_600_000;
const saved = new Map();

// Answers are kept for a while, because the free sources ask us not to call them too often.
async function getJson(url, keepFor) {
  const old = saved.get(url);
  if (old && Date.now() - old.at < keepFor) return old.value;
  const value = await download(url).catch(() => download(url));
  saved.set(url, { at: Date.now(), value });
  return value;
}

async function download(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

export async function getRates() {
  const d = await getJson("https://open.er-api.com/v6/latest/USD", 12 * HOUR);
  if (d.result !== "success") throw new Error("exchange rates are unavailable");
  return { perUsd: d.rates, asOf: d.time_last_update_utc, credit: "https://www.exchangerate-api.com" };
}

export function toUsd(amount, currency, rates) {
  const rate = rates.perUsd[currency?.toUpperCase()];
  if (!rate) throw new RangeError(`no exchange rate for ${currency}`);
  return amount / rate;
}

const WEATHER = [
  [0, "clear sky"], [1, "mostly clear"], [2, "partly cloudy"], [3, "overcast"], [48, "fog"],
  [57, "drizzle"], [67, "rain"], [77, "snow"], [82, "rain showers"], [86, "snow showers"], [99, "thunderstorms"],
];
export const describeWeather = (code) => WEATHER.find(([max]) => code <= max)?.[1] ?? "unknown";

export async function getPastWeek(city) {
  const q = new URLSearchParams({
    latitude: city.lat, longitude: city.lng, timezone: "auto", past_days: 7, forecast_days: 1,
    daily: "weather_code,temperature_2m_max,precipitation_sum",
  });
  const { daily } = await getJson(`https://api.open-meteo.com/v1/forecast?${q}`, HOUR);
  // The last entry is today, which is still a forecast.
  return daily.time.slice(0, 7).map((date, i) => ({
    date, weather: describeWeather(daily.weather_code[i]),
    highC: daily.temperature_2m_max[i], rainMm: daily.precipitation_sum[i],
  }));
}
