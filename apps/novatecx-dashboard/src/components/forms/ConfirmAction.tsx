import {useState,useRef} from 'react';
import {Button} from '../ui/button';
import {Dialog,DialogTrigger,DialogContent,DialogTitle,DialogDescription,DialogClose} from '../ui/dialog';
export function ConfirmAction({label,description,onConfirm,pending=false}:{label:string;description:string;onConfirm:()=>void;pending?:boolean}){
 const [open,setOpen]=useState(false),cancel=useRef<HTMLButtonElement>(null);
 return <Dialog open={open} onOpenChange={setOpen}>
  <DialogTrigger asChild><Button variant="outline" disabled={pending}>{label}</Button></DialogTrigger>
  <DialogContent onOpenAutoFocus={event=>{event.preventDefault();cancel.current?.focus();}} onPointerDownOutside={event=>event.preventDefault()}>
   <DialogTitle>{label}</DialogTitle><DialogDescription>{description}</DialogDescription>
   <div className="action-row"><DialogClose asChild><Button ref={cancel} variant="outline">Cancelar</Button></DialogClose>
    <Button disabled={pending} onClick={()=>{setOpen(false);onConfirm();}}>Confirmar</Button></div>
  </DialogContent>
 </Dialog>;
}
