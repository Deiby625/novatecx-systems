import type {ComponentProps} from 'react';
import {cn} from '../../lib/utils';
export function Input({className,type,...props}:ComponentProps<'input'>){
 return <input data-slot="input" type={type} className={cn('flex min-w-0 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground disabled:opacity-50 aria-invalid:border-destructive focus-visible:ring-2 focus-visible:ring-ring',className)} {...props}/>;
}
