import {useState} from 'react';
import {useMutation,useQuery} from '@tanstack/react-query';
import {api} from '../../lib/api';
import {queryClient} from '../../app/providers';
import {Button} from '../../components/ui/button';
import {Feedback} from '../../components/feedback/Feedback';
type Grants={version:number;permissionIds:string[];catalog:{id:string;capability:string}[]};
const labels:Record<string,string>={'clients.link':'Vincular cuenta cliente (administrador)','clients.invite':'Invitar clientes','clients.assign':'Asignar proyectos a clientes','projects.read_global':'Consultar todos los proyectos','projects.create':'Crear proyectos','projects.update_global':'Editar proyectos y apartados','projects.archive':'Cambiar estado y archivar proyectos','projects.manage_relations':'Administrar áreas y contactos de proyectos','contacts.read':'Consultar contactos','contacts.create':'Crear contactos','contacts.update':'Editar contactos','contacts.archive':'Archivar y restaurar contactos','companies.read':'Consultar empresas','companies.create':'Crear empresas','companies.update':'Editar empresas','companies.archive':'Archivar y restaurar empresas'};
export function GlobalPermissions({userId}:{userId:string}){
 const query=useQuery({queryKey:['global-permissions',userId],queryFn:async({signal})=>(await api.get<Grants>('/access/users/'+userId+'/global-permissions',{signal})).data});
 return <section className="panel"><h2>Permisos globales</h2><p>Estos permisos se aplican a todas las empresas, contactos y proyectos, independientemente del área. Cada acción requiere el permiso de consulta del módulo. Crear contactos requiere también Consultar empresas.</p><Feedback error={query.error} retry={()=>void query.refetch()}/>{query.data&&<Editor key={query.data.version} userId={userId} grants={query.data}/>}</section>;
}
function Editor({userId,grants}:{userId:string;grants:Grants}){
 const [selected,setSelected]=useState(grants.permissionIds);const mutation=useMutation({mutationFn:()=>api.put('/access/users/'+userId+'/global-permissions',{version:grants.version,permissionIds:selected}),onSuccess:()=>void queryClient.invalidateQueries()});
 return <form onSubmit={e=>{e.preventDefault();mutation.mutate();}}>{grants.catalog.map(p=><label key={p.id} className="check-row"><input type="checkbox" checked={selected.includes(p.id)} onChange={e=>setSelected(e.target.checked?[...selected,p.id]:selected.filter(id=>id!==p.id))}/>{labels[p.capability]??p.capability}</label>)}<Feedback error={mutation.error}/><Button disabled={mutation.isPending}>Guardar permisos globales</Button></form>;
}

