import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const alertVariants = cva(
  'relative w-full rounded-lg border px-4 py-3.5 text-sm leading-relaxed flex items-start gap-3',
  {
    variants: {
      variant: {
        default: 'bg-card text-foreground border-border',
        info: 'border-blue-200 bg-blue-50/80 text-blue-950',
        warning: 'border-amber-200 bg-amber-50/90 text-amber-950',
        destructive: 'border-red-200 bg-red-50/90 text-red-950',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export function Alert({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & VariantProps<typeof alertVariants>) {
  return <div role="alert" className={cn(alertVariants({ variant }), className)} {...props} />;
}
