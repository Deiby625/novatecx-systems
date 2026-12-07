import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'../e2e',testMatch:'business-load.spec.ts',workers:1,retries:0,reporter:'list',globalTeardown:'./business-cleanup.ts',use:{baseURL:'http://localhost:5176',trace:'off'},webServer:[
 {cwd:process.cwd(),command:'pnpm exec tsx apps/api-ordenes/tests/business-load-server.ts',url:'http://127.0.0.1:3003/health/live',timeout:180000,reuseExistingServer:false},
 {cwd:process.cwd(),command:'pnpm --filter @novatecx/web exec vite preview --host 127.0.0.1 --port 5176 --strictPort',url:'http://127.0.0.1:5176',env:{NOVATECX_API_TARGET:'http://127.0.0.1:3003'},reuseExistingServer:false}
]});
