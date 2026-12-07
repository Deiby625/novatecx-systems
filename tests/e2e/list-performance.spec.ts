import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { test, expect } from '@playwright/test';

test('user-visible list p95 under 10 Mbps and 100 ms latency', async ({ page, context }) => {
  test.skip(process.env.NOVATECX_LOAD_TEST !== '1', 'Requires the isolated 10,000-user load fixture and concurrent k6 run');
  test.setTimeout(120_000);
  const session = JSON.parse(readFileSync('.load-session.json', 'utf8')) as { cookies: [string, string][] };
  await context.addCookies(session.cookies.map(([name, value]) => ({ name, value, url: 'http://localhost:5175', httpOnly: true, sameSite: 'Lax' as const })));
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 100, downloadThroughput: 1_250_000, uploadThroughput: 1_250_000 });
  const durations: number[] = [];
  for (let i = 0; i < 25; i++) {
    const start = performance.now();
    await page.goto(`/usuarios?page=${i + 1}&pageSize=25`);
    await expect(page.getByText(`10000 personas · Página ${i + 1} de 400`)).toBeVisible();
    await expect(page.locator('.users-table tbody tr')).toHaveCount(25);
    durations.push(performance.now() - start);
  }
  const sorted = [...durations].sort((a, b) => a - b);
  const p95 = sorted[Math.ceil(sorted.length * 0.95) - 1]!;
  mkdirSync('test-results/load', { recursive: true });
  writeFileSync('test-results/load/ui.json', JSON.stringify({ samples: durations.length, network: '10 Mbps / 100 ms', p95Ms: p95, durationsMs: durations }, null, 2));
  console.log(`Visible list p95: ${Math.round(p95)} ms (${durations.length} samples)`);
  expect(p95).toBeLessThan(2000);
});
