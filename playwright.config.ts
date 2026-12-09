import { defineConfig, devices } from '@playwright/test'

const origin = 'http://127.0.0.1:4173'
const baseURL = `${origin}/private-story/`

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    {
      name: 'chromium-android',
      use: { ...devices['Pixel 7'] },
    },
    {
      name: 'webkit-ios',
      use: { ...devices['iPhone 13'] },
    },
    {
      name: 'chromium-desktop',
      testMatch: '**/cinema.spec.ts',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --host 127.0.0.1 --port 4173 --ignore-lock',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
})
