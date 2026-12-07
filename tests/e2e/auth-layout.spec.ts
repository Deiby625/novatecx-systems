import { test, expect } from '@playwright/test';

for (const width of [360, 390, 768, 1440]) {
  test(`login adaptable a ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 850 });
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: 'Bienvenido a tu equipo' })).toBeVisible();
    await expect(page.getByLabel('Correo electrónico')).toBeVisible();
    await expect(page.getByLabel('Contraseña', { exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: 'Novatecx Systems' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const button = await page.getByRole('button', { name: 'Ingresar', exact: true }).boundingBox();
    expect(button!.height).toBeGreaterThanOrEqual(44);
    await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
    await expect(page.getByRole('heading', { name: 'Recupera tu acceso' })).toBeVisible();
  });
}
test('invalid invitation has an accessible error without submitting secrets', async ({ page }) => {
  await page.goto('/aceptar-invitacion');
  await expect(page.getByRole('alert')).toContainText('enlace');
  await expect(page.getByRole('button', { name: 'Activar mi cuenta' })).toBeDisabled();
});
test('password visibility can be toggled without submitting the form', async ({ page }) => {
  await page.goto('/login');
  const password = page.getByLabel('Contraseña', { exact: true });
  await password.fill('local-preview-only');
  await page.getByRole('button', { name: 'Mostrar contraseña', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveValue('local-preview-only');
  await page.getByRole('button', { name: 'Ocultar contraseña', exact: true }).click();
  await expect(password).toHaveAttribute('type', 'password');
  await expect(page).toHaveURL(/\/login$/);
});
