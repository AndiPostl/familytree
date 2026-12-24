import type { Metadata } from 'next';
import { Geist, Lora } from 'next/font/google';
import './globals.css';

const geist = Geist({ variable: '--font-geist-sans', subsets: ['latin'] });
const lora = Lora({ variable: '--font-lora', subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'Familienchronik – lokaler Stammbaum',
  description: 'Lokale Stammbaum- und Personenverwaltung mit Excel-Import.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="de"><body className={`${geist.variable} ${lora.variable} antialiased`}>{children}</body></html>;
}
