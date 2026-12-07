import {createAuthClient} from 'better-auth/react';
import {twoFactorClient} from 'better-auth/client/plugins';
export const authClient=createAuthClient({plugins:[twoFactorClient()]});
export async function authResult<T>(promise:Promise<{data:T;error:unknown}>):Promise<NonNullable<T>>{
 const result=await promise;if(result.error)throw result.error;if(!result.data)throw new Error('Missing response');return result.data;
}
export function errorMessage(error:unknown){
 const e=error as {status?:number;code?:string;response?:{status:number;data?:{error?:{code:string}}}};
 const status=e?.response?.status??e?.status,code=e?.response?.data?.error?.code??e?.code;
 if(code==='LAST_ADMIN')return 'Debe quedar al menos un administrador activo.';
 if(code==='REAUTHENTICATION_REQUIRED')return 'Verifica de nuevo tu segundo factor desde Seguridad para continuar.';
 if(code==='DUPLICATE')return 'Ya existe un registro con esos datos. Revisa también los archivados.';
 if(code==='COMPANY_HAS_PROJECTS')return 'Archiva primero los proyectos de esta empresa.';
 if(code==='AREA_HAS_CONTENT')return 'No puedes retirar un área con descripción, publicaciones o contactos exclusivos.';
 if(code==='INVALID_RELATION')return 'Revisa que la empresa, las áreas y los contactos estén activos y pertenezcan a este proyecto.';
 if(code==='INVALID_DATES')return 'La fecha de término no puede ser anterior al inicio.';
 if(code==='INVALID_STATE')return 'El estado del registro no permite esta operación. Revisa los datos actuales.';
 if(code==='ACCOUNT_LINK_REQUIRED')return 'No se puede crear una cuenta con ese correo. Solicita al administrador revisar la vinculación de una cuenta cliente.';
 if(code==='ALREADY_LINKED')return 'El contacto o la cuenta ya tiene un vínculo. Revisa el acceso actual.';
 if(code==='CONTACT_EMAIL_REQUIRED')return 'Registra un correo válido en el contacto antes de invitar.';
 if(code==='CLIENT_LINK_REQUIRED')return 'Primero invita o vincula una cuenta cliente.';
 if(code==='EMAIL_EXISTS')return 'Ese correo ya tiene una cuenta.';
 if(status===409)return 'Los datos cambiaron. Recarga antes de guardar de nuevo.';
 if(status===429)return 'Demasiados intentos. Espera unos minutos.';
 if(status===401)return 'Tu sesión venció. Vuelve a ingresar.';
 if(status===403)return 'No tienes acceso o debes verificar tu segundo factor.';
 if(status===400)return 'Revisa los datos ingresados.';
 return 'No pudimos completar la solicitud. Intenta de nuevo.';
}

