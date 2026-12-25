import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, IBM_Plex_Mono } from 'next/font/google';
import { MotionProvider } from '@/components/providers/MotionProvider';
import { resolveSupabasePublicConfig } from '@/lib/supabase/env';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Avelonn Recover — Relances & recouvrement intelligent sans changer de logiciel',
  description:
    'Récupérez vos impayés, devis dormants et opportunités oubliées par PDF IA Vision, transfert BCC ou CSV.',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon.png', type: 'image/png', sizes: '512x512' },
      { url: '/favicon.ico', sizes: 'any' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
    shortcut: '/favicon.ico',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const publicSupabase = resolveSupabasePublicConfig();
  const serializedConfig = JSON.stringify({
    url: publicSupabase.url,
    key: publicSupabase.key,
  }).replace(/</g, '\\u003c');

  return (
    <html lang="fr" className={`${plusJakarta.variable} ${ibmPlexMono.variable}`}>
      <body className="min-h-screen bg-surface-frame text-text-primary antialiased">
        <script
          id="avelonn-public-config"
          dangerouslySetInnerHTML={{
            __html: `window.__AVELONN_SUPABASE__=${serializedConfig};`,
          }}
        />
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
