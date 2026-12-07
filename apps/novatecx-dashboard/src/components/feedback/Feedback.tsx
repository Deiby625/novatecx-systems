import {Button} from '../ui/button';
import {errorMessage} from '../../lib/auth-client';
import {AlertCircle} from 'lucide-react';
export function Feedback({error,retry}:{error:unknown;retry?:()=>void}){return error?<div className="notice error feedback-notice" role="alert"><div className="feedback-message"><AlertCircle size={18} aria-hidden="true"/><p>{errorMessage(error)}</p></div>{retry&&<Button variant="outline" className="secondary-button" onClick={retry}>Reintentar</Button>}</div>:null;}
export function FieldError({id,message}:{id:string;message:string|undefined}){return message?<p id={id} className="field-error" role="alert">{message}</p>:null;}
