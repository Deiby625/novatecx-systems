// Only explicit safe fields; never pass raw requests, errors, headers or credentials.
export function logEvent(event:{level:'info'|'error';event:string;requestId?:string;status?:number}){
 console.log(JSON.stringify({...event,time:new Date().toISOString()}));
}
