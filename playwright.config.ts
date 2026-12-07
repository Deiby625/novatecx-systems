import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: './tests/e2e', fullyParallel: false, workers:1, forbidOnly: !!process.env.CI,
  globalTeardown:'./tests/e2e/teardown.ts',
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:5174', trace: 'off' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'webkit', use: { ...devices['iPhone 13'] } },
  ],
  webServer: [
    {command:'pnpm exec tsx apps/api-ordenes/tests/e2e-server.ts',url:'http://127.0.0.1:3001/health/ready',env:{NODE_ENV:'test'},reuseExistingServer:false,timeout:60000},
    {command:'pnpm --filter @novatecx/web exec vite --host 127.0.0.1 --port 5174 --bypass-lock',url:'http://127.0.0.1:5174',env:{NOVATECX_API_TARGET:'http://127.0.0.1:3001'},reuseExistingServer:false},
  ],
});

