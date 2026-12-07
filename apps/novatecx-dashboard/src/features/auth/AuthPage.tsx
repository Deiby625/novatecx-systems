import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import axios, { isAxiosError } from 'axios';
import { queryClient } from '../../app/providers';
import { ArrowRight, ShieldCheck, Monitor, Network, Zap, LoaderCircle } from 'lucide-react';
import { Brand } from '../../components/brand/Brand';
import { PasswordInput } from '../../components/forms/PasswordInput';
import {authClient,authResult} from '../../lib/auth-client';

type Mode = 'login' | 'recover' | 'reset' | 'invite' | 'mfa';
type Fields = { email: string; password: string; confirmation: string; code: string };
const copy = {
  login: ['Bienvenido a tu equipo', 'Ingresa con tu cuenta de Novatecx Systems.', 'Ingresar'],
  recover: ['Recupera tu acceso', 'Te enviaremos las instrucciones para crear una nueva contraseña.', 'Enviar instrucciones'],
  reset: ['Una nueva contraseña', 'Elige una contraseña de al menos 12 caracteres.', 'Guardar contraseña'],
  invite: ['Tu equipo te espera', 'Crea tu contraseña para activar tu cuenta.', 'Activar mi cuenta'],
  mfa: ['Verifica tu identidad', 'Ingresa el código de tu aplicación de autenticación.', 'Verificar código'],
} as const;
const authApi={async post(path:string,body:{email?:string;password?:string;redirectTo?:string;token?:string|null;newPassword?:string;code?:string;trustDevice?:boolean}){
 let data:unknown;
 if(path==='/sign-in/email')data=await authResult(authClient.signIn.email({email:body.email!,password:body.password!}));
 else if(path==='/request-password-reset')data=await authResult(authClient.requestPasswordReset({email:body.email!,redirectTo:body.redirectTo!}));
 else if(path==='/reset-password')data=await authResult(authClient.resetPassword({token:body.token!,newPassword:body.newPassword!}));
 else if(path==='/two-factor/verify-totp')data=await authResult(authClient.twoFactor.verifyTotp({code:body.code!,trustDevice:false}));
 else data=await authResult(authClient.twoFactor.verifyBackupCode({code:body.code!,trustDevice:false}));
 return {data:data as {twoFactorRedirect?:boolean}};
}};
export function AuthPage({ mode }: { mode: Mode }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [backup, setBackup] = useState(false);
  const { register, handleSubmit, getValues, resetField, formState: { errors, isSubmitting } } = useForm<Fields>();
  const token = params.get('token');
  const needsToken = mode === 'reset' || mode === 'invite';
  const invalidLink = needsToken && (!token || !!params.get('error'));
  const showEmail = mode === 'login' || mode === 'recover';
  const showPassword = mode === 'login' || needsToken;
  async function submit(values: Fields) {
    setError('');
    try {
      if (mode === 'recover') {
        await authApi.post('/request-password-reset', { email: values.email.trim().toLowerCase(), redirectTo: window.location.origin + '/restablecer' });
        setSuccess('Si la cuenta está habilitada, recibirás un correo con las instrucciones.');
      } else if (mode === 'reset') {
        await authApi.post('/reset-password', { token, newPassword: values.password });
        setSuccess('Contraseña actualizada. Ya puedes ingresar.');
      } else if (mode === 'invite') {
        await axios.post('/api/v1/invitations/accept', { token, password: values.password }, { timeout: 15000 });
        setSuccess('Tu cuenta está activa. Ya puedes ingresar.');
      } else {
        const response = mode === 'login'
          ? await authApi.post('/sign-in/email', { email: values.email.trim().toLowerCase(), password: values.password })
          : await authApi.post(backup ? '/two-factor/verify-backup-code' : '/two-factor/verify-totp', { code: values.code, trustDevice: false });
        await queryClient.cancelQueries(); queryClient.clear();
        sessionStorage.removeItem('novatecx-logout-pending');
        navigate(response.data.twoFactorRedirect ? '/seguridad/segundo-factor' : '/inicio', { replace: true });
      }
    } catch (cause) {
      const status = isAxiosError(cause) ? cause.response?.status : (cause as {status?:number})?.status;
      setError(!status || status >= 500 ? 'No pudimos conectar con el servicio. Inténtalo de nuevo.' : status === 429 ? 'Demasiados intentos. Espera unos minutos antes de volver a intentar.' : mode === 'login' ? 'El correo o la contraseña no son correctos.' : mode === 'mfa' ? 'El código no es válido o ha vencido.' : needsToken ? 'El enlace no es válido o ha vencido. Solicita uno nuevo.' : 'No pudimos completar la solicitud. Revisa los datos.');
    } finally { resetField('password'); resetField('confirmation'); resetField('code'); }
  }
  return <main className="auth-layout">
    <aside className="auth-intro" aria-label="Novatecx Systems">
      <div className="brand"><Brand /></div>
      <div className="intro-message"><p className="eyebrow">CONECTADOS PARA CONSTRUIR</p><h2>Tu equipo.<br />Tus proyectos.<br /><em>Un mismo lugar.</em></h2><p>Un espacio de trabajo para colaborar y acompañar cada proyecto.</p></div>
      <div className="intro-footer"><span><Monitor aria-hidden="true"/>Informática</span><span><Network aria-hidden="true"/>Redes</span><span><Zap aria-hidden="true"/>Electricidad</span></div>
    </aside>
    <section className="auth-panel" aria-labelledby="auth-title">
      <div className="auth-card"><p className="eyebrow">TU ESPACIO DE TRABAJO</p><h1 id="auth-title">{copy[mode][0]}</h1><p className="auth-description">{copy[mode][1]}</p>
        {success ? <div><p role="status" className="notice success">{success}</p><Link className="button-link" to="/login">Volver al ingreso</Link></div> : <form onSubmit={handleSubmit(submit)} noValidate>
          {showEmail && <div className="field"><label htmlFor="email">Correo electrónico</label><Input id="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'email-error' : undefined} {...register('email', { required: 'Ingresa tu correo.', pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Ingresa un correo válido.' } })} />{errors.email && <p id="email-error" className="field-error">{errors.email.message}</p>}</div>}
          {showPassword && <div className="field"><label htmlFor="password">Contraseña</label><PasswordInput id="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-invalid={!!errors.password} aria-describedby={errors.password ? 'password-error' : undefined} {...register('password', { required: 'Ingresa tu contraseña.', minLength: { value: mode === 'login' ? 1 : 12, message: 'Usa al menos 12 caracteres.' }, maxLength: { value: 128, message: 'Usa hasta 128 caracteres.' } })} />{errors.password && <p id="password-error" className="field-error">{errors.password.message}</p>}</div>}
          {needsToken && <div className="field"><label htmlFor="confirmation">Confirmar contraseña</label><PasswordInput id="confirmation" autoComplete="new-password" aria-invalid={!!errors.confirmation} aria-describedby={errors.confirmation ? 'confirmation-error' : undefined} {...register('confirmation', { validate: value => value === getValues('password') || 'Las contraseñas deben coincidir.' })} />{errors.confirmation && <p id="confirmation-error" className="field-error">{errors.confirmation.message}</p>}</div>}
          {mode === 'mfa' && <div className="field"><label htmlFor="code">{backup ? 'Código de recuperación' : 'Código de verificación'}</label><Input id="code" autoComplete="one-time-code" inputMode={backup ? 'text' : 'numeric'} {...register('code', { required: 'Ingresa el código.' })} />{errors.code && <p role="alert" className="field-error">{errors.code.message}</p>}<Button type="button" variant="ghost" className="text-button" onClick={() => setBackup(!backup)}>{backup ? 'Usar aplicación de autenticación' : 'Usar código de recuperación'}</Button></div>}
          {(invalidLink || error) && <p role="alert" className="notice error">{invalidLink ? 'El enlace está incompleto o ha vencido. Solicita uno nuevo.' : error}</p>}
          <Button className="primary-button" type="submit" disabled={isSubmitting || invalidLink} aria-busy={isSubmitting}>{isSubmitting ? 'Un momento…' : copy[mode][2]}{isSubmitting ? <LoaderCircle className="loading-icon" size={18} aria-hidden="true"/> : <ArrowRight size={18} aria-hidden="true"/>}</Button>
          {mode === 'login' ? <Link className="form-link" to="/recuperar-acceso">¿Olvidaste tu contraseña?</Link> : <Link className="form-link" to="/login">Volver al ingreso</Link>}
        </form>}
        <p className="auth-footnote"><ShieldCheck size={16} aria-hidden="true"/>Acceso exclusivo para cuentas autorizadas.</p>
      </div>
    </section>
  </main>;
}
