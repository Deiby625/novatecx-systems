import {betterAuth} from 'better-auth';
import {APIError} from 'better-auth/api';
import {admin,twoFactor} from 'better-auth/plugins';
import {drizzleAdapter} from '@better-auth/drizzle-adapter';
import {eq} from 'drizzle-orm';
import {schema,type Database} from '../../../../packages/database/src/client';
import {profile} from '@novatecx/database';

export function createAuth(db:Database,options:{origin:string;secret:string;production?:boolean;sendReset:(email:string,url:string)=>Promise<void>},captureReset?:(token:string)=>void){
 return betterAuth({
  appName:'Novatecx Systems',
  // Library errors can contain SQL parameters (including session tokens).
  logger:{disabled:true},
  // All exposed HTTP routes use the shared PostgreSQL limiter instead of per-process counters.
  rateLimit:{enabled:false},
  baseURL:options.origin,basePath:'/api/auth',secret:options.secret,trustedOrigins:[options.origin],
  database:drizzleAdapter(db,{provider:'pg',schema,transaction:true}),
  emailAndPassword:{enabled:true,disableSignUp:true,minPasswordLength:12,maxPasswordLength:128,
   resetPasswordTokenExpiresIn:1800,revokeSessionsOnPasswordReset:true,
   sendResetPassword:async({user,url,token})=>{if(captureReset)captureReset(token);else await options.sendReset(user.email,url);}},
  session:{expiresIn:8*3600,updateAge:3600,freshAge:900,cookieCache:{enabled:false}},
  advanced:{useSecureCookies:!!options.production,defaultCookieAttributes:{httpOnly:true,sameSite:'lax'}},
  databaseHooks:{session:{create:{before:async(session)=>{
   const [person]=await db.select().from(profile).where(eq(profile.userId,session.userId));
   if(!person||person.status!=='active')throw new APIError('UNAUTHORIZED',{message:'Invalid credentials'});
   return {data:session};
  }}}},
  plugins:[admin(),twoFactor({issuer:'Novatecx Systems'})],
 });
}
export type Auth=ReturnType<typeof createAuth>;
