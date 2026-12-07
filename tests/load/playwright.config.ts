import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: '../e2e', testMatch: 'list-performance.spec.ts', workers: 1, retries: 0,
  reporter: 'list', use: { baseURL: 'http://localhost:5175', trace: 'off' },
  webServer: {
    command: 'pnpm --filter @novatecx/web exec vite preview --host 127.0.0.1 --port 5175',
    url: 'http://127.0.0.1:5175', env: { NOVATECX_API_TARGET: 'http://127.0.0.1:3002' }, reuseExistingServer: false,
  },
});
