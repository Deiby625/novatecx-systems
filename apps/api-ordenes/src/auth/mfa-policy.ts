import {eq} from 'drizzle-orm';
import type {Database} from '../../../../packages/database/src/client';
import {sessionAssurance} from '../../../../packages/database/src/schema/invitations';
import {AccessDenied} from '../authorization/policy';
export async function assertMfa(db:Database,sessionId:string,required:boolean,recent=false){
 if(!required)return;
 const [assurance]=await db.select().from(sessionAssurance).where(eq(sessionAssurance.sessionId,sessionId));
 if(!assurance)throw new AccessDenied(403,'MFA_REQUIRED');
 if(recent&&Date.now()-assurance.verifiedAt.getTime()>900000)throw new AccessDenied(403,'REAUTHENTICATION_REQUIRED');
}
