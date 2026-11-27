import * as React from "react";
import { cn } from "@/shared/utils/cn";

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-shimmer rounded-xl", className)}
      {...props}
    />
  );
}

export { Skeleton };
