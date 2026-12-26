import { defineConfig, devices } from '@playwright/test'

export const DEMO = 'http://localhost:4181'
export const REAL = 'http://localhost:4182'
const { userAgent, isMobile, hasTouch, deviceScaleFactor } = devices['Pixel 7']

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  expect: { timeout: 6000 },
  reporter: [['list']],
  use: {
    userAgent,
    isMobile,
    hasTouch,
    deviceScaleFactor,
    viewport: { width: 390, height: 844 },
    baseURL: REAL,
    locale: 'pt-PT',
    timezoneId: 'Africa/Maputo',
    actionTimeout: 8000,
    trace: 'on-first-retry',
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: [
    {
      command: 'npx vite preview --outDir dist-demo --port 4181 --strictPort --bypass-lock',
      url: DEMO,
      reuseExistingServer: false,
    },
    { command: 'npx vite preview --port 4182 --strictPort --bypass-lock', url: REAL, reuseExistingServer: false },
  ],
})
