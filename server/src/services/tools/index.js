import { getWeather } from './weather.js';
import { getExchangeRate } from './exchangeRate.js';
import { getVisaRequirements } from './visaRequirements.js';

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
  {
    type: 'function',
    function: {
      name: 'get_visa_requirements',
      description:
        'Look up visa requirements for a traveler\'s nationality visiting a given destination. Use this whenever the traveler asks about visa requirements. Note: no authoritative live source is available for this - the tool will tell you that explicitly, and you must pass that caveat on to the traveler alongside your best general-knowledge answer, telling them to verify with the destination\'s embassy or official e-visa portal.',
      parameters: {
        type: 'object',
        properties: {
          nationality: {
            type: 'string',
            description: 'The traveler\'s nationality/passport country, e.g. "Croatian" or "United States".',
          },
          destination: {
            type: 'string',
            description: 'The destination country the traveler wants to visit, e.g. "Japan".',
          },
        },
        required: ['nationality', 'destination'],
      },
    },
  },
];

const HANDLERS = {
  get_weather: getWeather,
  get_exchange_rate: getExchangeRate,
  get_visa_requirements: getVisaRequirements,
};

// Mirrors each tool's declared parameters above. Defensive boundary: even if
// a future extraction/tool-schema change or an unexpected model response
// tried to pass extra fields (e.g. traveler_facts or trip-plan content),
// only these exact narrow fields - length-capped - ever reach a handler or
// an external API call. Not fixing a known leak (there isn't one today);
// making that property structural instead of incidental.
const TOOL_PARAM_SCHEMAS = {
  get_weather: { location: 'string' },
  get_exchange_rate: { from: 'string', to: 'string', amount: 'number?' },
  get_visa_requirements: { nationality: 'string', destination: 'string' },
};

const MAX_STRING_LENGTH = 200;

function sanitizeArgs(name, args) {
  const schema = TOOL_PARAM_SCHEMAS[name];
  if (!schema) return {};

  const clean = {};
  for (const [key, type] of Object.entries(schema)) {
    const optional = type.endsWith('?');
    const baseType = optional ? type.slice(0, -1) : type;
    const value = args?.[key];
    if (value === undefined || value === null) continue;

    if (baseType === 'string') {
      clean[key] = String(value).slice(0, MAX_STRING_LENGTH);
    } else if (baseType === 'number') {
      const num = Number(value);
      if (Number.isFinite(num)) clean[key] = num;
    }
  }
  return clean;
}

export async function callTool(name, args) {
  const handler = HANDLERS[name];
  if (!handler) {
    return { error: `Unknown tool "${name}".` };
  }

  try {
    return await handler(sanitizeArgs(name, args));
  } catch (err) {
    console.error(`Tool "${name}" failed:`, err);
    return { error: 'The tool call failed unexpectedly.' };
  }
}
