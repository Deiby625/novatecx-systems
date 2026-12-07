import {Button} from '../../components/ui/button';
import {useEffect,useRef,useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Link,useParams,useSearchParams} from 'react-router-dom';
import {FolderKanban,ArrowLeft,ArrowUpRight,Download,FileText,CalendarDays,RefreshCw} from 'lucide-react';
import {isAxiosError} from 'axios';
import type {ClientProjectList,ClientProgress,PublishedDocument} from '@novatecx/contracts';
import {api} from '../../lib/api';
import {useMe} from '../../components/navigation/AppShell';

function Paging({page,total,pageSize,change,busy}:{page:number;total:number;pageSize:number;change:(page:number)=>void;busy:boolean}){
 return <div className="pagination"><span>Página {page} de {Math.max(1,Math.ceil(total/pageSize))}</span><div><Button variant="outline" className="secondary-button" disabled={busy||page<=1} onClick={()=>change(page-1)}>Anterior</Button><Button variant="outline" className="secondary-button" disabled={busy||page*pageSize>=total} onClick={()=>change(page+1)}>Siguiente</Button></div></div>;
}
function Failure({retry}:{retry:()=>void}){return <div className="panel"><p role="alert">No pudimos consultar la información. Comprueba tu conexión y que conserves acceso al proyecto.</p><Button variant="outline" className="secondary-button" onClick={retry}>Reintentar</Button></div>;}
function ClientOnly(){return <div className="panel"><h1>Portal de clientes</h1><p role="alert">Esta vista está disponible para cuentas de cliente.</p><Link className="back-link" to="/inicio">Volver al inicio</Link></div>;}
function usePage(){const [params,setParams]=useSearchParams();const raw=Number(params.get('page')??1);return {page:Number.isSafeInteger(raw)&&raw>0?raw:1,change:(page:number)=>setParams(previous=>{const next=new URLSearchParams(previous);next.set('page',String(page));return next;})};}
export function ClientProjects(){
 const me=useMe(),{page,change}=usePage();
 const list=useQuery({queryKey:['client-projects',me.user.id,me.authorizationVersion,page],queryFn:async({signal})=>(await api.get<ClientProjectList>('/client/projects',{signal,params:{page,pageSize:25}})).data,enabled:me.user.kind==='client',staleTime:0,gcTime:0});
 if(me.user.kind!=='client')return <ClientOnly/>;
 return <><div className="page-heading"><p className="eyebrow">NOVATECX · PORTAL DE CLIENTES</p><h1>Mis proyectos</h1><p>Sigue las novedades que nuestro equipo comparte contigo.</p></div>{list.isPending?<div className="panel" role="status">Consultando tus proyectos…</div>:list.isError?<Failure retry={()=>void list.refetch()}/>:<><div className="project-list-heading"><p aria-live="polite">{list.data.total} {list.data.total===1?'proyecto asignado':'proyectos asignados'}</p><Button variant="outline" className="secondary-button" disabled={list.isFetching} onClick={()=>void list.refetch()}><RefreshCw size={16} aria-hidden="true"/>Actualizar</Button></div>{list.data.items.length===0?<div className="panel project-empty"><FolderKanban size={38} aria-hidden="true"/><h2>Aún no tienes proyectos asignados</h2><p>Cuando nuestro equipo te asigne un proyecto, podrás consultarlo aquí.</p></div>:<div className="project-grid">{list.data.items.map(p=><article className="panel project-card" key={p.id}><FolderKanban size={25} aria-hidden="true"/><h2>{p.title}</h2><p>Consulta las actualizaciones compartidas por Novatecx.</p><div className="project-sections"><Link to={`/cliente/proyectos/${p.id}?listPage=${list.data.page}`}><span>Ver avances de {p.title}</span><ArrowUpRight size={18} aria-hidden="true"/></Link></div></article>)}</div>}<Paging {...list.data} change={change} busy={list.isFetching}/></>}</>;
}
function DocumentDownload({document,onUnavailable}:{document:PublishedDocument;onUnavailable:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),controller=useRef<AbortController|null>(null),button=useRef<HTMLButtonElement>(null);
 useEffect(()=>()=>controller.current?.abort(),[]);
 useEffect(()=>{if(!busy&&controller.current&&!controller.current.signal.aborted)button.current?.focus({preventScroll:true});},[busy]);
 async function download(){
  const request=new AbortController();controller.current=request;setBusy(true);setError('');
  try{
   const response=await api.get<Blob>(`/client/documents/${document.id}/content`,{responseType:'blob',signal:request.signal});
   if(request.signal.aborted)return;
   const url=URL.createObjectURL(response.data),link=window.document.createElement('a');
   link.href=url;link.download=document.displayName.replace(/[<>:"/\\|?*]/g,'_');window.document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(error){if(!request.signal.aborted){setError('No se pudo descargar el documento. Reintenta o consulta con Novatecx.');if(isAxiosError(error)&&[401,403,404].includes(error.response?.status??0))onUnavailable();}}
  finally{if(!request.signal.aborted)setBusy(false);}
 }
 return <div className="published-document"><div><FileText size={20} aria-hidden="true"/><span>{document.displayName}</span></div><Button ref={button} variant="outline" className="secondary-button" disabled={busy} onClick={()=>void download()} aria-label={'Descargar '+document.displayName}><Download size={18} aria-hidden="true"/>{busy?'Descargando…':'Descargar'}</Button>{error&&<p role="alert" className="field-error">{error}</p>}</div>;
}
export function ClientProjectProgress(){
 const me=useMe(),{id}=useParams(),{page,change}=usePage(),[params]=useSearchParams();
 const progress=useQuery({queryKey:['client-progress',me.user.id,me.authorizationVersion,id,page],queryFn:async({signal})=>(await api.get<ClientProgress>(`/client/projects/${id}/progress`,{signal,params:{page,pageSize:25}})).data,enabled:me.user.kind==='client',staleTime:0,gcTime:0});
 if(me.user.kind!=='client')return <ClientOnly/>;
 const date=(value:string)=>new Date(value).toLocaleDateString('es-CL',{day:'numeric',month:'long',year:'numeric'});
 const listPage=Number(params.get('listPage')??1);
 return <><Link className="back-link" to={'/cliente/proyectos?page='+(Number.isSafeInteger(listPage)&&listPage>0?listPage:1)}><ArrowLeft size={18} aria-hidden="true"/>Volver a mis proyectos</Link>{progress.isPending?<p role="status">Consultando avances publicados…</p>:progress.isError?<Failure retry={()=>void progress.refetch()}/>:<><div className="page-heading"><p className="eyebrow">TU PROYECTO CON NOVATECX</p><h1>{progress.data.title}</h1><p>Actualizaciones y documentos compartidos contigo.</p></div><div className="project-list-heading"><h2>Avances publicados</h2><Button variant="outline" className="secondary-button" disabled={progress.isFetching} onClick={()=>void progress.refetch()}><RefreshCw size={16} aria-hidden="true"/>Actualizar</Button></div>{progress.data.publications.length===0?<div className="panel project-empty"><CalendarDays size={38} aria-hidden="true"/><h2>Todavía no hay avances publicados</h2><p>Las nuevas actualizaciones aparecerán aquí cuando nuestro equipo las comparta.</p></div>:<div className="publication-list">{progress.data.publications.map(p=><article key={p.id} className="panel publication-card"><div className="publication-meta"><time dateTime={p.publishedAt}><CalendarDays size={15} aria-hidden="true"/>{date(p.publishedAt)}</time>{p.areaLabel&&<span className="status-badge">{p.areaLabel}</span>}</div><h2>{p.title}</h2><p className="publication-summary">{p.summary}</p><div className="published-progress"><div><span>Avance informado</span><strong>{p.progressPercent}%</strong></div><progress value={p.progressPercent} max={100} aria-label={'Avance informado: '+p.title}>{p.progressPercent}%</progress></div>{p.documents.length>0&&<section className="publication-documents" aria-label={'Documentos de '+p.title}><h3>Documentos compartidos</h3>{p.documents.map(document=><DocumentDownload key={document.id} document={document} onUnavailable={()=>void progress.refetch()}/>)}</section>}</article>)}</div>}<Paging {...progress.data} change={change} busy={progress.isFetching}/></>}</>;
}
