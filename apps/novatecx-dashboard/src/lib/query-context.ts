import {useEffect,useRef} from 'react';
import type {QueryClient} from '@tanstack/react-query';
import {clearListPositions} from '../components/data-list/use-list-state';
import {usePreferences} from '../stores/preferences';
export type QueryScope={user:{id:string};authorizationVersion:number};
export function accessKey(scope:QueryScope,resource:string,...parameters:unknown[]){return ['access',scope.user.id,scope.authorizationVersion,resource,...parameters] as const;}
export function retryRead(count:number,error:unknown){const e=error as {status?:number;response?:{status?:number}};const status=e?.response?.status??e?.status;return count<2&&(status===undefined||status>=500);}
export function useQueryContextBoundary(client:QueryClient,scope:QueryScope|undefined){
 const previous=useRef<QueryScope|undefined>(undefined);
 useEffect(()=>{
  const old=previous.current;previous.current=scope;
  if(old&&(old.user.id!==scope?.user.id||old.authorizationVersion!==scope?.authorizationVersion)){
   const filter={predicate:(query:{queryKey:readonly unknown[]})=>query.queryKey[0]!=='session-context'&&query.queryKey.includes(old.user.id)};
   void client.cancelQueries(filter);client.removeQueries(filter);clearListPositions();
   if(old.user.id!==scope?.user.id)usePreferences.getState().reset();
  }
 },[client,scope?.user.id,scope?.authorizationVersion]);
}
