'use client'

import * as React from 'react'
import { cn } from '@/lib/utils'

interface ProgressProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: number
  max?: number
}

const Progress = React.forwardRef<HTMLDivElement, ProgressProps>(
  ({ className, value = 0, max = 100, ...props }, ref) => {
    const percentage = Math.min(Math.max((value / max) * 100, 0), 100)

    return (
      <div
        ref={ref}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className={cn(
          'relative h-2 w-full overflow-hidden rounded-full',
          className
        )}
        style={{ backgroundColor: '#E0D5C7' }}
        {...props}
      >
        <div
          className="h-full transition-all ease-out"
          style={{
            width: `${percentage}%`,
            backgroundColor: '#E87722',
            transitionDuration: '200ms',
          }}
        />
      </div>
    )
  }
)
Progress.displayName = 'Progress'

export { Progress }

