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

export async function getWeather({ location } = {}) {
  if (!location || typeof location !== 'string') {
    return { error: 'A location is required.' };
  }

  const geoRes = await fetch(
    `${GEOCODE_URL}?name=${encodeURIComponent(location)}&count=1&language=en&format=json`,
  );
  if (!geoRes.ok) {
    return { error: `Geocoding lookup failed (${geoRes.status}).` };
  }

  const geoData = await geoRes.json();
  const place = geoData.results?.[0];
  if (!place) {
    return { error: `Could not find a location matching "${location}".` };
  }

  const forecastRes = await fetch(
    `${FORECAST_URL}?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,weather_code,wind_speed_10m,relative_humidity_2m&timezone=auto`,
  );
  if (!forecastRes.ok) {
    return { error: `Weather lookup failed (${forecastRes.status}).` };
  }

  const current = (await forecastRes.json()).current;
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
