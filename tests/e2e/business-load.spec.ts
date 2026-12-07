import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {cpus,totalmem,platform,release} from 'node:os';
import {test,expect} from '@playwright/test';
test('business load: 20 users for five minutes per Redis availability scenario',async({browser,request})=>{
 test.skip(process.env.NOVATECX_BUSINESS_LOAD!=='1','Isolated 10k/30k/20k fixture and ten-minute run required');test.setTimeout(750000);
 const fixture=JSON.parse(readFileSync('.load-business-session.json','utf8')) as {sessions:[string,string][][];control:string};
 const clients=await Promise.all(fixture.sessions.map(async cookies=>{const context=await browser.newContext({baseURL:'http://localhost:5176',viewport:{width:1280,height:900}});await context.addCookies(cookies.map(([name,value])=>({name,value,url:'http://localhost:5176',httpOnly:true,sameSite:'Lax' as const})));const page=await context.newPage();const cdp=await context.newCDPSession(page);await cdp.send('Network.enable');await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:1250000,uploadThroughput:1250000});await page.goto('/inicio');await expect(page.getByRole('heading',{name:/Hola,/})).toBeVisible();return {context,page};}));
 const evidence='specs/002-empresas-contactos-proyectos/evidence/performance';mkdirSync(evidence,{recursive:true});const results=[];
 try{for(const mode of ['available','unavailable']){
  const response=await request.post('http://localhost:3003/__business-mode',{headers:{origin:'http://localhost:5176','x-load-control':fixture.control},data:{mode}});expect(response.ok()).toBe(true);const redis=await response.json();expect(redis.reachable).toBe(mode==='available');
  // Measure the supported SPA search interaction, not repeated cold document/asset downloads.
  const moduleNames=['companies','contacts','projects'] as const;
  const routes={companies:'empresas',contacts:'contactos',projects:'proyectos'};
  const labels={companies:'Buscar empresa',contacts:'Buscar contacto',projects:'Buscar proyecto'};
  await Promise.all(clients.map(async({page},i)=>{const module=moduleNames[i%3]!;await page.goto('/'+routes[module]);await expect(page.locator(module==='projects'?'.project-card':'.company-card').first()).toBeVisible({timeout:10000});}));
  const started=Date.now(),samples:{module:string;ms:number;ok:boolean}[]=[];
  await Promise.all(clients.map(async({page},user)=>{let iteration=user;const module=moduleNames[user%3]!;
   while(Date.now()-started<300000){const q=String(iteration%100).padStart(3,'0');const start=performance.now();let ok=false;
    try{const response=page.waitForResponse(r=>{const url=new URL(r.url());return url.pathname==='/api/v1/'+module&&url.searchParams.get('q')===q;},{timeout:10000});
     await page.getByLabel(labels[module],{exact:true}).fill(q);const result=await response;if(!result.ok())throw new Error('Failed list');const payload=await result.json();
     await expect(page.locator(module==='projects'?'.project-card':'.company-card').first()).toContainText(payload.items[0].name,{timeout:10000});ok=true;
    }catch{/* Failed samples remain in the percentile and error total. */}
    samples.push({module,ms:performance.now()-start,ok});iteration++;await page.waitForTimeout(500);
   }
  }));
  const modules=Object.fromEntries(['companies','contacts','projects'].map(module=>{const rows=samples.filter(s=>s.module===module),sorted=rows.map(s=>s.ms).sort((a,b)=>a-b);return [module,{samples:rows.length,failures:rows.filter(s=>!s.ok).length,p50Ms:sorted[Math.ceil(sorted.length*.5)-1],p95Ms:sorted[Math.ceil(sorted.length*.95)-1]}];}));const result={mode,redis,durationMs:Date.now()-started,users:20,counts:{companies:10000,contacts:30000,projects:20000},interaction:'SPA search input to matching results visible, debounce included',network:'10 Mbps / 100 ms per browser',modules,samples};results.push(result);writeFileSync(evidence+'/load-'+mode+'.json',JSON.stringify(result,null,2));console.log(JSON.stringify({mode,modules}));
 }
 const edges=[];
 for(const [i,module] of (['companies','contacts','projects'] as const).entries()){
  const page=clients[i]!.page,route={companies:'empresas',contacts:'contactos',projects:'proyectos'}[module],label={companies:'Buscar empresa',contacts:'Buscar contacto',projects:'Buscar proyecto'}[module];
  await page.goto('/'+route+'?page=200');await expect(page.getByText(/Página 200 de/)).toBeVisible();
  let start=performance.now();await page.getByRole('button',{name:'Siguiente',exact:true}).click();await expect(page.getByText(/Página 201 de/)).toBeVisible();const deepPageMs=performance.now()-start;
  start=performance.now();await page.getByLabel(label,{exact:true}).fill('sin-coincidencias-sinteticas');await expect(page.getByRole('heading',{name:module==='projects'?'No encontramos coincidencias':'Sin coincidencias',exact:true})).toBeVisible();const emptySearchMs=performance.now()-start;
  edges.push({module,deepPageMs,emptySearchMs});expect(deepPageMs).toBeLessThan(2000);expect(emptySearchMs).toBeLessThan(2000);
 }
 writeFileSync(evidence+'/edge-cases.json',JSON.stringify(edges,null,2));
 writeFileSync(evidence+'/environment.json',JSON.stringify({date:new Date().toISOString(),platform:platform(),release:release(),cpu:cpus()[0]?.model,logicalCpus:cpus().length,memoryGiB:Math.round(totalmem()/1024**3),node:process.version},null,2));for(const result of results)for(const value of Object.values(result.modules)){expect(value.failures).toBe(0);expect(value.p95Ms).toBeLessThan(2000);}
 }finally{await Promise.all(clients.map(c=>c.context.close()));}
});
