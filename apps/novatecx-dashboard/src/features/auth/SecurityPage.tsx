import {Input} from '../../components/ui/input';
import {Button} from '../../components/ui/button';
import {useState} from 'react';
import {useQuery} from '@tanstack/react-query';
import {useForm} from 'react-hook-form';
import {Link,useNavigate,useSearchParams} from 'react-router-dom';
import QRCode from 'qrcode';
import {ShieldCheck,KeyRound} from 'lucide-react';
import {authClient,authResult,errorMessage} from '../../lib/auth-client';
import {api} from '../../lib/api';
import {queryClient} from '../../app/providers';
import {Brand} from '../../components/brand/Brand';
import {PasswordInput} from '../../components/forms/PasswordInput';
import type {Me} from '../../components/navigation/AppShell';
export function SecurityPage(){
 const [params]=useSearchParams();const regenerate=params.get('recover')==='1';
 const me=useQuery({queryKey:['session-context'],queryFn:async()=> (await api.get<Me>('/me')).data,retry:false});
 const navigate=useNavigate();const [qr,setQr]=useState('');const [codes,setCodes]=useState<string[]>([]);const [saved,setSaved]=useState(false);const [verified,setVerified]=useState(false);const [backup,setBackup]=useState(false);const [error,setError]=useState('');
 const form=useForm<{password:string;code:string}>();
 const enrollment=me.data&&!me.data.mfaEnrolled;
 async function submit(values:{password:string;code:string}){
  setError('');try{
   if(regenerate&&me.data?.mfaEnrolled){const data=await authResult(authClient.twoFactor.generateBackupCodes({password:values.password}));setCodes(data.backupCodes);setVerified(true);}
   else if(enrollment&&!qr){const data=await authResult(authClient.twoFactor.enable({password:values.password}));if(data.method!=='totp')throw new Error('Unsupported method');setQr(await QRCode.toDataURL(data.totpURI,{width:220,margin:2}));setCodes(data.backupCodes);}
   else{if(backup)await authResult(authClient.twoFactor.verifyBackupCode({code:values.code,trustDevice:false}));else await authResult(authClient.twoFactor.verifyTotp({code:values.code,trustDevice:false}));
    setVerified(true);setQr('');await queryClient.cancelQueries();queryClient.clear();if(!codes.length)navigate('/inicio',{replace:true});}
  }catch(cause){setError(errorMessage(cause));}finally{form.resetField('password');form.resetField('code');}
 }
 return <main className="security-page"><Brand/><div className="security-heading"><ShieldCheck aria-hidden="true"/><h1>Protege tu cuenta</h1></div>
  <p>{enrollment?'Configura tu aplicación de autenticación. El código cambia cada 30 segundos.':'Verifica tu identidad con tu aplicación o un código de recuperación.'}</p>
  {me.isPending?<p role="status">Comprobando seguridad…</p>:<>
   {qr&&<div className="qr-panel"><img src={qr} alt="Código QR para configurar tu autenticador" width="220" height="220"/><p>Escanéalo desde tu aplicación de autenticación. Este QR es privado.</p></div>}
   {codes.length>0&&<section className="recovery-panel"><h2><KeyRound size={20} aria-hidden="true"/> Códigos de recuperación</h2><p>Guárdalos en un lugar seguro. Cada código funciona una sola vez. No se guardan en este navegador.</p><ul>{codes.map(code=><li key={code}><code>{code}</code></li>)}</ul><label className="check-row"><input type="checkbox" checked={saved} onChange={e=>setSaved(e.target.checked)}/>Ya guardé mis códigos</label></section>}
   {verified?<><p role="status" className="notice success">Segundo factor verificado.</p><Button className="primary-button" disabled={!saved} onClick={()=>{setCodes([]);navigate('/inicio',{replace:true});}}>Continuar al inicio</Button></>:<form onSubmit={form.handleSubmit(submit)}>
    {(enrollment&&!qr)||regenerate?<div className="field"><label htmlFor="mfa-password">Contraseña actual</label><PasswordInput id="mfa-password" autoComplete="current-password" {...form.register('password',{required:true})}/>{regenerate&&<p>Generar nuevos códigos invalida todos los anteriores. Requiere segundo factor verificado en los últimos 15 minutos.</p>}</div>:<div className="field"><label htmlFor="mfa-code">{backup?'Código de recuperación':'Código de verificación'}</label><Input id="mfa-code" autoComplete="one-time-code" inputMode={backup?'text':'numeric'} {...form.register('code',{required:true})}/></div>}
    {error&&<p role="alert" className="notice error">{error}</p>}
    <Button className="primary-button" disabled={form.formState.isSubmitting||(codes.length>0&&!saved)}>{form.formState.isSubmitting?'Verificando…':regenerate?'Generar nuevos códigos':enrollment&&!qr?'Configurar autenticador':'Verificar'}</Button>
    {!enrollment&&!regenerate&&<Button type="button" variant="ghost" className="text-button" onClick={()=>setBackup(!backup)}>{backup?'Usar aplicación de autenticación':'Usar código de recuperación'}</Button>}
    {regenerate&&<Link className="form-link" to="/seguridad/segundo-factor">Verificar segundo factor primero</Link>}
   </form>}
  </>}
  {!codes.length&&<Link className="form-link" to={me.data&&!me.data.mfaRequired?'/inicio':'/login'}>Volver</Link>}
 </main>;
}
