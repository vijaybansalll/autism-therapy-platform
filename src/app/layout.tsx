import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'KinderPath Australia — Autism Therapy & Parent Coaching Platform',
  description:
    'Clinically governed autism therapy resources, grounded AI voice/text assistant, live telehealth, and home-practice feedback for Australian families.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-AU">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
