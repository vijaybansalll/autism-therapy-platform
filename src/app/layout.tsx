import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { AppMain } from "@/components/layout/AppMain";
import { TopNav } from "@/components/layout/TopNav";
import { AppProviders } from "@/components/providers/AppProviders";
import "./globals.css";

// inter fonts
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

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
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-slate-50 text-slate-950 antialiased selection:bg-indigo-100 selection:text-indigo-900">
        <AppProviders>
          <TopNav />
          <AppMain>{children}</AppMain>
        </AppProviders>
      </body>
    </html>
  );
}
