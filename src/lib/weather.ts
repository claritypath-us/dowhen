/** Hourly forecasts and place search from Open-Meteo. */
import { config } from './config';
import { cached, store } from './db';
import type { Forecast, Place } from './engine/types';

type Series = (number | null)[];
interface HourlyReply { timezone: string; hourly: { time: number[] } & Record<string, Series> }

/** With US units the service gives visibility in feet. */
const FEET_PER_MILE = 5280;
const UNITS = { temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', precipitation_unit: 'inch' };
const FIELDS = ['temperature_2m', 'apparent_temperature', 'dew_point_2m', 'relative_humidity_2m', 'cloud_cover', 'precipitation_probability', 'precipitation', 'wind_speed_10m', 'wind_gusts_10m', 'wind_speed_250hPa', 'visibility', 'uv_index'];

/** Fetch JSON, turning a refusal into a readable error. */
async function getJson<T>(url: string, query: Record<string, string>): Promise<T> {
  const response = await fetch(`${url}?${new URLSearchParams(query)}`);
  if (!response.ok) throw new Error(`The forecast service answered ${response.status}.`);
  return response.json() as Promise<T>;
}

/** Combine `size` values from `from` on; null if any is missing. */
function over(series: Series, from: number, size: number, combine: (values: number[]) => number): number | null {
  const part = series.slice(Math.max(0, from), Math.max(0, from + size));
  const known = part.filter((v): v is number => v !== null && v !== undefined);
  return known.length === size ? combine(known) : null;
}

/** Convert the service's reply into the engine's factors. Exported for tests. */
export function toForecast(reply: HourlyReply, air: HourlyReply | null, fetched: number): Forecast {
  const h = reply.hourly;
  const series = (name: string): Series => h[name] ?? [];
  const airAt = new Map(air?.hourly.time.map((t, i) => [t, air.hourly['us_aqi']?.[i] ?? null]));
  // Rain figures describe the hour before their timestamp, so hour i reads i + 1.
  const chance = series('precipitation_probability').slice(1);
  const amount = series('precipitation').slice(1);
  const at = h.time.map((_, i) => i);
  const temperature = series('temperature_2m');
  const dew = series('dew_point_2m');
  return {
    timeZone: reply.timezone,
    fetched,
    time: h.time,
    values: {
      temperature: series('apparent_temperature'),
      clouds: series('cloud_cover'),
      humidity: series('relative_humidity_2m'),
      wind: series('wind_speed_10m'),
      gusts: series('wind_gusts_10m'),
      jet_stream: series('wind_speed_250hPa'),
      uv: series('uv_index'),
      visibility: series('visibility').map((v) => (v === null ? null : v / FEET_PER_MILE)),
      dew_margin: at.map((i) => { const t = temperature[i] ?? null; const d = dew[i] ?? null; return t === null || d === null ? null : t - d; }),
      rain: at.map((i) => chance[i] ?? null),
      rain_before: at.map((i) => (i < 24 ? null : over(amount, i - 24, 24, (v) => v.reduce((a, b) => a + b, 0)))),
      rain_after: at.map((i) => over(chance, i, 24, (v) => Math.max(...v))),
      air_quality: h.time.map((t) => airAt.get(t) ?? null),
    },
  };
}

/** Coordinates to about 1 km: enough for weather, and not a home address. */
const coarse = (n: number): string => n.toFixed(2);

/** The forecast for a place, at most an hour old; an older copy when offline. */
export async function loadForecast(place: Pick<Place, 'lat' | 'lon'>): Promise<Forecast> {
  const { weather } = config;
  const where = { latitude: coarse(place.lat), longitude: coarse(place.lon), timezone: 'auto', timeformat: 'unixtime' };
  const key = `forecast-us:${where.latitude},${where.longitude}`;
  const kept = await cached<Forecast>(key).catch(() => undefined);
  if (kept && Date.now() - kept.fetched < weather.refresh_minutes * 60_000) return kept;
  try {
    const [reply, air] = await Promise.all([
      getJson<HourlyReply>(weather.forecast_url, { ...where, ...UNITS, hourly: FIELDS.join(','), past_days: '1', forecast_days: String(weather.forecast_days) }),
      // Air quality is a bonus: carry on without it.
      getJson<HourlyReply>(weather.air_quality_url, { ...where, hourly: 'us_aqi', forecast_days: String(weather.air_quality_days) }).catch(() => null),
    ]);
    const forecast = toForecast(reply, air, Date.now());
    await store(key, forecast).catch(() => undefined);
    return forecast;
  } catch (error) {
    if (kept) return kept;
    throw error;
  }
}

interface GeocodingReply { results?: { id: number; name: string; admin1?: string; country?: string; latitude: number; longitude: number; timezone: string }[] }

/** Towns and landmarks matching a name. */
export async function searchPlaces(query: string): Promise<Place[]> {
  const reply = await getJson<GeocodingReply>(config.weather.geocoding_url, { name: query, count: '6', language: 'en' });
  return (reply.results ?? []).map((r) => ({
    name: [r.name, r.admin1, r.country].filter(Boolean).join(', '),
    lat: r.latitude, lon: r.longitude,
  }));
}
