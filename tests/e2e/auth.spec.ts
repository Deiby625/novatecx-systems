import { test, expect } from '@playwright/test';
import { login } from '../helpers/ui-auth';
import { e2eDatabase } from '../helpers/e2e-database';

test('password recovery revokes browser sessions and consumes its link once', async ({ page, browser }) => {
  const pool = e2eDatabase();
  const other = await browser.newContext({ baseURL: 'http://localhost:5174' });
  const second = await other.newPage();
  const email = 'internal@example.test';
  const original = 'Synthetic-password-2026!';
  const replacement = 'Synthetic-recovered-password-2026!';
  const headers = { origin: 'http://localhost:5174' };
  const token = async () => {
    const row = (await pool.query<{ identifier: string }>(`SELECT v.identifier FROM verification v JOIN "user" u ON u.id=v.value WHERE u.email=$1 AND v.identifier LIKE 'reset-password:%' ORDER BY v.created_at DESC LIMIT 1`, [email])).rows[0];
    if (!row) throw new Error('Missing synthetic recovery token');
    return row.identifier.slice('reset-password:'.length);
  };
  try {
    await login(page, email); await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
    await login(second, email); await expect(second.getByRole('heading', { name: /Hola,/ })).toBeVisible();
    await page.goto('/recuperar-acceso');
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByRole('button', { name: 'Enviar instrucciones', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Si la cuenta está habilitada');
    const issued = await token();
    await page.goto('/restablecer?token=' + encodeURIComponent(issued));
    await page.getByLabel('Contraseña', { exact: true }).fill(replacement);
    await page.getByLabel('Confirmar contraseña').fill(replacement);
    await page.getByRole('button', { name: 'Guardar contraseña', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Contraseña actualizada');
    expect((await second.request.get('/api/v1/me')).status()).toBe(401);
    expect((await page.request.get('/api/v1/me')).status()).toBe(401);
    expect((await page.request.post('/api/auth/reset-password', { headers, data: { token: issued, newPassword: original } })).status()).toBe(400);
    await page.getByRole('link', { name: 'Volver al ingreso', exact: true }).click();
    await page.getByLabel('Correo electrónico').fill(email);
    await page.getByLabel('Contraseña', { exact: true }).fill(replacement);
    await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Hola,/ })).toBeVisible();
    const oldCookies = await page.context().cookies();
    await page.getByRole('button', { name: 'Salir', exact: true }).click();
    await expect(page).toHaveURL(/login/);
    expect((await page.request.get('/api/v1/me', { headers: { cookie: oldCookies.map(c => c.name + '=' + c.value).join('; ') } })).status()).toBe(401);
  } finally {
    try {
      await page.request.post('/api/auth/request-password-reset', { headers, data: { email } });
      const restore = await page.request.post('/api/auth/reset-password', { headers, data: { token: await token(), newPassword: original } });
      expect(restore.status()).toBe(200);
    } finally { await pool.end(); await other.close(); }
  }
});
