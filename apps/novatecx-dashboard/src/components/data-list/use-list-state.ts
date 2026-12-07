import {useEffect,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
const positions=new Map<string,number>();
export function clearListPositions(){positions.clear();}
export function useListPosition(key:string,ready:boolean){
 useEffect(()=>{if(!ready||!positions.has(key))return;const top=positions.get(key)!;positions.delete(key);const frame=requestAnimationFrame(()=>window.scrollTo(0,top));return()=>cancelAnimationFrame(frame);},[key,ready]);
 return ()=>{if(positions.size>=50)positions.delete(positions.keys().next().value!);positions.set(key,window.scrollY);};
}
export function useListFilters(){
 const [params,setParams]=useSearchParams(),q=params.get('q')??'',[search,setSearch]=useState(q),serialized=params.toString();
 useEffect(()=>setSearch(q),[q]);
 useEffect(()=>{if(search===q)return;const timer=setTimeout(()=>setParams(previous=>{const next=new URLSearchParams(previous);if(search)next.set('q',search);else next.delete('q');next.set('page','1');return next;},{replace:true}),300);return()=>clearTimeout(timer);},[search,q,setParams]);
 function filter(key:string,value:string){setParams(previous=>{const next=new URLSearchParams(previous);if(value)next.set(key,value);else next.delete(key);if(key!=='page')next.set('page','1');return next;});}
 return {params,setParams,serialized,search,setSearch,filter};
}
