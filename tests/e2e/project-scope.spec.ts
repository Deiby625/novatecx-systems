import AxeBuilder from '@axe-core/playwright';
import {test,expect} from '@playwright/test';
import {projectFixtures as f} from '../helpers/project-fixtures';
for(const width of [360,390,768,1440])test(`project scope, paging and area switch ${width}px`,async({page},info)=>{
 await page.setViewportSize({width,height:850});await page.goto('/login');
 await page.getByLabel('Correo electrónico').fill('projects@example.test');await page.getByLabel('Contraseña',{exact:true}).fill('Synthetic-password-2026!');await page.getByRole('button',{name:'Ingresar',exact:true}).click();
 const nav=page.getByRole('navigation',{name:width<768?'Navegación móvil':'Navegación principal',exact:true});
 await nav.getByRole('link',{name:'Proyectos',exact:true}).click();
 // Keep pagination assertions isolated from projects created by other end-to-end journeys.
 await page.goto('/proyectos?companyId='+f.company);
 const areas=(await(await page.request.get('/api/v1/areas')).json()).items as {id:string;code:string}[];
 const network=areas.find(a=>a.code==='networks')!.id,electrical=areas.find(a=>a.code==='electrical')!.id;
 await page.getByLabel('Área de trabajo').selectOption(network);await expect(page.getByText('12 proyectos',{exact:true})).toBeVisible();
 await page.getByLabel('Proyectos por página').selectOption('10');await expect(page.locator('.project-card')).toHaveCount(10);
 await page.getByRole('button',{name:'Siguiente',exact:true}).click();await expect(page.locator('.project-card')).toHaveCount(2);
 await page.getByRole('button',{name:'Anterior',exact:true}).click();await expect(page.locator('.project-card')).toHaveCount(10);
 await page.getByLabel('Buscar proyecto').fill('compartido');await expect(page.getByText('1 proyecto',{exact:true})).toBeVisible();
 await page.getByRole('link',{name:'Ver apartado de Redes',exact:true}).click();await expect(page.getByRole('heading',{name:'Proyecto compartido'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'Redes',exact:true})).toBeVisible();await expect(page.getByText('Eléctrica',{exact:true})).toHaveCount(0);
 await page.getByRole('link',{name:'Volver a proyectos',exact:true}).click();await expect(page.getByLabel('Buscar proyecto')).toHaveValue('compartido');
 await page.getByLabel('Área de trabajo').selectOption(electrical);await expect(page.getByRole('link',{name:'Ver apartado de Eléctrica'})).toBeVisible();await expect(page.getByRole('link',{name:'Ver apartado de Redes'})).toHaveCount(0);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 for(const link of await nav.getByRole('link').all()){const box=(await link.boundingBox())!;expect(box.height).toBeGreaterThanOrEqual(44);expect(box.width).toBeGreaterThanOrEqual(44);}
 const a11y=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa','wcag22aa']).analyze();await info.attach('accessibility',{body:JSON.stringify(a11y.violations,null,2),contentType:'application/json'});expect(a11y.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))).toEqual([]);
 await page.screenshot({path:info.outputPath('projects-'+width+'.png'),fullPage:true});
 if(width===360){
  let release!:()=>void,arrived!:()=>void;
  const gate=new Promise<void>(resolve=>{release=resolve;}),started=new Promise<void>(resolve=>{arrived=resolve;});
  await page.route('**/api/v1/projects?**',async route=>{
   if(route.request().headers()['x-area-id']!==network){await route.continue();return;}
   const response=await route.fetch();arrived();await gate;
   try{await route.fulfill({response});}catch{/* Switching areas may have already aborted this request. */}
  });
  await page.getByLabel('Área de trabajo').selectOption(network);await started;
  await page.getByLabel('Área de trabajo').selectOption(electrical);
  await expect(page.getByRole('link',{name:'Ver apartado de Eléctrica'})).toBeVisible();
  release();await page.unrouteAll({behavior:'wait'});
  await expect(page.getByRole('link',{name:'Ver apartado de Redes'})).toHaveCount(0);
  await expect(page.getByRole('link',{name:'Ver apartado de Eléctrica'})).toBeVisible();
 }
 const path=`/api/v1/test-fixtures/projects/${f.shared}/areas/${network}/`;
 const headers={'X-Area-Id':network};
 const records=await page.request.get(path+'records',{headers});expect(records.status()).toBe(200);expect(await records.json()).toEqual({items:[{id:f.networkFile}],total:1});
 expect(await(await page.request.get(path+f.networkFile,{headers})).text()).toBe('Contenido privado Redes');
 expect((await page.request.get(path+f.electricalFile,{headers})).status()).toBe(404);
 expect((await page.request.get(`/api/v1/projects/${f.hidden}/areas/${network}`,{headers})).status()).toBe(404);
 expect((await page.request.get('/api/v1/projects',{headers:{'X-Area-Id':'00000000-0000-4000-8000-000000000001'}})).status()).toBe(404);
});
