import {expect,type Page} from '@playwright/test';
import {totp} from '../../apps/api-ordenes/tests/helpers/auth';
export async function login(page:Page,email:string){await page.goto('/login');await page.getByLabel('Correo electrónico').fill(email);await page.getByLabel('Contraseña',{exact:true}).fill('Synthetic-password-2026!');await page.getByRole('button',{name:'Ingresar',exact:true}).click();}
export async function enrollAdmin(page:Page,email:string){
 await login(page,email);await expect(page.getByRole('heading',{name:'Protege tu cuenta'})).toBeVisible();
 await page.getByLabel('Contraseña actual').fill('Synthetic-password-2026!');
 const response=page.waitForResponse(r=>r.url().endsWith('/two-factor/enable')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Configurar autenticador',exact:true}).click();const data=await(await response).json();
 await page.getByLabel('Ya guardé mis códigos').check();await page.getByLabel('Código de verificación',{exact:true}).fill(totp(data.totpURI));await page.getByRole('button',{name:'Verificar',exact:true}).click();
 await page.getByRole('button',{name:'Continuar al inicio'}).click();await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();
}
