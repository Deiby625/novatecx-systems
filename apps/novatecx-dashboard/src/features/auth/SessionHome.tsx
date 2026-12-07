import {Button} from '../../components/ui/button';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Navigate, useNavigate } from 'react-router-dom';
import axios, { isAxiosError } from 'axios';
import { api } from '../../lib/api';
import { queryClient } from '../../app/providers';
import { Brand } from '../../components/brand/Brand';
import { LogOut } from 'lucide-react';
type Me = { user: { id: string; name: string }; mfaRequired: boolean };
export function SessionHome() {
  const navigate = useNavigate();
  const [leaving, setLeaving] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const me = useQuery({ queryKey: ['session-context'], queryFn: async ({ signal }) => (await api.get<Me>('/me', { signal })).data, staleTime: 0 });
  async function logout() {
    setLeaving(true);
    await queryClient.cancelQueries(); queryClient.clear();
    try { await axios.post('/api/auth/sign-out', {}, { timeout: 10000 }); navigate('/login', { replace: true }); }
    catch { setLogoutFailed(true); }
    finally { setLeaving(false); }
  }
  if (isAxiosError(me.error) && me.error.response?.status === 401) return <Navigate to="/login" replace/>;
  if (logoutFailed) return <main className="session-card"><h1>Sesión bloqueada en este dispositivo</h1><p role="alert">No pudimos confirmar el cierre en el servidor. Reintenta cuando vuelva la conexión.</p><Button className="primary-button" onClick={() => void logout()} disabled={leaving}>Reintentar cierre</Button></main>;
  return <main className="session-card"><div className="session-brand"><Brand /></div>
    {me.isPending ? <p role="status">Verificando tu acceso…</p> : me.isError ? <><p role="alert">No pudimos verificar tu acceso.</p><Button onClick={() => void me.refetch()}>Reintentar</Button></> : <><h1>Hola, {me.data.user.name}</h1><p>{me.data.mfaRequired ? 'Tu cuenta requiere configurar o verificar el segundo factor antes de acceder al sistema.' : 'Tu acceso está verificado. Los módulos de trabajo están en desarrollo.'}</p></>}
    <Button className="primary-button" onClick={() => void logout()} disabled={leaving}><LogOut size={18} aria-hidden="true"/>{leaving ? 'Cerrando sesión…' : 'Cerrar sesión'}</Button>
  </main>;
}
