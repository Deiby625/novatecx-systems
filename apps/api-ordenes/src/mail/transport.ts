import nodemailer from 'nodemailer';
export function createTransport(env:{SMTP_HOST:string;SMTP_PORT:number;SMTP_USER?:string|undefined;SMTP_PASSWORD?:string|undefined}){
 return nodemailer.createTransport({host:env.SMTP_HOST,port:env.SMTP_PORT,secure:env.SMTP_PORT===465,
 ...(env.SMTP_USER&&env.SMTP_PASSWORD?{auth:{user:env.SMTP_USER,pass:env.SMTP_PASSWORD}}:{}),
 connectionTimeout:10000,socketTimeout:15000});
}
