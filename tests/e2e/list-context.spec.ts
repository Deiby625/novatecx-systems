import {test,expect} from '@playwright/test';
import {enrollAdmin,login} from '../helpers/ui-auth';
import {e2eDatabase} from '../helpers/e2e-database';
test('list URL, debounce, restoration, errors and late responses across logout',async({page})=>{
 await enrollAdmin(page,'list-context@example.test');await page.goto('/usuarios?page=999&pageSize=10');await expect(page.getByText(/personas · Página/)).toBeVisible();
 await expect(page).not.toHaveURL(/page=999/);
 const pool=e2eDatabase(),changed=await pool.query<{id:string;name:string}>(`SELECT id,name FROM "user" WHERE email in ('person20@example.test','person21@example.test','person22@example.test','person23@example.test','person24@example.test','person25@example.test')`);
 try{
  await page.goto('/usuarios?q=Persona&page=3&pageSize=10');await expect(page.getByText('26 personas · Página 3 de 3')).toBeVisible();
  await pool.query(`UPDATE "user" SET name='Fuera del filtro' WHERE id=ANY($1::text[])`,[changed.rows.map(row=>row.id)]);
  await page.reload();await expect(page.getByText('20 personas · Página 2 de 2')).toBeVisible();await expect(page).toHaveURL(/page=2/);
 }finally{for(const row of changed.rows)await pool.query('UPDATE "user" SET name=$1 WHERE id=$2',[row.name,row.id]);await pool.end();}
 await page.goto('/usuarios?pageSize=10');await expect(page.getByText(/personas · Página/)).toBeVisible();
 const calls:string[]=[];page.on('request',r=>{if(r.url().includes('/api/v1/users?'))calls.push(r.url());});
 const search=page.getByRole('textbox',{name:'Buscar usuarios'});await search.pressSequentially('Persona 0',{delay:20});await expect(page.getByText('10 personas · Página 1 de 1')).toBeVisible();expect(calls.filter(url=>new URL(url).searchParams.get('q'))).toHaveLength(1);
 await page.locator('.users-table tbody a').last().click();await page.getByRole('link',{name:'Volver al equipo'}).click();await expect(search).toHaveValue('Persona 0');await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(0);
 await page.locator('.users-table tbody a').first().click();await expect(page.getByRole('heading',{name:'Persona 00'})).toBeVisible();
 await page.route('**/api/v1/users/*',route=>route.fulfill({status:404,json:{error:{code:'NOT_FOUND'}}}));
 await page.evaluate(()=>window.dispatchEvent(new Event('visibilitychange')));await page.getByRole('link',{name:'Volver al equipo'}).click();await page.locator('.users-table tbody a').first().click();
 await expect(page.getByRole('alert')).toBeVisible();await expect(page.getByRole('heading',{name:'Persona 00'})).toHaveCount(0);
 await page.unrouteAll();await page.goto('/usuarios');await expect(page.getByText(/personas · Página/)).toBeVisible();
 let arrive!:()=>void,release!:()=>void;const started=new Promise<void>(r=>{arrive=r;}),gate=new Promise<void>(r=>{release=r;});
 await page.route('**/api/v1/users?**',async route=>{const response=await route.fetch();arrive();await gate;try{await route.fulfill({response});}catch{/* Cancelled by logout. */}});
 await search.fill('Persona');await started;await page.getByRole('button',{name:'Salir',exact:true}).click();await expect(page).toHaveURL(/login/);release();await page.unrouteAll({behavior:'wait'});
 await login(page,'client-empty@example.test');await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();await page.goto('/usuarios');await expect(page.getByText('No tienes acceso a Usuarios.')).toBeVisible();await expect(page.getByText('Persona 00',{exact:true})).toHaveCount(0);
});
