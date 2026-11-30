import Link from "next/link";
import { ArrowLeft, Film } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700">
        <Film className="h-5 w-5" />
      </div>
      <div className="space-y-1">
        <h1 className="font-display text-xl font-semibold tracking-tight text-slate-950">
          Page not found
        </h1>
        <p className="text-sm text-slate-500">
          The therapy lesson or page you are looking for does not exist.
        </p>
      </div>
      <Link href="/">
        <Button size="sm" className="rounded-full px-5">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Therapies
        </Button>
      </Link>
    </div>
  );
}
