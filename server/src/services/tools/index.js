import { getWeather } from './weather.js';
import { getExchangeRate } from './exchangeRate.js';

// OpenRouter/OpenAI-format tool schemas, sent as `tools` on the chat request
// so the model can decide for itself when live data is needed.
export const TOOL_SCHEMAS = [
  {
    type: 'function',
    function: {
      name: 'get_weather',
      description:
        'Get the current weather conditions for a location. Use this whenever the traveler asks about current or upcoming weather for a specific place - this is live data you do not otherwise have access to.',
      parameters: {
        type: 'object',
        properties: {
          location: {
            type: 'string',
            description: 'A city name, optionally with country, e.g. "Lisbon, Portugal".',
          },
        },
        required: ['location'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_exchange_rate',
      description:
        'Get the current exchange rate between two currencies. Use this whenever the traveler asks about currency conversion or current exchange rates - this is live data you do not otherwise have access to.',
      parameters: {
        type: 'object',
        properties: {
          from: {
            type: 'string',
            description: 'Three-letter ISO 4217 currency code to convert from, e.g. "USD".',
          },
          to: {
            type: 'string',
            description: 'Three-letter ISO 4217 currency code to convert to, e.g. "EUR".',
          },
          amount: {
            type: 'number',
            description: 'Amount to convert. Defaults to 1 if omitted.',
          },
        },
        required: ['from', 'to'],
      },
    },
  },
];

const HANDLERS = {
  get_weather: getWeather,
  get_exchange_rate: getExchangeRate,
};

export async function callTool(name, args) {
  const handler = HANDLERS[name];
  if (!handler) {
    return { error: `Unknown tool "${name}".` };
  }

  try {
    return await handler(args || {});
  } catch (err) {
    console.error(`Tool "${name}" failed:`, err);
    return { error: 'The tool call failed unexpectedly.' };
  }
}
