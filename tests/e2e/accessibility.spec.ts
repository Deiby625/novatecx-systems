import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {enrollAdmin} from '../helpers/ui-auth';
for(const width of [360,390,768,1440])test(`accessible admin forms and keyboard ${width}px`,async({page},info)=>{
 // Five axe scans plus enrollment and keyboard flows; keep individual assertions bounded.
 test.setTimeout(60000);
 await page.setViewportSize({width,height:850});
 async function audit(name:string){const result=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();await info.attach(name,{body:JSON.stringify(result.violations,null,2),contentType:'application/json'});expect(result.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);}
 await page.goto('/login');await audit('login');await enrollAdmin(page,`a11y${width}@example.test`);
 await page.goto('/usuarios');await expect(page.getByRole('heading',{name:'Usuarios y accesos'})).toBeVisible();await audit('users');
 await page.getByRole('button',{name:'Invitar persona'}).click();await page.getByRole('button',{name:'Enviar invitación'}).click();
 await expect(page.getByLabel('Nombre completo')).toHaveAttribute('aria-invalid','true');await expect(page.getByText('Ingresa el nombre completo.')).toBeVisible();await expect(page.getByLabel('Nombre completo')).toBeFocused();await audit('invitation-errors');
 await page.getByLabel('Nombre completo').fill('Nombre conservado');await page.getByLabel('Correo electrónico').fill('fixture@example.test');
 await page.route('**/api/v1/invitations',route=>route.fulfill({status:503,json:{error:{code:'UNAVAILABLE'}}}));await page.getByRole('button',{name:'Enviar invitación'}).click();await expect(page.getByRole('alert')).toContainText('No pudimos');await expect(page.getByLabel('Nombre completo')).toHaveValue('Nombre conservado');
 await page.getByRole('button',{name:'Cerrar formulario'}).click();await page.getByRole('textbox',{name:'Buscar usuarios'}).fill('Equipo internal');await expect(page.getByText('1 personas · Página 1 de 1')).toBeVisible();
 await page.locator(width<768?'.user-cards a':'.users-table tbody a').first().click();await expect(page.getByRole('heading',{name:'Equipo internal'})).toBeVisible();
 const trigger=page.getByRole('button',{name:'Desactivar cuenta',exact:true});await trigger.focus();await page.keyboard.press('Enter');
 const dialog=page.getByRole('dialog',{name:'Desactivar cuenta'});await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Cancelar'})).toBeFocused();await expect(dialog).toHaveAttribute('aria-describedby',/.+/);await audit('confirmation');await page.screenshot({path:info.outputPath('confirmation-'+width+'.png')});
 await page.keyboard.press('Shift+Tab');await expect(dialog.getByRole('button',{name:'Confirmar'})).toBeFocused();await page.keyboard.press('Tab');await expect(dialog.getByRole('button',{name:'Cancelar'})).toBeFocused();await page.keyboard.press('Escape');await expect(trigger).toBeFocused();
 await page.evaluate(()=>window.scrollTo(0,0));
 await page.screenshot({path:info.outputPath('accessible-detail-'+width+'.png'),fullPage:true});
 await page.screenshot({path:info.outputPath('viewport-detail-'+width+'.png')});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.goto('/perfil');await expect(page.getByRole('heading',{name:'Sesiones abiertas'})).toBeVisible();await audit('profile');
});
