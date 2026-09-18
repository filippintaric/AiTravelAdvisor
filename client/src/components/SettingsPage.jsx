import { useEffect, useState } from 'react';
import { getSettings, updateSettings } from '../api/settings.js';

export default function SettingsPage() {
  const [systemPrompt, setSystemPrompt] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    getSettings()
      .then((data) => {
        setSystemPrompt(data.systemPrompt);
        setUpdatedAt(data.updatedAt);
      })
      .catch((err) => console.error('Failed to load settings', err))
      .finally(() => setLoading(false));
  }, []);

  async function handleSave() {
    setSaving(true);
    setStatusMessage('');
    try {
      const data = await updateSettings(systemPrompt);
      setUpdatedAt(data.updatedAt);
      setStatusMessage('Saved — this takes effect on the very next message, no restart needed.');
    } catch (err) {
      console.error('Failed to save settings', err);
      setStatusMessage('Failed to save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="settings-page">
      <h2>Advisor system prompt</h2>
      <p className="settings-hint">
        This defines the advisor's persona and instructions for every conversation. Changes apply
        immediately to the next message sent.
      </p>

      {loading ? (
        <p className="trip-plan-empty">Loading…</p>
      ) : (
        <>
          <textarea
            className="settings-textarea"
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            rows={16}
          />
          <div className="settings-actions">
            <button type="button" onClick={handleSave} disabled={saving || !systemPrompt.trim()}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {updatedAt && (
              <span className="settings-updated">
                Last updated: {new Date(updatedAt).toLocaleString()}
              </span>
            )}
          </div>
          {statusMessage && <p className="settings-status">{statusMessage}</p>}
        </>
      )}
    </div>
  );
}
