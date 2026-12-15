import { jest } from '@jest/globals';
import {
  AI_UNAVAILABLE_MESSAGE,
  AiUnavailableError,
  DEFAULT_GEMINI_MODEL,
  MOCK_SUMMARY,
  generateSummary,
  isMockMode,
} from '../src/services/aiService.js';

const PROMPT = { instructions: 'Use only the given records.', text: 'Tasks of the week: ...' };
const REAL_MODE = { GEMINI_API_KEY: 'test-key' };

function geminiAnswer(parts, status = 200) {
  return Promise.resolve({
    ok: status >= 200 && status < 300,
    status,
    json: async () => ({ candidates: [{ content: { role: 'model', parts } }] }),
  });
}

async function expectUnavailable(promise) {
  await expect(promise).rejects.toBeInstanceOf(AiUnavailableError);
  await expect(promise).rejects.toMatchObject({ status: 503, message: AI_UNAVAILABLE_MESSAGE });
}

describe('isMockMode', () => {
  it('is on only when AI_MOCK is "true"', () => {
    expect(isMockMode({ AI_MOCK: 'true' })).toBe(true);
    expect(isMockMode({ AI_MOCK: ' TRUE ' })).toBe(true);
    expect(isMockMode({ AI_MOCK: 'false' })).toBe(false);
    expect(isMockMode({ AI_MOCK: '1' })).toBe(false);
    expect(isMockMode({})).toBe(false);
  });
});

describe('generateSummary in mock mode (FR-M8-07)', () => {
  it('returns the fixed summary without calling Gemini, even without an API key', async () => {
    const fetchFn = jest.fn();

    const summary = await generateSummary(PROMPT, { env: { AI_MOCK: 'true' }, fetchFn });

    expect(summary).toBe(MOCK_SUMMARY);
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

describe('generateSummary with Gemini', () => {
  it('sends the instructions and the records to the default model with the key in a header (NFR-03)', async () => {
    const fetchFn = jest.fn(() => geminiAnswer([{ text: 'Deniz finished one of four tasks.' }]));

    const summary = await generateSummary(PROMPT, { env: REAL_MODE, fetchFn });

    expect(summary).toBe('Deniz finished one of four tasks.');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, options] = fetchFn.mock.calls[0];
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_GEMINI_MODEL}:generateContent`
    );
    expect(url).not.toContain('test-key');
    expect(options.method).toBe('POST');
    expect(options.headers['x-goog-api-key']).toBe('test-key');
    expect(JSON.parse(options.body)).toEqual({
      system_instruction: { parts: [{ text: 'Use only the given records.' }] },
      contents: [{ role: 'user', parts: [{ text: 'Tasks of the week: ...' }] }],
    });
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  it('uses GEMINI_MODEL when it is set', async () => {
    const fetchFn = jest.fn(() => geminiAnswer([{ text: 'Summary' }]));

    await generateSummary(PROMPT, { env: { ...REAL_MODE, GEMINI_MODEL: 'gemini-3.6-flash' }, fetchFn });

    expect(fetchFn.mock.calls[0][0]).toContain('/models/gemini-3.6-flash:generateContent');
  });

  it("joins the answer's text parts and skips the model's thought parts", async () => {
    const fetchFn = jest.fn(() =>
      geminiAnswer([{ text: 'Thinking about the tasks...', thought: true }, { text: ' Part one.' }, { text: ' Part two. ' }])
    );

    await expect(generateSummary(PROMPT, { env: REAL_MODE, fetchFn })).resolves.toBe('Part one. Part two.');
  });
});

describe('generateSummary error handling (FR-M8-08)', () => {
  it('fails without calling Gemini when GEMINI_API_KEY is not set', async () => {
    const fetchFn = jest.fn();

    await expectUnavailable(generateSummary(PROMPT, { env: {}, fetchFn }));
    await expectUnavailable(generateSummary(PROMPT, { env: { AI_MOCK: 'false', GEMINI_API_KEY: '  ' }, fetchFn }));
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it.each([400, 429, 500, 503])('fails when Gemini answers with status %i', async (status) => {
    const fetchFn = jest.fn(() => geminiAnswer([], status));

    await expectUnavailable(generateSummary(PROMPT, { env: REAL_MODE, fetchFn }));
  });

  it('fails when the request cannot be sent or times out', async () => {
    const timeout = new Error('The operation was aborted due to timeout');
    timeout.name = 'TimeoutError';
    const fetchFn = jest.fn(() => Promise.reject(timeout));

    await expectUnavailable(generateSummary(PROMPT, { env: REAL_MODE, fetchFn }));
  });

  it('fails when the answer is not JSON', async () => {
    const fetchFn = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: async () => JSON.parse('<html>') })
    );

    await expectUnavailable(generateSummary(PROMPT, { env: REAL_MODE, fetchFn }));
  });

  it('fails when the answer has no text, for example when it was blocked', async () => {
    const blocked = jest.fn(() =>
      Promise.resolve({ ok: true, status: 200, json: async () => ({ promptFeedback: { blockReason: 'SAFETY' } }) })
    );
    const onlyThoughts = jest.fn(() => geminiAnswer([{ text: 'Thinking...', thought: true }]));

    await expectUnavailable(generateSummary(PROMPT, { env: REAL_MODE, fetchFn: blocked }));
    await expectUnavailable(generateSummary(PROMPT, { env: REAL_MODE, fetchFn: onlyThoughts }));
  });

  it('keeps the reason for the server log', async () => {
    const fetchFn = jest.fn(() => geminiAnswer([], 429));

    await expect(generateSummary(PROMPT, { env: REAL_MODE, fetchFn })).rejects.toMatchObject({
      reason: 'Gemini answered with status 429',
    });
  });
});
