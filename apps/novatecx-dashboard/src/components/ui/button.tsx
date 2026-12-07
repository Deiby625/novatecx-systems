import type {ComponentProps} from 'react';
import {Slot} from '@radix-ui/react-slot';
import {cva,type VariantProps} from 'class-variance-authority';
import {cn} from '../../lib/utils';
// shadcn/ui composition, adapted to Novatecx's established visual and touch targets.
const buttonVariants=cva('shrink-0 gap-2 disabled:pointer-events-none [&_svg]:shrink-0',{
 variants:{variant:{default:'primary-button',outline:'secondary-button',ghost:'text-button'},size:{default:'',icon:'icon-button',compact:'fit-button'}},
 defaultVariants:{variant:'default',size:'default'},
});
export function Button({className,variant,size,asChild=false,...props}:ComponentProps<'button'>&VariantProps<typeof buttonVariants>&{asChild?:boolean}){
 const Comp=asChild?Slot:'button';
 return <Comp data-slot="button" className={cn(buttonVariants({variant,size}),className)} {...props}/>;
}
export {buttonVariants};
