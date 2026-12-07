import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AuthPage } from '../features/auth/AuthPage';
function Loading(){return <main className="session-card"><p role="status">Cargando tu espacio de trabajo…</p></main>;}
export const router = createBrowserRouter([
  { path:'/login',element:<AuthPage key="login" mode="login"/> },
  { path:'/recuperar-acceso',element:<AuthPage key="recover" mode="recover"/> },
  { path:'/restablecer',element:<AuthPage key="reset" mode="reset"/> },
  { path:'/aceptar-invitacion',element:<AuthPage key="invite" mode="invite"/> },
  { path:'/seguridad/segundo-factor',hydrateFallbackElement:<Loading/>,lazy:async()=>({Component:(await import('../features/auth/SecurityPage')).SecurityPage}) },
  { hydrateFallbackElement:<Loading/>,lazy:async()=>({Component:(await import('../components/navigation/AppShell')).AppShell}),children:[
    {path:'/inicio',lazy:async()=>({Component:(await import('../components/navigation/AppShell')).HomePage})},{path:'/usuarios',lazy:async()=>({Component:(await import('../features/users/UsersPage')).UsersPage})},
    {path:'/usuarios/:id',lazy:async()=>({Component:(await import('../features/users/UsersPage')).UserDetailPage})},
    {path:'/empresas',lazy:async()=>({Component:(await import('../features/companies/CompaniesPage')).CompaniesPage})},{path:'/empresas/:id',lazy:async()=>({Component:(await import('../features/companies/CompanyDetail')).CompanyDetail})},{path:'/contactos',lazy:async()=>({Component:(await import('../features/contacts/ContactsPage')).ContactsPage})},{path:'/contactos/:id',lazy:async()=>({Component:(await import('../features/contacts/ContactDetail')).ContactDetail})},{path:'/perfil',lazy:async()=>({Component:(await import('../features/profile/ProfilePage')).ProfilePage})},
    {path:'/proyectos',lazy:async()=>({Component:(await import('../features/projects/AreaProject')).ProjectsPage})},
    {path:'/proyectos/nuevo',lazy:async()=>({Component:(await import('../features/projects/ProjectManagement')).NewProject})},
    {path:'/proyectos/:id',lazy:async()=>({Component:(await import('../features/projects/ProjectManagement')).ProjectDetailPage})},
    {path:'/proyectos/:id/areas/:areaId',lazy:async()=>({Component:(await import('../features/projects/AreaProject')).AreaProject})},
    {path:'/publicaciones',lazy:async()=>({Component:(await import('../features/publications/PublicationsPage')).PublicationsPage})},
    {path:'/cliente/proyectos',lazy:async()=>({Component:(await import('../features/client-projects/ClientProjects')).ClientProjects})},
    {path:'/cliente/proyectos/:id',lazy:async()=>({Component:(await import('../features/client-projects/ClientProjects')).ClientProjectProgress})},
    {path:'/mas',lazy:async()=>({Component:(await import('../components/navigation/AppShell')).MorePage})},
    {path:'/permisos',lazy:async()=>({Component:(await import('../features/users/PermissionsPage')).PermissionsPage})},
    {path:'/auditoria',lazy:async()=>({Component:(await import('../features/users/PermissionsPage')).AuditPage})},
  ]},
  { path:'*',element:<Navigate to="/login" replace/> },
]);


