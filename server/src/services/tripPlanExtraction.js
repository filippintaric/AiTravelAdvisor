import { getChatCompletion } from './llm.js';
import { getTripPlanForConversation, createTripPlanForConversation, updateTripPlan } from './tripPlan.js';

function buildExtractionSystemPrompt() {
  const today = new Date().toISOString().slice(0, 10);
  return `You are a data-extraction assistant working behind the scenes for a travel advisor chatbot. Today's date is ${today}. Given the traveler's latest message, the advisor's reply, and the trip plan as currently recorded for this conversation, decide whether this exchange adds or changes any concrete trip-planning detail: destination, start/end dates, number of travelers, budget, notes, or a day-by-day itinerary.

When the traveler gives a partial or relative date (e.g. "June 5", "next month", "in two weeks") with no year, resolve it to the next occurrence of that date on or after today (${today}) - never a date in the past.

Respond with ONLY a JSON object, no prose, no markdown code fences, matching this shape:
{
  "hasUpdate": boolean,
  "patch": {
    "title": string,
    "destination": string,
    "startDate": "YYYY-MM-DD",
    "endDate": "YYYY-MM-DD",
    "travelerCount": number,
    "budget": { "amount": number, "currency": string },
    "notes": string,
    "days": [ { "dayIndex": number, "date": "YYYY-MM-DD" or null, "title": string, "activities": [string, ...] } ]
  }
}
Only include keys in "patch" that are new or have changed - omit anything unchanged or still unknown. If "days" is included, provide the FULL updated day list (it replaces the previous one entirely), not just the days that changed. If nothing concrete changed, respond with {"hasUpdate": false, "patch": {}}.`;
}

function parseJsonObject(content) {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

// Side-channel LLM call (same pattern as services/memory.js): after a chat
// turn, ask separately whether the trip plan should change, and apply it.
// Meant to be fired without awaiting from the chat route.
export async function extractAndApplyTripPlanUpdates({ conversationId, userMessage, assistantReply }) {
  const currentPlan = getTripPlanForConversation(conversationId);

  const messages = [
    { role: 'system', content: buildExtractionSystemPrompt() },
    {
      role: 'user',
      content: `Current trip plan: ${currentPlan ? JSON.stringify(currentPlan) : '(none yet)'}\n\nLatest exchange:\nTraveler: ${userMessage}\nAdvisor: ${assistantReply}`,
    },
  ];

  const raw = await getChatCompletion(messages);
  const result = parseJsonObject(raw);
  if (!result?.hasUpdate || !result.patch || Object.keys(result.patch).length === 0) {
    return;
  }

  if (currentPlan) {
    updateTripPlan(currentPlan.id, result.patch);
  } else {
    createTripPlanForConversation(conversationId, result.patch);
  }
}
