import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FridgeKeeper',
  description:
    'Scan grocery receipts and track household fridge, freezer, and pantry stock in English or Vietnamese.',
  openGraph: {
    title: 'FridgeKeeper',
    description:
      'Scan grocery receipts and track household fridge, freezer, and pantry stock in English or Vietnamese.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FridgeKeeper',
    description:
      'Scan grocery receipts and track household fridge, freezer, and pantry stock in English or Vietnamese.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#F6F8F9] text-slate-900 font-sans antialiased selection:bg-teal-100 selection:text-teal-900"
      >
        {children}
      </body>
    </html>
  );
}
