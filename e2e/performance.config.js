import { defineConfig } from '@playwright/test'
import config from './playwright.config.js'

// NFR-04 is a local budget. Measure the built app, with no Vite development transforms.
export default defineConfig({
  ...config,
  testDir: './performance',
  outputDir: './test-results/performance',
  use: { ...config.use, baseURL: 'http://127.0.0.1:4173' },
  webServer: [
    { ...config.webServer[0], command: 'node scripts/start-api.js --performance' },
    {
      cwd: '../client',
      command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --strictPort',
      url: 'http://127.0.0.1:4173',
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
