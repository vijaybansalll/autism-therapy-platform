"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

export function AppMain({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname.startsWith("/admin");

  if (isAdminRoute) {
    return (
      <main
        id="main-content"
        tabIndex={-1}
        className="pt-6 pb-10 outline-none lg:pl-64"
      >
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>
    );
  }

  return (
    <main
      id="main-content"
      tabIndex={-1}
      className="mx-auto max-w-[1440px] px-4 pt-6 pb-8 outline-none sm:px-6 lg:px-8"
    >
      {children}
    </main>
  );
}
