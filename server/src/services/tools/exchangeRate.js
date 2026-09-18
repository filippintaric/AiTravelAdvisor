import { fetchJson } from './fetchJson.js';

const FRANKFURTER_URL = 'https://api.frankfurter.app/latest';

const UNAVAILABLE_MESSAGE =
  'The live exchange rate service could not be reached ({reason}). Tell the traveler live exchange rate data is temporarily unavailable right now, rather than guessing at a rate.';

export async function getExchangeRate({ from, to, amount } = {}) {
  if (!from || !to) {
    return { error: 'Both "from" and "to" currency codes are required.' };
  }

  const fromCode = String(from).toUpperCase();
  const toCode = String(to).toUpperCase();
  const amt = amount && Number(amount) > 0 ? Number(amount) : 1;

  const params = new URLSearchParams({ amount: String(amt), from: fromCode, to: toCode });
  const result = await fetchJson(`${FRANKFURTER_URL}?${params.toString()}`);

  if (!result.ok) {
    // Frankfurter uses 404 for an unrecognized currency code - that's a real
    // answer ("no rate for this pair"), not the service being unreachable.
    if (result.status === 404) {
      return {
        error: `No exchange rate available for ${fromCode} to ${toCode} (Frankfurter only covers major/ECB-tracked currencies).`,
      };
    }
    return { error: UNAVAILABLE_MESSAGE.replace('{reason}', result.error) };
  }

  const convertedAmount = result.data?.rates?.[toCode];
  if (convertedAmount === undefined) {
    return {
      error: `No exchange rate available for ${fromCode} to ${toCode} (Frankfurter only covers major/ECB-tracked currencies).`,
    };
  }

  return {
    from: fromCode,
    to: toCode,
    amount: result.data.amount,
    convertedAmount,
    rate: convertedAmount / result.data.amount,
    date: result.data.date,
  };
}
