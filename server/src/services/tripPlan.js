import { db } from '../db/index.js';

const insertTripPlanStmt = db.prepare(`
  INSERT INTO trip_plans
    (title, destination, start_date, end_date, traveler_count, budget_amount, budget_currency, notes, days, created_at, updated_at)
  VALUES
    (@title, @destination, @start_date, @end_date, @traveler_count, @budget_amount, @budget_currency, @notes, @days, @created_at, @updated_at)
`);
const updateTripPlanStmt = db.prepare(`
  UPDATE trip_plans SET
    title = @title,
    destination = @destination,
    start_date = @start_date,
    end_date = @end_date,
    traveler_count = @traveler_count,
    budget_amount = @budget_amount,
    budget_currency = @budget_currency,
    notes = @notes,
    days = @days,
    updated_at = @updated_at
  WHERE id = @id
`);
const getTripPlanByIdStmt = db.prepare(`SELECT * FROM trip_plans WHERE id = ?`);
const getConversationStmt = db.prepare(`SELECT id, trip_plan_id FROM conversations WHERE id = ?`);
const linkConversationStmt = db.prepare(`UPDATE conversations SET trip_plan_id = ? WHERE id = ?`);

function rowToJson(row) {
  if (!row) return null;

  let days = [];
  try {
    days = JSON.parse(row.days || '[]');
  } catch {
    days = [];
  }

  return {
    id: row.id,
    title: row.title,
    destination: row.destination,
    startDate: row.start_date,
    endDate: row.end_date,
    travelerCount: row.traveler_count,
    budget: { amount: row.budget_amount, currency: row.budget_currency },
    notes: row.notes,
    days,
    updatedAt: row.updated_at,
  };
}

// Merges a partial API-shaped patch onto an existing DB row (or defaults, for
// a new plan), returning the flat column values ready to bind.
function mergeRowFields(existingRow, patch) {
  const budget = patch.budget || {};
  return {
    title: patch.title !== undefined ? patch.title : (existingRow?.title ?? null),
    destination: patch.destination !== undefined ? patch.destination : (existingRow?.destination ?? null),
    start_date: patch.startDate !== undefined ? patch.startDate : (existingRow?.start_date ?? null),
    end_date: patch.endDate !== undefined ? patch.endDate : (existingRow?.end_date ?? null),
    traveler_count:
      patch.travelerCount !== undefined
        ? patch.travelerCount === null
          ? null
          : Number(patch.travelerCount)
        : (existingRow?.traveler_count ?? null),
    budget_amount:
      patch.budget !== undefined
        ? budget.amount === undefined || budget.amount === null
          ? null
          : Number(budget.amount)
        : (existingRow?.budget_amount ?? null),
    budget_currency:
      patch.budget !== undefined ? (budget.currency || null) : (existingRow?.budget_currency ?? null),
    notes: patch.notes !== undefined ? patch.notes : (existingRow?.notes ?? null),
    days: patch.days !== undefined ? JSON.stringify(patch.days) : (existingRow?.days ?? '[]'),
  };
}

// Human-readable rendering of a plan, shared by the chat system prompt (so
// the advisor sees manual edits) and the manual-edit fact extraction below.
export function formatTripPlanForPrompt(plan) {
  if (!plan) return '(no trip plan yet for this conversation)';

  const lines = [];
  if (plan.destination) lines.push(`Destination: ${plan.destination}`);
  if (plan.startDate || plan.endDate) {
    lines.push(`Dates: ${plan.startDate || 'unknown'} to ${plan.endDate || 'unknown'}`);
  }
  if (plan.travelerCount) lines.push(`Travelers: ${plan.travelerCount}`);
  if (plan.budget?.amount) {
    lines.push(`Budget: ${plan.budget.amount} ${plan.budget.currency || ''}`.trim());
  }
  if (plan.notes) lines.push(`Notes: ${plan.notes}`);
  if (plan.days?.length) {
    lines.push('Itinerary:');
    for (const day of plan.days) {
      const label = [`Day ${day.dayIndex}`, day.date, day.title].filter(Boolean).join(' - ');
      lines.push(`  ${label}: ${(day.activities || []).join(', ')}`);
    }
  }

  return lines.length > 0 ? lines.join('\n') : '(trip plan exists but has no details yet)';
}

export function getTripPlanForConversation(conversationId) {
  const conversation = getConversationStmt.get(conversationId);
  if (!conversation || !conversation.trip_plan_id) return null;
  return rowToJson(getTripPlanByIdStmt.get(conversation.trip_plan_id));
}

export function createTripPlanForConversation(conversationId, patch = {}) {
  const now = new Date().toISOString();
  const fields = mergeRowFields(null, patch);
  const info = insertTripPlanStmt.run({ ...fields, created_at: now, updated_at: now });
  linkConversationStmt.run(info.lastInsertRowid, conversationId);
  return rowToJson(getTripPlanByIdStmt.get(info.lastInsertRowid));
}

export function updateTripPlan(id, patch = {}) {
  const existing = getTripPlanByIdStmt.get(id);
  if (!existing) return null;
  const fields = mergeRowFields(existing, patch);
  updateTripPlanStmt.run({ ...fields, id, updated_at: new Date().toISOString() });
  return rowToJson(getTripPlanByIdStmt.get(id));
}
