import React from 'react';
import { cn } from './Button';

function Badge({ className, variant = "default", ...props }) {
  return (
    <div
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-gray-950 focus:ring-offset-2",
        {
          'border-transparent bg-gray-100 text-[#111827]': variant === 'default',
          'border-transparent bg-[#059669]/10 text-[#059669]': variant === 'success',
          'border-transparent bg-red-500/10 text-red-600': variant === 'destructive',
          'border-transparent bg-blue-500/10 text-blue-600': variant === 'info',
        },
        className
      )}
      {...props}
    />
  )
}

export { Badge }
