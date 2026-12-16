// WEB-72: Tests for the request limit of the API (API_RATE_LIMIT)
import { jest } from '@jest/globals';
import request from 'supertest';

describe('API rate limit', () => {
  const previousLimit = process.env.API_RATE_LIMIT;

  // app.js reads API_RATE_LIMIT when it is loaded, so each test loads it again
  async function loadApp(limit) {
    if (limit === undefined) {
      delete process.env.API_RATE_LIMIT;
    } else {
      process.env.API_RATE_LIMIT = limit;
    }
    jest.resetModules();
    const { default: app } = await import('../src/app.js');
    return app;
  }

  afterAll(() => {
    if (previousLimit === undefined) {
      delete process.env.API_RATE_LIMIT;
    } else {
      process.env.API_RATE_LIMIT = previousLimit;
    }
  });

  it('allows 300 requests in 15 minutes when API_RATE_LIMIT is not set or not a number', async () => {
    for (const limit of [undefined, 'many']) {
      const response = await request(await loadApp(limit)).get('/api/children');
      expect(response.headers['ratelimit-policy']).toBe('300;w=900');
    }
  });

  it('answers 429 with a message after API_RATE_LIMIT requests', async () => {
    const app = await loadApp('2');
    // Requests without a token get 401, but they count too
    expect((await request(app).get('/api/children')).status).toBe(401);
    expect((await request(app).get('/api/children')).status).toBe(401);

    const blocked = await request(app).get('/api/children');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ error: 'Too many API requests. Please try again later.' });
  });
});
