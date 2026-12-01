// M8 AI module (SDD sections 1 and 2): the only file that calls the Gemini API.
// The API key is read from the server environment variable GEMINI_API_KEY and is never sent to the client (NFR-03).
// With AI_MOCK=true it returns a fixed summary without calling Gemini; tests and CI use this mode (FR-M8-07).
import { HttpError } from '../utils/httpError.js';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

// Can be changed with GEMINI_MODEL without a code change, for example when Google replaces the model
export const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

const REQUEST_TIMEOUT_MS = 30000;

export const MOCK_SUMMARY =
  'Mock summary (the AI service was not called). It stands in for the AI answer in tests and demos. ' +
  'The records of this week that a real summary would describe are listed below; open each one to see it. ' +
  'A summary only describes the records; it does not give a diagnosis or suggest a treatment.';

export const AI_UNAVAILABLE_MESSAGE = 'AI summary is not available right now. Please try again later.';

// 503 with a message the client can show as it is (FR-M8-08). `reason` is only for the server log.
export class AiUnavailableError extends HttpError {
  constructor(reason) {
    super(503, AI_UNAVAILABLE_MESSAGE);
    this.name = 'AiUnavailableError';
    this.reason = reason;
  }
}

export function isMockMode(env = process.env) {
  return env.AI_MOCK === 'true';
}

// The text of the first answer. Parts marked as the model's own reasoning (thought) are skipped.
function readSummaryText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) {
    return '';
  }
  return parts
    .filter((part) => typeof part?.text === 'string' && !part.thought)
    .map((part) => part.text)
    .join('')
    .trim();
}

/**
 * Sends one prompt to Gemini and returns the summary text.
 * `instructions` are the rules for the model (system instruction), `text` holds the week's records.
 * Throws AiUnavailableError when there is no API key, the request fails or times out,
 * Gemini answers with an error, or the answer has no text (for example when it was blocked).
 * `options` let tests pass their own environment and fetch function.
 */
export async function generateSummary({ instructions, text }, { env = process.env, fetchFn = globalThis.fetch } = {}) {
  if (isMockMode(env)) {
    return MOCK_SUMMARY;
  }

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AiUnavailableError('GEMINI_API_KEY is not set');
  }
  const model = env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;

  let response;
  try {
    response = await fetchFn(`${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      // The key goes in a header, not in the URL, so it does not end up in logs
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text }] }],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    throw new AiUnavailableError(`request to Gemini failed (${error.name})`);
  }

  if (!response.ok) {
    throw new AiUnavailableError(`Gemini answered with status ${response.status}`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new AiUnavailableError('Gemini answer is not valid JSON');
  }

  const summary = readSummaryText(data);
  if (!summary) {
    throw new AiUnavailableError('Gemini answer has no text');
  }
  return summary;
}
