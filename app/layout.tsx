import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'FridgeKeeper — Visual Fridge & Pantry Inventory Tracker',
  description:
    'Turn grocery receipt photos into a visual, trackable virtual fridge and wooden pantry cabinet with multilingual OCR, daily usage logging, alerts, and spending insights.',
  openGraph: {
    title: 'FridgeKeeper — Visual Fridge & Pantry Inventory Tracker',
    description:
      'Turn grocery receipt photos into a visual, trackable virtual fridge and wooden pantry cabinet with multilingual OCR, daily usage logging, alerts, and spending insights.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'FridgeKeeper — Visual Fridge & Pantry Inventory Tracker',
    description:
      'Turn grocery receipt photos into a visual, trackable virtual fridge and wooden pantry cabinet with multilingual OCR, daily usage logging, alerts, and spending insights.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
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
