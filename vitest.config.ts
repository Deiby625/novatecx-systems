import { defineConfig } from 'vitest/config';
import { existsSync } from 'node:fs';
if (existsSync('.env')) process.loadEnvFile('.env');
export default defineConfig({ test: { projects: [
  { test: { name: 'unit', include: ['tests/unit/**/*.test.ts', 'apps/**/tests/unit/**/*.test.ts'], environment: 'node' } },
  // Avoid competing password hashes/bulk fixtures starving 100 ms dependency deadlines.
  // Concurrency scenarios still launch simultaneous requests inside their individual tests.
  { test: { name: 'integration', fileParallelism:false, include: ['tests/integration/**/*.test.ts', 'apps/**/tests/integration/**/*.test.ts','apps/**/tests/contract/**/*.test.ts'], environment: 'node', env: { NODE_ENV: 'test' }, testTimeout: 15000 } },
] } });

