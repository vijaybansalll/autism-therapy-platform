import type { Metadata } from "next";
import { TopNav } from "@/components/TopNav";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: "ChapterFlow AI — Video Chapters & AI Voice Support",
  description:
    "Upload videos in Admin Studio, auto-generate chapters and breakpoints, and explore them on the User Side with a 70:30 layout and AI Chat & Voice Support.",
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
          <main className="mx-auto max-w-[1440px] px-4 pt-6 pb-0 sm:px-6 lg:px-8">
            {children}
          </main>
        </TooltipProvider>
      </body>
    </html>
  );
}
