import AxeBuilder from '@axe-core/playwright';
import {test,expect,type Page} from '@playwright/test';
import {existsSync,readFileSync} from 'node:fs';
import pg from 'pg';
import {assertTestDatabase} from '../helpers/database';
import {clientFixtures as f} from '../helpers/client-fixtures';
async function login(page:Page,name='a'){
 await page.goto('/login');await page.getByLabel('Correo electrónico').fill('client-'+name+'@example.test');await page.getByLabel('Contraseña',{exact:true}).fill('Synthetic-password-2026!');await page.getByRole('button',{name:'Ingresar',exact:true}).click();await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();
}
for(const width of [360,390,768,1440])test(`client published updates and download ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:850});await login(page);
 const nav=page.getByRole('navigation',{name:width<768?'Navegación móvil':'Navegación principal',exact:true});
 await expect(nav.getByRole('link')).toHaveCount(4);await expect(nav.getByRole('link',{name:'Usuarios',exact:true})).toHaveCount(0);
 await nav.getByRole('link',{name:'Mis proyectos',exact:true}).click();await expect(page.getByText('2 proyectos asignados',{exact:true})).toBeVisible();
 await expect(page.getByText('Proyecto exclusivo B')).toHaveCount(0);
 await page.getByRole('link',{name:'Ver avances de Conectividad sede central'}).click();
 await expect(page.getByRole('heading',{name:'Instalación completada',exact:true})).toBeVisible();await expect(page.getByRole('progressbar')).toHaveAttribute('value','65');
 await expect(page.getByText(/Borrador confidencial|Publicación retirada|Nota interna secreta|Personal confidencial/)).toHaveCount(0);
 const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Descargar Informe de avance.txt'}).click();
 const file=await downloaded;expect(file.suggestedFilename()).toBe('Informe de avance.txt');expect(await file.failure()).toBeNull();
 await expect(page.getByRole('button',{name:'Descargar Informe de avance.txt'})).toBeFocused();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 for(const link of await nav.getByRole('link').all()){const box=(await link.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);}
 const a11y=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();await info.attach('accessibility',{body:JSON.stringify(a11y.violations,null,2),contentType:'application/json'});expect(a11y.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:info.outputPath('client-progress-'+width+'.png'),fullPage:true});
 await page.getByRole('link',{name:'Volver a mis proyectos'}).click();await page.getByRole('link',{name:'Ver avances de Nueva sede'}).click();await expect(page.getByRole('heading',{name:'Todavía no hay avances publicados'})).toBeVisible();
 expect((await page.request.get('/api/v1/projects')).status()).toBe(403);expect((await page.request.get('/api/v1/users')).status()).toBe(403);
});
test('open client sessions lose withdrawn publications and revoked assignments, including previous download URLs',async({page,browser})=>{
 if(existsSync('.env'))process.loadEnvFile('.env');
 const {namespace}=JSON.parse(readFileSync('.e2e-schema.json','utf8')) as {namespace:string};
 if(!/^fixture_[a-f0-9]{32}$/.test(namespace))throw new Error('Invalid test namespace');
 const pool=new pg.Pool({connectionString:assertTestDatabase({...process.env,NODE_ENV:'test'}),max:1,options:'-c search_path='+namespace});
 const other=await browser.newContext({baseURL:'http://localhost:5174'}),otherPage=await other.newPage();
 try{
  await login(page);await page.goto('/cliente/proyectos/'+f.projectA);await expect(page.getByRole('heading',{name:'Instalación completada'})).toBeVisible();
  await login(otherPage,'b');
  expect((await otherPage.request.get(`/api/v1/client/projects/${f.projectA}/progress`)).status()).toBe(404);
  const url=`/api/v1/client/documents/${f.document}/content`;
  expect((await page.request.get(url)).status()).toBe(200);expect((await otherPage.request.get(url)).status()).toBe(404);
  await pool.query('UPDATE client_publication SET state=$1 WHERE id=$2',['withdrawn',f.published]);
  expect((await page.request.get(url)).status()).toBe(404);
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();await expect(page.getByRole('heading',{name:'Todavía no hay avances publicados'})).toBeVisible();await expect(page.getByRole('button',{name:'Descargar Informe de avance.txt'})).toHaveCount(0);
  await pool.query('UPDATE client_publication SET state=$1 WHERE id=$2',['published',f.published]);
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();await expect(page.getByRole('heading',{name:'Instalación completada'})).toBeVisible();
  await pool.query('UPDATE client_project SET active=false WHERE project_id=$1',[f.projectA]);
  expect((await page.request.get(url)).status()).toBe(404);
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();await expect(page.getByRole('alert')).toContainText('No pudimos consultar');await expect(page.getByRole('heading',{name:'Instalación completada'})).toHaveCount(0);
  await page.goto('/cliente/proyectos');await expect(page.getByText('1 proyecto asignado',{exact:true})).toBeVisible();await expect(page.getByRole('link',{name:'Ver avances de Conectividad sede central'})).toHaveCount(0);
 }finally{
  await pool.query('UPDATE client_publication SET state=$1 WHERE id=$2',['published',f.published]);await pool.query('UPDATE client_project SET active=true WHERE project_id=$1',[f.projectA]);await pool.end();await other.close();
 }
});
test('client with no assignments gets an empty portal without internal navigation',async({page})=>{
 await login(page,'empty');await page.goto('/cliente/proyectos');await expect(page.getByRole('heading',{name:'Aún no tienes proyectos asignados'})).toBeVisible();
 await page.goto('/usuarios');await expect(page.getByText('No tienes acceso a Usuarios.')).toBeVisible();
});
