import {useEffect} from 'react';
import {useQuery} from '@tanstack/react-query';
import type {SetURLSearchParams} from 'react-router-dom';
import {api} from '../../lib/api';
import {accessKey,type QueryScope} from '../../lib/query-context';
import type {User} from './UsersPage';
export function useUserList(scope:QueryScope,serialized:string,setParams:SetURLSearchParams,enabled:boolean){
 const query=useQuery({queryKey:accessKey(scope,'users',serialized),queryFn:async({signal})=>(await api.get<{items:User[];total:number;page:number;pageSize:number;totalPages:number}>('/users?'+serialized,{signal})).data,enabled});
 useEffect(()=>{if(!query.isSuccess)return;const params=new URLSearchParams(serialized);if(params.has('page')&&params.get('page')!==String(query.data.page)){params.set('page',String(query.data.page));setParams(params,{replace:true});}},[query.isSuccess,query.data?.page,serialized,setParams]);
 return query;
}
