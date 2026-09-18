export async function getSettings() {
  const res = await fetch('/api/settings');
  if (!res.ok) {
    throw new Error(`Failed to load settings: ${res.status}`);
  }
  return res.json();
}

export async function updateSettings(systemPrompt) {
  const res = await fetch('/api/settings', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ systemPrompt }),
  });
  if (!res.ok) {
    throw new Error(`Failed to save settings: ${res.status}`);
  }
  return res.json();
}
