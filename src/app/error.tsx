"use client";

import Link from "next/link";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-200 bg-rose-50 text-rose-600">
        <AlertTriangle className="h-6 w-6" />
      </div>
      <div className="space-y-1">
        <h1 className="font-display text-lg font-semibold text-slate-950">
          Something went wrong
        </h1>
        <p className="text-xs leading-relaxed text-slate-500">
          {error.message || "An unexpected error occurred while loading this page."}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" size="sm" onClick={reset}>
          <RotateCcw className="h-3.5 w-3.5" />
          Try Again
        </Button>
        <Link href="/">
          <Button type="button" variant="outline" size="sm">
            Go Home
          </Button>
        </Link>
      </div>
    </div>
  );
}
