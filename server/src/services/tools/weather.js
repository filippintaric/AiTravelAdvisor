import { fetchJson } from './fetchJson.js';

const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

// WMO weather interpretation codes, per Open-Meteo's docs.
const WEATHER_CODE_DESCRIPTIONS = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snow fall',
  73: 'Moderate snow fall',
  75: 'Heavy snow fall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

const UNAVAILABLE_MESSAGE =
  'The live weather service could not be reached ({reason}). Tell the traveler live weather data is temporarily unavailable right now and suggest they check again shortly or look it up themselves, rather than guessing at conditions.';

export async function getWeather({ location } = {}) {
  if (!location || typeof location !== 'string') {
    return { error: 'A location is required.' };
  }

  const geo = await fetchJson(
    `${GEOCODE_URL}?name=${encodeURIComponent(location)}&count=1&language=en&format=json`,
  );
  if (!geo.ok) {
    return { error: UNAVAILABLE_MESSAGE.replace('{reason}', geo.error) };
  }

  const place = geo.data.results?.[0];
  if (!place) {
    return { error: `Could not find a location matching "${location}".` };
  }

  const forecast = await fetchJson(
    `${FORECAST_URL}?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m&timezone=auto`,
  );
  if (!forecast.ok) {
    return { error: UNAVAILABLE_MESSAGE.replace('{reason}', forecast.error) };
  }

  const current = forecast.data.current;
  if (!current) {
    return { error: 'Weather data unavailable for this location.' };
  }

  return {
    location: [place.name, place.admin1, place.country].filter(Boolean).join(', '),
    temperatureC: current.temperature_2m,
    windSpeedKmh: current.wind_speed_10m,
    humidityPercent: current.relative_humidity_2m,
    conditions: WEATHER_CODE_DESCRIPTIONS[current.weather_code] || 'Unknown',
    observedAt: current.time,
  };
}
