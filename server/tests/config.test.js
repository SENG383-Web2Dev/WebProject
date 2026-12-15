import { jest } from '@jest/globals';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

// Ignore the developer's actual .env file and check the path passed to dotenv.
const config = jest.fn();
jest.unstable_mockModule('dotenv', () => ({ default: { config } }));
const originalEnv = process.env;
const serverDir = fileURLToPath(new URL('../', import.meta.url));

beforeEach(() => {
  jest.resetModules();
  process.env = { NODE_ENV: 'development' };
});

afterEach(() => {
  process.env = originalEnv;
});

it('resolves settings, SQLite and uploads relative to server/ even from another directory', async () => {
  process.env.DB_PATH = './data/other.db';
  await import('../src/config.js');
  expect(config).toHaveBeenCalledWith({ path: resolve(serverDir, '.env') });
  expect(process.env.DB_PATH).toBe(resolve(serverDir, 'data/other.db'));
  expect(process.env.UPLOAD_DIR).toBe(resolve(serverDir, 'uploads'));
  expect(process.env.AI_MOCK).toBe('true');
});

it.each([
  { AI_MOCK: 'false' },
  { GEMINI_API_KEY: 'test-key' },
  { NODE_ENV: 'production' },
])('does not enable the local demo for %j', async (env) => {
  Object.assign(process.env, env, { DB_PATH: ':memory:' });
  await import('../src/config.js');
  expect(process.env.AI_MOCK).not.toBe('true');
  expect(process.env.DB_PATH).toBe(':memory:');
});
