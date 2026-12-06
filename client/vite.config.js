import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Send /api requests from the dev server to Express (server/.env.example PORT=5000)
    proxy: {
      '/api': 'http://localhost:5000',
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    globals: false,
    // `npm run test:coverage` (also in CI): every source file counts, tested or not
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{js,jsx}'],
      exclude: ['src/**/*.test.{js,jsx}', 'src/setupTests.js', 'src/main.jsx'],
      // NFR-05: branch coverage at least 40% at v0.2; the run fails below it
      thresholds: { branches: 40 },
    },
  },
})
