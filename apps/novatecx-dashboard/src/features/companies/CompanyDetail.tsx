import {canReadProjects} from '../projects/AreaProject';
import {ContactsList} from '../contacts/ContactsPage';
import {useState,useRef} from 'react';
import {useParams,useLocation,Link} from 'react-router-dom';
import {useQuery,useMutation} from '@tanstack/react-query';
import {ArrowLeft} from 'lucide-react';
import type {Company} from '@novatecx/contracts';
import {useMe} from '../../components/navigation/AppShell';
import {api} from '../../lib/api';
import {queryClient} from '../../app/providers';
import {Button} from '../../components/ui/button';
import {Feedback} from '../../components/feedback/Feedback';
import {ConfirmAction} from '../../components/forms/ConfirmAction';
import {CompanyForm,canCompany} from './CompaniesPage';
export function CompanyDetail(){
 const {id}=useParams(),me=useMe(),location=useLocation(),[editing,setEditing]=useState<Company|null>(null),[notice,setNotice]=useState(''),key=useRef({body:'',key:''});
 const query=useQuery({queryKey:['companies',me.user.id,me.authorizationVersion,id],enabled:!!canCompany(me,'read'),queryFn:async({signal})=>(await api.get<Company>('/companies/'+id,{signal})).data});
 const command=useMutation({mutationFn:async()=>{const row=query.data!;const operation=row.archivedAt?'restore':'archive',body=operation+row.version;if(key.current.body!==body)key.current={body,key:crypto.randomUUID()};return api.post('/companies/'+id+'/'+operation,{version:row.version},{headers:{'Idempotency-Key':key.current.key}});},onSuccess:()=>{setNotice('Estado actualizado correctamente.');void queryClient.invalidateQueries({queryKey:['companies']});void queryClient.invalidateQueries({queryKey:['contacts']});}});
 if(!canCompany(me,'read'))return <p role="alert">No tienes acceso al directorio de empresas.</p>;
 const returnTo=typeof location.state?.returnTo==='string'&&/^\/empresas(?:\?|$)/.test(location.state.returnTo)?location.state.returnTo:'/empresas';
 return <><Link className="back-link" to={returnTo}><ArrowLeft size={18}/>Volver a empresas</Link><Feedback error={query.error}/>{query.isError&&<Button variant="outline" onClick={()=>void query.refetch()}>Reintentar</Button>}{query.isPending?<p role="status">Cargando empresa…</p>:query.data&&<><div className="page-heading"><p className="eyebrow">EMPRESA CONTRATANTE</p><h1>{query.data.name}</h1><p>RUT {query.data.rut} · {query.data.archivedAt?'Archivada':'Activa'}</p></div>{notice&&<p role="status" className="notice">{notice}</p>}<section className="panel"><h2>Datos de la empresa</h2>{editing?<><CompanyForm key={editing.version} initial={editing} onSaved={()=>{setEditing(null);setNotice('Datos actualizados correctamente.');}}/><Button variant="outline" onClick={()=>setEditing(null)}>Cancelar edición</Button><Button variant="outline" onClick={()=>void query.refetch().then(result=>{if(result.data)setEditing(result.data);})}>Descartar edición y cargar datos actuales</Button></>:<><dl className="company-data"><div><dt>Dirección</dt><dd>{query.data.address||'Sin registrar'}</dd></div><div><dt>Teléfono</dt><dd>{query.data.phone||'Sin registrar'}</dd></div><div><dt>Correo</dt><dd>{query.data.email||'Sin registrar'}</dd></div></dl><div className="action-row">{!query.data.archivedAt&&canCompany(me,'update')&&<Button onClick={()=>{setEditing(query.data!);setNotice('');}}>Editar empresa</Button>}{canCompany(me,'archive')&&<ConfirmAction label={query.data.archivedAt?'Restaurar empresa':'Archivar empresa'} description={query.data.archivedAt?'La empresa volverá a estar disponible para trabajar.':'La empresa dejará de aparecer entre las activas. Sus contactos también se archivarán. Restaurar la empresa no reactivará sus contactos.'} pending={command.isPending} onConfirm={()=>command.mutate()}/>}</div><Feedback error={command.error}/></>}</section><section className="panel"><h2>Proyectos de la empresa</h2>{canReadProjects(me)?<Link className="back-link" to={'/proyectos?companyId='+query.data.id}>Consultar proyectos de esta empresa</Link>:<p>Necesitas permiso de consulta de proyectos.</p>}</section><ContactsList companyId={query.data.id} companyName={query.data.name} companyActive={!query.data.archivedAt}/></>}</>;
}


