import {ClientAccessPanel} from './ClientAccessPanel';
import {useState,useRef} from 'react';
import {useParams,useLocation,Link} from 'react-router-dom';
import {useQuery,useMutation} from '@tanstack/react-query';
import {ArrowLeft} from 'lucide-react';
import type {Contact} from '@novatecx/contracts';
import {useMe} from '../../components/navigation/AppShell';
import {api} from '../../lib/api';
import {queryClient} from '../../app/providers';
import {Button} from '../../components/ui/button';
import {Feedback} from '../../components/feedback/Feedback';
import {ConfirmAction} from '../../components/forms/ConfirmAction';
import {ContactForm,canContact} from './ContactsPage';
export function ContactDetail(){
 const {id}=useParams(),me=useMe(),location=useLocation(),[editing,setEditing]=useState<Contact|null>(null),[notice,setNotice]=useState(''),key=useRef({body:'',key:''});
 const query=useQuery({queryKey:['contacts',me.user.id,me.authorizationVersion,id],enabled:!!canContact(me,'read'),queryFn:async({signal})=>(await api.get<Contact>('/contacts/'+id,{signal})).data});
 const command=useMutation({mutationFn:async()=>{const row=query.data!;const operation=row.archivedAt?'restore':'archive',body=operation+row.version;if(key.current.body!==body)key.current={body,key:crypto.randomUUID()};return api.post('/contacts/'+id+'/'+operation,{version:row.version},{headers:{'Idempotency-Key':key.current.key}});},onSuccess:()=>{setNotice('Estado del contacto actualizado.');void queryClient.invalidateQueries({queryKey:['contacts']});}});
 if(!canContact(me,'read'))return <p role="alert">No tienes acceso a Contactos de empresas.</p>;
 const from=location.state?.returnTo;const returnTo=typeof from==='string'&&/^\/(?:contactos|empresas\/[a-f0-9-]+)(?:\?|$)/.test(from)?from:'/contactos';
 return <><Link className="back-link" to={returnTo} state={location.state?.parentState}><ArrowLeft size={18}/>Volver al listado</Link><Feedback error={query.error} retry={()=>void query.refetch()}/>{query.isPending?<p role="status">Cargando contacto…</p>:query.data&&<><div className="page-heading"><p className="eyebrow">CONTACTO DE LA EMPRESA</p><h1>{query.data.name}</h1><p>{query.data.companyName} · {query.data.archivedAt?'Archivado':'Activo'}</p></div>{notice&&<p role="status" className="notice">{notice}</p>}<section className="panel"><h2>Datos de contacto</h2>{editing?<><ContactForm key={editing.version} initial={editing} onSaved={()=>{setEditing(null);setNotice('Contacto actualizado.');}}/><Button variant="outline" onClick={()=>setEditing(null)}>Cancelar edición</Button><Button variant="outline" onClick={()=>void query.refetch().then(result=>{if(result.data)setEditing(result.data);})}>Descartar edición y cargar datos actuales</Button></>:<><dl className="company-data"><div><dt>Empresa</dt><dd>{query.data.companyName}</dd></div><div><dt>Cargo</dt><dd>{query.data.position||'Sin registrar'}</dd></div><div><dt>Área de la empresa</dt><dd>{query.data.externalArea||'Sin registrar'}</dd></div><div><dt>Teléfono</dt><dd>{query.data.phone||'Sin registrar'}</dd></div><div><dt>Correo</dt><dd>{query.data.email||'Sin registrar'}</dd></div></dl><div className="action-row">{!query.data.archivedAt&&canContact(me,'update')&&<Button onClick={()=>{setEditing(query.data!);setNotice('');}}>Editar contacto</Button>}{canContact(me,'archive')&&<ConfirmAction label={query.data.archivedAt?'Restaurar contacto':'Archivar contacto'} description={query.data.archivedAt?'El contacto volverá a estar disponible si su empresa está activa.':'El contacto dejará de aparecer entre los activos. Se revocarán sus proyectos e invitaciones pendientes; restaurarlo no los reactivará.'} pending={command.isPending} onConfirm={()=>command.mutate()}/>}</div><Feedback error={command.error}/></>}</section><ClientAccessPanel contact={query.data}/></>}</>;
}

