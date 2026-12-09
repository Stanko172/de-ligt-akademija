import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Tracker } from '@/components/Tracker';

export const metadata: Metadata = {
  title: 'De Ligt Akademija',
  description: 'Trening za kviz ekipu Ctrl Alt De Ligt',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'De Ligt', statusBarStyle: 'black' },
};

export const viewport: Viewport = {
  themeColor: '#141416',
  width: 'device-width',
  initialScale: 1,
  // iOS inače zumira kad dodirneš polje za unos i ostane zumiran; ručno zumiranje prstima i dalje radi
  maximumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="hr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-dvh">
        {children}
        <Tracker />
      </body>
    </html>
  );
}
