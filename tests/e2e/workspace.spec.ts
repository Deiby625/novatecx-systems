import {test,expect,type Page} from '@playwright/test';
import {totp} from '../../apps/api-ordenes/tests/helpers/auth';
const password='Synthetic-password-2026!';
async function login(page:Page,email:string){await page.goto('/login');await page.getByLabel('Correo electrónico').fill(email);await page.getByLabel('Contraseña',{exact:true}).fill(password);await page.getByRole('button',{name:'Ingresar',exact:true}).click();}
async function enroll(page:Page,email:string){
 await login(page,email);await expect(page.getByRole('heading',{name:'Protege tu cuenta'})).toBeVisible();
 await page.getByLabel('Contraseña actual').fill(password);
 const enrollment=page.waitForResponse(r=>r.url().endsWith('/two-factor/enable')&&r.request().method()==='POST');
 await page.getByRole('button',{name:'Configurar autenticador',exact:true}).click();
 const data=await (await enrollment).json();
 await expect(page.getByRole('img',{name:'Código QR para configurar tu autenticador'})).toBeVisible();
 await page.getByLabel('Ya guardé mis códigos').check();
 await page.getByLabel('Código de verificación',{exact:true}).fill(totp(data.totpURI));
 await page.getByRole('button',{name:'Verificar',exact:true}).click();
 await expect(page.getByText('Segundo factor verificado.',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Continuar al inicio'}).click();
 await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();
}
for(const width of [360,390,768,1440])test(`authenticated navigation ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:850});await enroll(page,width+'@example.test');
 const nav=page.getByRole('navigation',{name:width<768?'Navegación móvil':'Navegación principal',exact:true});
 await expect(nav).toBeVisible();await expect(nav.getByRole('link')).toHaveCount(5);
 await nav.getByRole('link',{name:'Usuarios',exact:true}).click();await expect(page.getByRole('heading',{name:'Usuarios y accesos',exact:true})).toBeVisible();
 const total=(await(await page.request.get('/api/v1/users')).json()).total;await expect(page.getByText(new RegExp(total+' personas'))).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 for(const link of await nav.getByRole('link').all())expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
 await page.screenshot({path:info.outputPath('users-'+width+'.png'),fullPage:true});
 const detailLinks=page.locator(width<768?'.user-cards a':'.users-table tbody a');await detailLinks.last().click();
 await page.getByRole('link',{name:'Volver al equipo'}).click();
 await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(200);
 await nav.getByRole('link',{name:'Perfil',exact:true}).click();await expect(page.getByLabel('Nombre completo')).toHaveValue('Equipo '+width);
 await expect(page.getByRole('heading',{name:'Sesiones abiertas'})).toBeVisible();
 await expect(page.getByText('No pudimos completar la solicitud. Intenta de nuevo.')).toHaveCount(0);
});
test('administrator invites three people, edits access and preserves filters',async({page})=>{
 test.setTimeout(60000);await enroll(page,'flow@example.test');await page.goto('/usuarios');
 const started=Date.now();
 for(let i=1;i<=3;i++){
  await page.getByRole('button',{name:'Invitar persona'}).click();await page.getByLabel('Nombre completo').fill('Invitada '+i);await page.getByLabel('Correo electrónico').fill('invited'+i+'@example.test');
  await page.getByRole('button',{name:'Enviar invitación'}).click();await expect(page.getByRole('status')).toContainText('Invitación encolada');
 }
 expect(Date.now()-started).toBeLessThan(120000);
 await page.getByRole('textbox',{name:'Buscar usuarios'}).fill('Invitada 1');await expect(page.getByText(/1 personas/)).toBeVisible();
 await page.getByRole('link',{name:'Ver perfil',exact:true}).click();await expect(page.getByRole('heading',{name:'Invitada 1',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Añadir área'}).click();await page.getByLabel('Área',{exact:true}).selectOption({label:'Redes'});await page.getByLabel('Responsabilidad').selectOption({label:'Supervisor'});await page.getByRole('button',{name:'Guardar accesos'}).click();
 await expect(page.getByLabel('Responsabilidad')).toHaveValue('supervisor');
 await page.getByRole('link',{name:'Volver al equipo'}).click();await expect(page.getByRole('textbox',{name:'Buscar usuarios'})).toHaveValue('Invitada 1');
 await page.goto('/perfil');await page.getByLabel('Nombre completo').fill('Equipo actualizado');await page.getByRole('button',{name:'Guardar nombre'}).click();await expect(page.getByRole('status')).toContainText('Nombre actualizado');
 await page.goto('/auditoria');await expect(page.getByText('user.invited',{exact:true})).toHaveCount(3);
 await page.goto('/seguridad/segundo-factor?recover=1');await page.getByLabel('Contraseña actual').fill(password);await page.getByRole('button',{name:'Generar nuevos códigos'}).click();
 await expect(page.locator('.recovery-panel li')).toHaveCount(10);await page.getByLabel('Ya guardé mis códigos').check();await page.getByRole('button',{name:'Continuar al inicio'}).click();
 await page.getByRole('button',{name:'Salir',exact:true}).click();await expect(page).toHaveURL(/\/login$/);
 expect((await page.request.get('/api/v1/me')).status()).toBe(401);
});
test('internal user sees three mobile links and cannot reach administration',async({page})=>{
 await page.setViewportSize({width:390,height:844});await login(page,'internal@example.test');await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();
 const nav=page.getByRole('navigation',{name:'Navegación móvil'});await expect(nav.getByRole('link')).toHaveCount(3);await expect(nav.getByRole('link',{name:'Usuarios'})).toHaveCount(0);
 const response=await page.request.get('/api/v1/users');expect(response.status()).toBe(403);
 await page.goto('/usuarios');await expect(page.getByText('No tienes acceso a Usuarios.')).toBeVisible();
});


