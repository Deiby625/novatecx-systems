import {useListPosition} from '../../components/data-list/use-list-state';
import {canProject,SectionEditor} from './ProjectManagement';
import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import {useState,useEffect} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link,useParams,useSearchParams} from 'react-router-dom';
import {FolderKanban,ArrowLeft,ArrowUpRight,Layers3} from 'lucide-react';
import type {ProjectList,ProjectSection} from '@novatecx/contracts';
import {api} from '../../lib/api';
import {useMe,type Me} from '../../components/navigation/AppShell';

export function canReadProjects(me:Me){return me.globalRole==='admin'||!!me.globalPermissions?.includes('projects.read_global')||(me.user.kind==='internal'&&me.memberships.some(m=>m.permissions.includes('projects.read')));}
const labels:Record<string,string>={planned:'Planificado',active:'En curso',completed:'Finalizado',archived:'Archivado'};
function Problem({retry}:{retry?:()=>void}){return <div className="panel"><p role="alert">No pudimos consultar estos proyectos. Comprueba tu conexión y que conserves acceso al área.</p>{retry&&<Button variant="outline" className="secondary-button" onClick={retry}>Reintentar</Button>}<Link className="back-link" to="/proyectos">Volver a proyectos</Link></div>;}
export function ProjectsPage(){
 const me=useMe(),[params,setParams]=useSearchParams(),[search,setSearch]=useState(params.get('q')??'');
 const admin=me.globalRole==='admin'||!!me.globalPermissions?.includes('projects.read_global'),allowed=canReadProjects(me);
 const areas=useQuery({queryKey:['project-areas',me.user.id,me.authorizationVersion],queryFn:async({signal})=>(await api.get<{items:{id:string;name:string}[]}>('/areas',{signal})).data.items,enabled:allowed,staleTime:0});
 const choices=(areas.data??[]).filter(a=>admin||me.memberships.some(m=>m.areaId===a.id&&m.permissions.includes('projects.read')));
 const selected=params.get('area')??(admin?'':choices[0]?.id??'');
 const valid=allowed&&areas.isSuccess&&(!selected?admin:choices.some(a=>a.id===selected));
 const rawPage=Number(params.get('page')??1),page=Number.isSafeInteger(rawPage)&&rawPage>0?rawPage:1;
 const companyId=params.get('companyId')||undefined,status=params.get('status')??'all';
 const q=params.get('q')??'',pageSize=Number(params.get('size')??25),size=[10,25,50,100].includes(pageSize)?pageSize:25;
 useEffect(()=>{setSearch(q);},[q]);
 useEffect(()=>{if(search===q)return;const timer=setTimeout(()=>setParams(previous=>{const next=new URLSearchParams(previous);next.set('q',search);next.delete('page');return next;},{replace:true}),300);return()=>clearTimeout(timer);},[search,q,setParams]);
 const projects=useQuery({queryKey:['projects',me.user.id,me.authorizationVersion,selected,page,size,q,companyId,status],queryFn:async({signal})=>(await api.get<ProjectList>('/projects',{signal,params:{page,pageSize:size,q,companyId,status},headers:selected?{'X-Area-Id':selected}:{}})).data,enabled:valid,staleTime:0});
 const remember=useListPosition('projects?'+new URLSearchParams({...Object.fromEntries(params),...(selected?{area:selected}:{})}).toString(),projects.isSuccess);
 function change(key:string,value:string){const next=new URLSearchParams(params);next.set(key,value);if(key!=='page')next.delete('page');setParams(next);}
 if(!allowed)return <div className="panel"><h1>Proyectos</h1><p role="alert">Tu cuenta no tiene acceso a la consulta interna de proyectos.</p></div>;
 return <><div className="page-heading"><p className="eyebrow">OPERACIONES · NOVATECX</p><h1>Proyectos</h1><p>Consulta el trabajo de tu área en un solo lugar.</p></div>
  {canProject(me,'create')&&<Link className="back-link" to={'/proyectos/nuevo?'+params.toString()}>Crear proyecto</Link>}
  <section className="panel project-controls" aria-label="Filtros de proyectos"><div className="field"><label htmlFor="project-area">Área de trabajo</label><select id="project-area" value={selected} disabled={!areas.isSuccess} onChange={e=>change('area',e.target.value)}>{admin&&<option value="">Todas las áreas</option>}{!admin&&!choices.length&&<option value="">Sin áreas disponibles</option>}{choices.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></div><div className="field"><label htmlFor="project-search">Buscar proyecto</label><Input id="project-search" type="search" maxLength={100} placeholder="Nombre o código del proyecto" value={search} onChange={e=>setSearch(e.target.value)}/></div><label className="field">Estado<select value={status} onChange={e=>change('status',e.target.value)}><option value="all">Todos los estados</option>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label></section>
  {areas.isPending?<p role="status">Verificando tus áreas…</p>:areas.isError?<Problem retry={()=>void areas.refetch()}/>:!valid?<Problem/>:projects.isPending?<div className="panel" role="status">Cargando proyectos…</div>:projects.isError?<Problem retry={()=>void projects.refetch()}/>:projects.data&&<>
   <div className="project-list-heading"><p aria-live="polite">{projects.data.total} {projects.data.total===1?'proyecto':'proyectos'}</p><span className="project-context"><Layers3 size={16} aria-hidden="true"/>{choices.find(a=>a.id===selected)?.name??'Todas las áreas'}</span></div>
   {projects.data.items.length===0?<div className="panel project-empty"><FolderKanban size={38} aria-hidden="true"/><h2>{q?'No encontramos coincidencias':'Todavía no hay proyectos'}</h2><p>{q?'Prueba con otro nombre.':'Los proyectos disponibles para esta área aparecerán aquí.'}</p></div>:<div className="project-grid">{projects.data.items.map(p=><article className="panel project-card" key={p.id}><div className="project-card-top"><FolderKanban size={24} aria-hidden="true"/><span className="status-badge">{labels[p.status]}</span></div><h2><Link onClick={remember} to={`/proyectos/${p.id}?${new URLSearchParams({...Object.fromEntries(params),...(selected?{area:selected}:{})})}`}>{p.name}</Link></h2><p>{p.company.name}{p.code?' · '+p.code:''}</p><p>Creado el {new Date(p.createdAt).toLocaleDateString('es-CL')}</p><div className="project-sections">{p.areas.map(a=><Link key={a.id} onClick={remember} to={`/proyectos/${p.id}/areas/${a.id}?${params.toString()}`}><span>Ver apartado de {a.name}</span><ArrowUpRight size={18} aria-hidden="true"/></Link>)}</div></article>)}</div>}
   <div className="pagination"><label>Por página <select aria-label="Proyectos por página" value={size} onChange={e=>change('size',e.target.value)}>{[10,25,50,100].map(n=><option key={n}>{n}</option>)}</select></label><span>Página {projects.data.page} de {Math.max(1,Math.ceil(projects.data.total/size))}</span><div><Button variant="outline" className="secondary-button" disabled={projects.data.page<=1||projects.isFetching} onClick={()=>change('page',String(projects.data!.page-1))}>Anterior</Button><Button variant="outline" className="secondary-button" disabled={projects.data.page*size>=projects.data.total||projects.isFetching} onClick={()=>change('page',String(projects.data!.page+1))}>Siguiente</Button></div></div>
  </>}
 </>;
}
export function AreaProject(){
 const me=useMe(),{id,areaId}=useParams(),[params]=useSearchParams();
 const section=useQuery({queryKey:['project-section',me.user.id,me.authorizationVersion,id,areaId],queryFn:async({signal})=>(await api.get<ProjectSection>(`/projects/${id}/areas/${areaId}`,{signal,headers:{'X-Area-Id':areaId}})).data,enabled:canReadProjects(me),staleTime:0});
 return <><Link className="back-link" to={'/proyectos?'+params.toString()}><ArrowLeft size={18} aria-hidden="true"/>Volver a proyectos</Link>{!canReadProjects(me)||section.isError?<Problem retry={()=>void section.refetch()}/>:section.isPending?<p role="status">Consultando el apartado…</p>:<><div className="page-heading"><p className="eyebrow">APARTADO · {section.data.area.name}</p><h1>{section.data.project.name}</h1><p>Información del proyecto para tu área de trabajo.</p></div><section className="panel"><h2>{section.data.area.name}</h2><dl className="project-details"><div><dt>Estado del proyecto</dt><dd>{labels[section.data.project.status]}</dd></div><div><dt>Fecha de creación</dt><dd>{new Date(section.data.project.createdAt).toLocaleDateString('es-CL')}</dd></div></dl><SectionEditor key={section.data.version} section={section.data}/><Link className="back-link" to={`/proyectos/${id}?${new URLSearchParams({...Object.fromEntries(params),area:areaId??''})}`}>Ver información general y contactos</Link></section></>}</>;
}
