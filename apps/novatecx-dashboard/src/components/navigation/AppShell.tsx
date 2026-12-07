import {useState,useEffect,useRef} from 'react';
import {useQuery} from '@tanstack/react-query';
import {Navigate,NavLink,Outlet,useLocation,useNavigate,useOutletContext,Link} from 'react-router-dom';
import {isAxiosError} from 'axios';
import {House,Users,UserRound,Grid2X2,LogOut,PanelLeftClose,PanelLeftOpen,ShieldCheck,FolderKanban,Building2,ContactRound,FileText,ArrowUpRight,ChevronRight} from 'lucide-react';
import {usePreferences} from '../../stores/preferences';
import {useQueryContextBoundary} from '../../lib/query-context';
import {api} from '../../lib/api';
import {authClient,authResult} from '../../lib/auth-client';
import {queryClient} from '../../app/providers';
import {Brand} from '../brand/Brand';
export type Me={user:{id:string;name:string;email:string;kind:'internal'|'client';status:string;version:number};globalPermissions?:string[];globalRole:'admin'|'none';authorizationVersion:number;mfaRequired:boolean;mfaEnrolled:boolean;memberships:{areaId:string;areaName:string;roleCode:string;permissions:string[]}[]};
export function useMe(){return useOutletContext<Me>();}
export function AppShell(){
 const me=useQuery({queryKey:['session-context'],queryFn:async({signal})=>(await api.get<Me>('/me',{signal})).data,staleTime:0,refetchInterval:30000});
 useQueryContextBoundary(queryClient,me.isSuccess?me.data:undefined);
 const [leaving,setLeaving]=useState(false),[locked,setLocked]=useState(sessionStorage.getItem('novatecx-logout-pending')==='true');
 const navigate=useNavigate(),location=useLocation();const main=useRef<HTMLElement>(null);const prefs=usePreferences();
 const [keyboardOpen,setKeyboardOpen]=useState(false);
 useEffect(()=>{
  let fullHeight=window.innerHeight,width=window.innerWidth;
  const update=()=>{
   const viewport=window.visualViewport;
   const editable=document.activeElement?.matches('input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable=true]');
   // Rotation changes the reference height; a keyboard resize at the same width does not.
   if(window.innerWidth!==width){width=window.innerWidth;fullHeight=window.innerHeight;}
   else if(!editable)fullHeight=Math.max(fullHeight,window.innerHeight);
   // Pinch zoom also shrinks the visual viewport, but must not hide navigation.
   setKeyboardOpen(!!editable&&(viewport?.scale??1)===1&&(viewport?.height??window.innerHeight)<fullHeight*.75);
  };
  window.visualViewport?.addEventListener('resize',update);window.addEventListener('resize',update);document.addEventListener('focusin',update);document.addEventListener('focusout',update);
  return()=>{window.visualViewport?.removeEventListener('resize',update);window.removeEventListener('resize',update);document.removeEventListener('focusin',update);document.removeEventListener('focusout',update);};
 },[]);
 useEffect(()=>{main.current?.focus({preventScroll:true});},[location.pathname,me.data?.user.id,me.data?.authorizationVersion]);
 async function logout(){setLeaving(true);sessionStorage.setItem('novatecx-logout-pending','true');setLocked(true);await queryClient.cancelQueries();queryClient.clear();try{await authResult(authClient.signOut());sessionStorage.removeItem('novatecx-logout-pending');navigate('/login',{replace:true});}catch{/* Keep protected content hidden until remote revocation is confirmed. */}finally{setLeaving(false);}}
 if(locked)return <main className="session-card"><Brand/><h1>Cerrar sesión</h1><p role="alert">{leaving?'Cerrando sesión…':'No se confirmó el cierre en el servidor. Reintenta cuando vuelva la conexión.'}</p><button className="primary-button" disabled={leaving} onClick={()=>void logout()}>Reintentar cierre</button></main>;
 if(isAxiosError(me.error)&&me.error.response?.status===401)return <Navigate to="/login" replace/>;
 if(me.isPending)return <main className="session-card"><Brand/><p role="status">Verificando tu acceso…</p></main>;
 if(me.isError)return <main className="session-card"><p role="alert">No pudimos verificar tu acceso.</p><button className="primary-button" onClick={()=>void me.refetch()}>Reintentar</button></main>;
 if(me.data.mfaRequired)return <Navigate to="/seguridad/segundo-factor" replace/>;
 const projectAccess=me.data.globalRole==='admin'||!!me.data.globalPermissions?.includes('projects.read_global')||(me.data.user.kind==='internal'&&me.data.memberships.some(m=>m.permissions.includes('projects.read')));
 const links=[{to:'/inicio',label:'Inicio',Icon:House},...(me.data.user.kind==='client'?[{to:'/cliente/proyectos',label:'Mis proyectos',Icon:FolderKanban}]:projectAccess?[{to:'/proyectos',label:'Proyectos',Icon:FolderKanban}]:[]),...(me.data.globalRole==='admin'?[{to:'/usuarios',label:'Usuarios',Icon:Users}]:[]),{to:'/perfil',label:'Perfil',Icon:UserRound},{to:'/mas',label:'Más',Icon:Grid2X2}];
 const moreActive=/^\/(empresas|contactos|permisos|auditoria|publicaciones)(?:\/|$)/.test(location.pathname);
 const nav=links.map(({to,label,Icon})=>to==='/mas'&&moreActive?<Link key={to} to={to} aria-label={label} aria-current="page" className="nav-item active"><Icon size={21} aria-hidden="true"/><span>{label}</span></Link>:<NavLink key={to} to={to} aria-label={label} className={({isActive})=>'nav-item'+(isActive?' active':'')}><Icon size={21} aria-hidden="true"/><span>{label}</span></NavLink>);
 return <div className={'app-shell'+(prefs.collapsed?' sidebar-collapsed':'')+(keyboardOpen?' keyboard-open':'')}>
  <a className="skip-link" href="#workspace-main">Saltar al contenido</a>
  <aside className="sidebar"><Link to="/inicio" className="sidebar-brand"><Brand compact={prefs.collapsed}/></Link><p className="nav-caption">ESPACIO DE TRABAJO</p><nav aria-label="Navegación principal">{nav}</nav><div className="sidebar-bottom"><Link className="nav-item" aria-label="Seguridad" to="/seguridad/segundo-factor"><ShieldCheck size={21} aria-hidden="true"/><span>Seguridad</span></Link><button className="nav-item" aria-label="Salir" onClick={()=>void logout()}><LogOut size={21} aria-hidden="true"/><span>Salir</span></button><button className="nav-item collapse-button" onClick={prefs.toggle} aria-label={prefs.collapsed?'Expandir menú':'Contraer menú'}>{prefs.collapsed?<PanelLeftOpen size={20}/>:<PanelLeftClose size={20}/>}<span>Contraer menú</span></button></div></aside>
  <div className="workspace"><header className="workspace-header"><div className="mobile-brand"><Brand compact/></div><span className="workspace-label">Panel de trabajo</span><div className="identity"><span className="avatar" aria-hidden="true">{me.data.user.name.slice(0,1).toUpperCase()}</span><div><strong>{me.data.user.name}</strong><small>{me.data.globalRole==='admin'?'Administrador':me.data.user.kind==='client'?'Cliente':'Equipo Novatecx'}</small></div><button className="icon-button mobile-exit" aria-label="Cerrar sesión" onClick={()=>void logout()}><LogOut size={20}/></button></div></header>
  <main id="workspace-main" ref={main} tabIndex={-1} className="workspace-main" key={me.data.user.id+':'+me.data.authorizationVersion}><Outlet context={me.data}/></main></div>
  <nav className="bottom-navigation" aria-label="Navegación móvil">{nav}</nav>
 </div>;
}
export function HomePage(){const me=useMe();const firstName=me.user.name.split(' ')[0];return <>
  <section className="home-hero" aria-labelledby="home-title">
    <div><p className="eyebrow">TU ESPACIO DE TRABAJO</p><h1 id="home-title">Hola, {firstName}</h1><p>Todo listo para continuar con tus proyectos y tareas.</p></div>
    <div className="home-hero-status"><span className="status-dot" aria-hidden="true"/>Cuenta verificada</div>
  </section>
  <section aria-labelledby="quick-actions-title"><div className="section-heading"><h2 id="quick-actions-title">Accesos rápidos</h2><p>Lo más importante para tu jornada.</p></div><div className="overview-grid">{me.user.kind==='client'&&<Link to="/cliente/proyectos" className="overview-card overview-card-primary"><FolderKanban aria-hidden="true"/><h3>Mis proyectos</h3><p>Consulta avances y documentos compartidos contigo.</p><span>Ver mis proyectos <ArrowUpRight size={16} aria-hidden="true"/></span></Link>}{me.globalRole==='admin'&&<Link to="/usuarios" className="overview-card overview-card-primary"><Users aria-hidden="true"/><h3>Usuarios y accesos</h3><p>Invita personas y administra sus responsabilidades.</p><span>Administrar equipo <ArrowUpRight size={16} aria-hidden="true"/></span></Link>}</div></section>
  <section aria-labelledby="account-title" className="home-secondary"><div className="section-heading"><h2 id="account-title">Cuenta y seguridad</h2><p>Gestiona tus datos y protección de acceso.</p></div><div className="overview-grid"> <Link to="/perfil" className="overview-card"><UserRound aria-hidden="true"/><h3>Mi perfil</h3><p>Revisa tus datos, áreas y preferencias.</p><span>Ver mi perfil <ArrowUpRight size={16} aria-hidden="true"/></span></Link><Link to="/seguridad/segundo-factor" className="overview-card"><ShieldCheck aria-hidden="true"/><h3>Seguridad</h3><p>{me.mfaEnrolled?'Tu segundo factor está configurado.':'Añade una segunda verificación a tu cuenta.'}</p><span>Revisar seguridad <ArrowUpRight size={16} aria-hidden="true"/></span></Link></div></section>
 </>;}
export function MorePage(){const me=useMe();return <><div className="page-heading"><p className="eyebrow">ESPACIO DE TRABAJO</p><h1>Más opciones</h1><p>Accesos disponibles para tu cuenta.</p></div><div className="more-links">{(me.globalRole==='admin'||me.globalPermissions?.includes('contacts.read'))&&<Link to="/contactos"><span className="more-link-icon"><ContactRound/></span><span><strong>Contactos de empresas</strong><small>Personas y responsables asociados</small></span><ChevronRight aria-hidden="true"/> </Link>}{(me.globalRole==='admin'||me.globalPermissions?.includes('companies.read'))&&<Link to="/empresas"><span className="more-link-icon"><Building2/></span><span><strong>Empresas</strong><small>Directorio de organizaciones</small></span><ChevronRight aria-hidden="true"/> </Link>}{(me.globalRole==='admin'||me.globalPermissions?.includes('projects.update_global'))&&<Link to="/publicaciones"><span className="more-link-icon"><FileText/></span><span><strong>Avances y publicaciones</strong><small>Actualizaciones de proyectos</small></span><ChevronRight aria-hidden="true"/> </Link>}<Link to="/perfil"><span className="more-link-icon"><UserRound/></span><span><strong>Mi perfil</strong><small>Datos personales y áreas</small></span><ChevronRight aria-hidden="true"/> </Link><Link to="/seguridad/segundo-factor"><span className="more-link-icon"><ShieldCheck/></span><span><strong>Seguridad y verificación</strong><small>Segundo factor y sesiones</small></span><ChevronRight aria-hidden="true"/> </Link>{me.globalRole==='admin'&&<><Link to="/permisos"><span className="more-link-icon"><Users/></span><span><strong>Permisos por rol</strong><small>Accesos globales del equipo</small></span><ChevronRight aria-hidden="true"/> </Link><Link to="/auditoria"><span className="more-link-icon"><Grid2X2/></span><span><strong>Registro de actividad</strong><small>Eventos de seguridad y cambios</small></span><ChevronRight aria-hidden="true"/> </Link></>}</div></>;}


