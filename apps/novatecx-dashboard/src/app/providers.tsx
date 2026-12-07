import { QueryClient, QueryClientProvider,QueryCache } from '@tanstack/react-query';
import {retryRead} from '../lib/query-context';
import type { PropsWithChildren } from 'react';
export const queryClient:QueryClient=new QueryClient({queryCache:new QueryCache({onError:(error,query)=>{const e=error as {status?:number;response?:{status?:number}};if((e.response?.status??e.status)===401&&query.queryKey[0]!=='session-context')void queryClient.invalidateQueries({queryKey:['session-context']});}}),defaultOptions:{queries:{retry:retryRead,refetchOnWindowFocus:true,staleTime:0,gcTime:0},mutations:{retry:false}}});
export function Providers({children}:PropsWithChildren){return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;}
