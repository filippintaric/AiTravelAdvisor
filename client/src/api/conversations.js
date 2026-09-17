export async function listConversations() {
  const res = await fetch('/api/conversations');
  if (!res.ok) {
    throw new Error(`Failed to load conversations: ${res.status}`);
  }
  return res.json();
}

export async function getConversation(id) {
  const res = await fetch(`/api/conversations/${id}`);
  if (!res.ok) {
    throw new Error(`Failed to load conversation: ${res.status}`);
  }
  return res.json();
}

export async function deleteConversation(id) {
  const res = await fetch(`/api/conversations/${id}`, { method: 'DELETE' });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Failed to delete conversation: ${res.status}`);
  }
}
