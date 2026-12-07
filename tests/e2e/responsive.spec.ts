import {test,expect} from '@playwright/test';
import {login} from '../helpers/ui-auth';
for(const width of [360,390,768,1440])test(`navigation, focus and reserved space ${width}px`,async({page})=>{
 await page.setViewportSize({width,height:850});await login(page,'internal@example.test');await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();
 const nav=page.getByRole('navigation',{name:width<768?'Navegación móvil':'Navegación principal',exact:true});await nav.getByRole('link',{name:'Más',exact:true}).click();await expect(page.getByRole('main')).toBeFocused();
 await expect(page.getByRole('heading',{name:'Más opciones'})).toBeVisible();await expect(page.getByRole('link',{name:'Permisos por rol'})).toHaveCount(0);
 await nav.getByRole('link',{name:'Perfil',exact:true}).click();await expect(page.getByLabel('Nombre completo')).toBeVisible();
 for(const control of await nav.getByRole('link').all()){const box=(await control.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);}
 if(width<768){
  expect(await page.locator('.workspace-main').evaluate(el=>parseFloat(getComputedStyle(el).paddingBottom))).toBeGreaterThanOrEqual(100);
  await page.getByLabel('Nombre completo').focus();
  await page.evaluate(()=>{Object.defineProperty(window.visualViewport!,'height',{configurable:true,value:400});window.visualViewport!.dispatchEvent(new Event('resize'));});
  await expect(nav).toBeHidden();await expect(page.getByLabel('Nombre completo')).toBeFocused();
  await page.evaluate(()=>{Object.defineProperty(window.visualViewport!,'height',{configurable:true,value:850});window.visualViewport!.dispatchEvent(new Event('resize'));});await expect(nav).toBeVisible();
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));const last=page.getByRole('button',{name:'Cerrar sesión',exact:true}).last();const box=await last.boundingBox(),bar=await nav.boundingBox();expect(box!.y+box!.height).toBeLessThanOrEqual(bar!.y);
 }else{await page.getByRole('button',{name:'Contraer menú'}).click();await expect(page.getByRole('button',{name:'Expandir menú'})).toBeVisible();}
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('mobile navigation follows rotation and does not mistake zoom for a keyboard',async({page})=>{
 await page.setViewportSize({width:740,height:390});await login(page,'internal@example.test');
 await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();
 await page.setViewportSize({width:390,height:850});
 const nav=page.getByRole('navigation',{name:'Navegación móvil',exact:true});
 await nav.getByRole('link',{name:'Perfil',exact:true}).click();
 const input=page.getByLabel('Nombre completo');await input.focus();
 await page.evaluate(()=>{Object.defineProperty(window.visualViewport!,'height',{configurable:true,value:400});window.visualViewport!.dispatchEvent(new Event('resize'));});
 await expect(nav).toBeHidden();
 await page.evaluate(()=>{Object.defineProperty(window.visualViewport!,'scale',{configurable:true,value:2});window.visualViewport!.dispatchEvent(new Event('resize'));});
 await expect(nav).toBeVisible();
 await page.evaluate(()=>{Object.defineProperty(window.visualViewport!,'scale',{configurable:true,value:1});Object.defineProperty(window.visualViewport!,'height',{configurable:true,value:850});window.visualViewport!.dispatchEvent(new Event('resize'));});
 await expect(nav).toBeVisible();await expect(input).toBeFocused();
});
