import { useEffect, useState } from 'react';
import { getTripPlan, createTripPlan, updateTripPlan } from '../api/tripPlan.js';

const EMPTY_FORM = {
  destination: '',
  startDate: '',
  endDate: '',
  travelerCount: '',
  budgetAmount: '',
  budgetCurrency: '',
  notes: '',
};

function planToForm(plan) {
  if (!plan) return EMPTY_FORM;
  return {
    destination: plan.destination || '',
    startDate: plan.startDate || '',
    endDate: plan.endDate || '',
    travelerCount: plan.travelerCount ?? '',
    budgetAmount: plan.budget?.amount ?? '',
    budgetCurrency: plan.budget?.currency || '',
    notes: plan.notes || '',
  };
}

export default function TripPlanPanel({ conversationId, refreshKey }) {
  const [plan, setPlan] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!conversationId) {
      setPlan(null);
      setForm(EMPTY_FORM);
      return;
    }

    let cancelled = false;
    setLoading(true);
    getTripPlan(conversationId)
      .then((data) => {
        if (cancelled) return;
        setPlan(data);
        setForm(planToForm(data));
      })
      .catch((err) => console.error('Failed to load trip plan', err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [conversationId, refreshKey]);

  function handleChange(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSave() {
    const payload = {
      destination: form.destination || null,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      travelerCount: form.travelerCount === '' ? null : Number(form.travelerCount),
      budget: {
        amount: form.budgetAmount === '' ? null : Number(form.budgetAmount),
        currency: form.budgetCurrency || null,
      },
      notes: form.notes || null,
    };

    setSaving(true);
    try {
      const updated = plan
        ? await updateTripPlan(plan.id, payload)
        : await createTripPlan(conversationId, payload);
      setPlan(updated);
      setForm(planToForm(updated));
    } catch (err) {
      console.error('Failed to save trip plan', err);
    } finally {
      setSaving(false);
    }
  }

  if (!conversationId) {
    return (
      <div className="trip-plan-panel">
        <h2>Trip plan</h2>
        <p className="trip-plan-empty">Start or open a conversation to see its trip plan.</p>
      </div>
    );
  }

  return (
    <div className="trip-plan-panel">
      <h2>Trip plan</h2>
      {loading && <p className="trip-plan-empty">Loading…</p>}

      <label>
        Destination
        <input
          value={form.destination}
          onChange={(e) => handleChange('destination', e.target.value)}
          placeholder="e.g. Rome, Italy"
        />
      </label>

      <label>
        Start date
        <input
          type="date"
          value={form.startDate}
          onChange={(e) => handleChange('startDate', e.target.value)}
        />
      </label>

      <label>
        End date
        <input
          type="date"
          value={form.endDate}
          onChange={(e) => handleChange('endDate', e.target.value)}
        />
      </label>

      <label>
        Travelers
        <input
          type="number"
          min="1"
          value={form.travelerCount}
          onChange={(e) => handleChange('travelerCount', e.target.value)}
        />
      </label>

      <div className="trip-plan-budget-row">
        <label>
          Budget
          <input
            type="number"
            min="0"
            value={form.budgetAmount}
            onChange={(e) => handleChange('budgetAmount', e.target.value)}
          />
        </label>
        <label>
          Currency
          <input
            value={form.budgetCurrency}
            onChange={(e) => handleChange('budgetCurrency', e.target.value.toUpperCase())}
            placeholder="USD"
            maxLength={3}
          />
        </label>
      </div>

      <label>
        Notes
        <textarea
          value={form.notes}
          onChange={(e) => handleChange('notes', e.target.value)}
          rows={3}
        />
      </label>

      <button type="button" onClick={handleSave} disabled={saving}>
        {saving ? 'Saving…' : plan ? 'Save changes' : 'Create trip plan'}
      </button>

      {plan && plan.days.length > 0 && (
        <div className="trip-plan-days">
          <h3>Itinerary</h3>
          {plan.days.map((day) => (
            <div key={day.dayIndex} className="trip-plan-day">
              <div className="trip-plan-day-title">
                Day {day.dayIndex}
                {day.date ? ` · ${day.date}` : ''}
                {day.title ? ` — ${day.title}` : ''}
              </div>
              <ul>
                {day.activities.map((activity, i) => (
                  <li key={i}>{activity}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
