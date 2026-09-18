export async function getTripPlan(conversationId) {
  const res = await fetch(`/api/conversations/${conversationId}/trip-plan`);
  if (!res.ok) {
    throw new Error(`Failed to load trip plan: ${res.status}`);
  }
  return res.json();
}

export async function createTripPlan(conversationId, fields) {
  const res = await fetch('/api/trip-plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ conversationId, ...fields }),
  });
  if (!res.ok) {
    throw new Error(`Failed to create trip plan: ${res.status}`);
  }
  return res.json();
}

export async function updateTripPlan(id, fields) {
  const res = await fetch(`/api/trip-plans/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  });
  if (!res.ok) {
    throw new Error(`Failed to update trip plan: ${res.status}`);
  }
  return res.json();
}
