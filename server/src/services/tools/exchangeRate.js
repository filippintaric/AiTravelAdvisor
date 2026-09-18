const FRANKFURTER_URL = 'https://api.frankfurter.app/latest';

export async function getExchangeRate({ from, to, amount } = {}) {
  if (!from || !to) {
    return { error: 'Both "from" and "to" currency codes are required.' };
  }

  const fromCode = String(from).toUpperCase();
  const toCode = String(to).toUpperCase();
  const amt = amount && Number(amount) > 0 ? Number(amount) : 1;

  const params = new URLSearchParams({ amount: String(amt), from: fromCode, to: toCode });
  const res = await fetch(`${FRANKFURTER_URL}?${params.toString()}`);

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    return { error: `Exchange rate lookup failed (${res.status}): ${body}` };
  }

  const data = await res.json();
  const convertedAmount = data.rates?.[toCode];
  if (convertedAmount === undefined) {
    return {
      error: `No exchange rate available for ${fromCode} to ${toCode} (Frankfurter only covers major/ECB-tracked currencies).`,
    };
  }

  return {
    from: fromCode,
    to: toCode,
    amount: data.amount,
    convertedAmount,
    rate: convertedAmount / data.amount,
    date: data.date,
  };
}
