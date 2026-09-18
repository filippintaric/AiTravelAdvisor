const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';
const DEFAULT_MODEL = 'anthropic/claude-sonnet-5';

async function callOpenRouter(messages, tools) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error('OPENROUTER_API_KEY is not set');
  }

  const body = {
    model: process.env.OPENROUTER_MODEL || DEFAULT_MODEL,
    messages,
  };
  if (tools) body.tools = tools;

  const res = await fetch(OPENROUTER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errorBody = await res.text().catch(() => '');
    throw new Error(`OpenRouter request failed (${res.status}): ${errorBody}`);
  }

  const data = await res.json();
  const message = data.choices?.[0]?.message;
  if (!message) {
    throw new Error('OpenRouter response did not include a message');
  }

  return message;
}

function parseToolArguments(rawArguments) {
  try {
    return JSON.parse(rawArguments || '{}');
  } catch {
    return {};
  }
}

export async function getChatCompletion(messages) {
  const message = await callOpenRouter(messages);
  if (!message.content) {
    throw new Error('OpenRouter response did not include message content');
  }
  return message.content;
}

// Runs the tool-calling loop: calls the model with the given tool schemas,
// and whenever it responds asking to call one or more tools, executes them
// via `callTool(name, args)` and feeds the results back as `tool` messages,
// repeating until the model returns a normal answer (no more tool calls) or
// maxRounds is hit.
export async function getChatCompletionWithTools(messages, tools, callTool, { maxRounds = 4 } = {}) {
  let working = messages;

  for (let round = 0; round < maxRounds; round++) {
    const message = await callOpenRouter(working, tools);

    if (!message.tool_calls || message.tool_calls.length === 0) {
      return message.content || '';
    }

    const toolResults = await Promise.all(
      message.tool_calls.map(async (toolCall) => ({
        role: 'tool',
        tool_call_id: toolCall.id,
        content: JSON.stringify(
          await callTool(toolCall.function.name, parseToolArguments(toolCall.function.arguments)),
        ),
      })),
    );

    working = [...working, message, ...toolResults];
  }

  throw new Error('Exceeded max tool-call rounds without a final answer');
}
