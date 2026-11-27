import { Loader2 } from "lucide-react";

export default function UserLoading() {
  return (
    <div className="space-y-5 pb-0">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Left 70% Video Section with Centered Loader */}
        <div className="w-full space-y-3 lg:w-[70%]">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="flex aspect-video w-full items-center justify-center bg-slate-950">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-indigo-600 shadow-lg">
                <Loader2 className="h-6 w-6 animate-spin" />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 bg-white px-4 py-3">
              <div className="h-2 w-full rounded-full bg-slate-200" />
            </div>
          </div>
        </div>

        {/* Right 30% AI Support Panel Loader */}
        <div className="w-full lg:w-[30%]">
          <div className="flex h-64 items-center justify-center rounded-2xl border border-slate-200 bg-white shadow-sm">
            <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
          </div>
        </div>
      </div>
    </div>
  );
}
