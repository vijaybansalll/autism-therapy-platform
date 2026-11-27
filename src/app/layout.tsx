import type { Metadata } from "next";
import { AppMain } from "@/components/layout/AppMain";
import { TopNav } from "@/components/layout/TopNav";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Autism — Guided Therapy Videos & AI Support",
    template: "%s | Autism",
  },
  description:
    "Guided autism therapy video lessons with chapter breakpoints, live webcam practice alignment, and AI chat & voice support.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-950 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        <TooltipProvider delayDuration={150}>
          <TopNav />
          <AppMain>{children}</AppMain>
        </TooltipProvider>
      </body>
    </html>
  );
}
