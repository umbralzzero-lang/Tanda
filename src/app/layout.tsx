import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-sans',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'VeloPay — Gastos compartidos sin fricción',
  description: 'Dividí gastos de viajes, asados y salidas al instante.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="es" className="dark">
      <body className={`${jakarta.variable} ${jetbrains.variable} font-sans min-h-screen bg-[#07090E] text-slate-100`}>
        {children}
      </body>
    </html>
  );
}
