import type {ComponentProps} from 'react'
import {cn} from '../../utils'
export function Button({className,variant='default',...props}:ComponentProps<'button'>&{variant?:'default'|'outline'}){
  return <button data-slot="button" className={cn('inline-flex items-center justify-center focus-visible:ring-2 focus-visible:ring-teal-600 disabled:pointer-events-none',variant==='outline'&&'secondary',className)} {...props}/>
}
