/** Recognize dependency failures without logging driver messages, SQL or parameters. */
export function isDependencyFailure(error: unknown): boolean {
 const seen=new Set<unknown>();
 let current=error;
 for(let depth=0;depth<8&&current&&typeof current==='object'&&!seen.has(current);depth++){
  seen.add(current);
  const value=current as {code?:unknown;status?:unknown;cause?:unknown;message?:unknown};
  if(typeof value.code==='string'&&(/^(08|53)/.test(value.code)||['57P01','57P02','57P03','57014','ECONNREFUSED','ECONNRESET','ETIMEDOUT','EPIPE','ENOTFOUND','EAI_AGAIN'].includes(value.code)))return true;
  // Better Auth translates adapter errors to this API status without preserving the cause.
  if(value.status==='INTERNAL_SERVER_ERROR'||value.status==='SERVICE_UNAVAILABLE')return true;
  if(typeof value.message==='string'&&/^(Connection terminated(?: unexpectedly| due to connection timeout)?|timeout exceeded when trying to connect|Cannot use a pool after calling end on the pool)$/.test(value.message))return true;
  current=value.cause;
 }
 return false;
}
