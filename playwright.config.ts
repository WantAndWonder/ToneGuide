import { defineConfig } from '@playwright/test'

const baseURL = 'http://127.0.0.1:4173/toneguide/'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 45000,
  use: { baseURL, channel: process.env.CHROME_CHANNEL, trace: 'retain-on-failure' },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --base=/toneguide/ --port 4173 --strictPort',
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
})
