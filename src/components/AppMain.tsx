"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

export function AppMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");

  if (isAdminRoute) {
    return (
      <main className="pt-6 pb-0 lg:pl-64">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 pt-6 pb-0 sm:px-6 lg:px-8">
      {children}
    </main>
  );
}
