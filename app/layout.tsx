import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: 'Marginalia', description: 'A personal, illustrated reading world: a street of books, a quiet reader with handwritten margins, a poetry room and a garden for ideas.', manifest: '/manifest.webmanifest', icons: { icon: '/icons/icon.svg', apple: '/icons/apple-touch-icon.png' }, appleWebApp: { capable: true, title: 'Marginalia', statusBarStyle: 'default' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#95BAEB' };
export default function Layout({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
