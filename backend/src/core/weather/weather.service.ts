/**
 * Weather Service
 * Uses OpenWeather One Call API 3.0.
 * Returns current weather + 7-day forecast.
 *
 * Set `WEATHER_DISABLED=1` to skip all outbound OpenWeather calls (e.g. missing key in prod).
 * 401/403 from OpenWeather open a process-wide circuit: no further requests until restart.
 */

const OPENWEATHER_URL = 'https://api.openweathermap.org/data/3.0/onecall';

export interface WeatherCurrent {
  temperature: number;
  description: string;
  rainProbability?: number;
}

export interface WeatherForecastDay {
  date: string;
  min: number;
  max: number;
  rainProbability: number;
  description: string;
  icon: string;
}

export interface WeatherResult {
  current: WeatherCurrent;
  forecast: WeatherForecastDay[];
}

const CACHE_TTL_MS = 15 * 60 * 1000;
const roundCoord = (n: number) => Math.round(n * 1000) / 1000;
function cacheKey(lat: number, lon: number) {
  return `${roundCoord(lat)},${roundCoord(lon)}`;
}

const resultCache = new Map<
  string,
  { value: WeatherResult | null; expiresAt: number }
>();
const inFlight = new Map<string, Promise<WeatherResult | null>>();

/** After 401/403, do not call OpenWeather again (invalid/missing subscription). */
let openWeatherCircuitOpen = false;
let loggedMissingOpenWeatherKey = false;
let loggedOpenWeatherHttpAuth = false;

/** Legacy shape for backward compatibility (temperature, rainProbability, description) */
export interface WeatherResultLegacy {
  temperature: number;
  rainProbability: number;
  description: string;
}

function toDateString(dt: number): string {
  const d = new Date(dt * 1000);
  return d.toISOString().split('T')[0];
}

/**
 * Fetches current weather and 7-day forecast for given coordinates.
 * Requires OPENWEATHER_API_KEY in env.
 * One Call 3.0 requires separate subscription: https://openweathermap.org/api/one-call-3
 */
function isWeatherDisabledByEnv(): boolean {
  const v = (process.env.WEATHER_DISABLED ?? process.env.OPENWEATHER_DISABLED ?? '')
    .trim()
    .toLowerCase();
  return v === '1' || v === 'true' || v === 'yes';
}

export async function getWeather(
  latitude: number,
  longitude: number
): Promise<WeatherResult | null> {
  if (isWeatherDisabledByEnv()) {
    return null;
  }
  if (openWeatherCircuitOpen) {
    return null;
  }

  const apiKey = process.env.OPENWEATHER_API_KEY;
  if (!apiKey?.trim()) {
    if (!loggedMissingOpenWeatherKey) {
      loggedMissingOpenWeatherKey = true;
      console.warn(
        '[Weather] OPENWEATHER_API_KEY not set; weather disabled for this process.'
      );
    }
    return null;
  }

  const key = cacheKey(latitude, longitude);
  const now = Date.now();
  const cached = resultCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const pending = inFlight.get(key);
  if (pending) {
    return pending;
  }

  const run = (async () => {
    const params = new URLSearchParams({
      lat: String(latitude),
      lon: String(longitude),
      appid: apiKey,
      units: 'metric',
      exclude: 'minutely,hourly,alerts',
    });

    const url = `${OPENWEATHER_URL}?${params.toString()}`;

    try {
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.text();
        if (res.status === 401 || res.status === 403) {
          openWeatherCircuitOpen = true;
          if (!loggedOpenWeatherHttpAuth) {
            loggedOpenWeatherHttpAuth = true;
            console.warn(
              `[Weather] OpenWeather returned ${res.status} (check OPENWEATHER_API_KEY / One Call 3.0 access). ` +
                'Further OpenWeather calls are disabled for this process. Set WEATHER_DISABLED=1 to silence. ' +
                `Body: ${body.slice(0, 200)}`
            );
          }
        } else {
          console.error('[Weather] API error:', res.status, body.slice(0, 300));
        }
        resultCache.set(key, { value: null, expiresAt: Date.now() + 60_000 });
        return null;
      }

      const data = (await res.json()) as {
      current?: {
        temp?: number;
        weather?: Array<{ description?: string; icon?: string }>;
        pop?: number;
      };
      daily?: Array<{
        dt: number;
        temp?: { min?: number; max?: number };
        pop?: number;
        weather?: Array<{ description?: string; icon?: string }>;
      }>;
    };

    const current = data.current;
    const daily = data.daily ?? [];
    const forecastDays = daily.slice(0, 7);

    const currentTemp = current?.temp ?? 0;
    const currentDesc = current?.weather?.[0]?.description ?? 'Sin datos';
    const currentPop = current?.pop;
    const firstDayPop = forecastDays[0]?.pop;
    const rainProbability = Math.round(
      ((typeof currentPop === 'number' ? currentPop : firstDayPop) ?? 0) * 100
    );

    const out: WeatherResult = {
      current: {
        temperature: Math.round(currentTemp * 10) / 10,
        description: currentDesc,
        rainProbability,
      },
      forecast: forecastDays.map((day) => ({
        date: toDateString(day.dt),
        min: Math.round((day.temp?.min ?? 0) * 10) / 10,
        max: Math.round((day.temp?.max ?? 0) * 10) / 10,
        rainProbability: Math.round((day.pop ?? 0) * 100),
        description: day.weather?.[0]?.description ?? 'Sin datos',
        icon: day.weather?.[0]?.icon ?? '',
      })),
    };
    resultCache.set(key, {
      value: out,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return out;
    } catch (err) {
      console.error('[Weather] Fetch error:', err);
      resultCache.set(key, { value: null, expiresAt: Date.now() + 60_000 });
      return null;
    } finally {
      inFlight.delete(key);
    }
  })();

  inFlight.set(key, run);
  return run;
}
