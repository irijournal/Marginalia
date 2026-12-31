import { createRoot } from 'react-dom/client';
import '../src/ui/styles.css';
import World from '../src/ui/World';
import { Guard } from '../src/ui/Guard';
import { useHashes } from '../src/lib/router';

useHashes();
// A page left open across an update asks for files that are gone. Fetching the page again puts that right.
addEventListener('vite:preloadError', (e) => { try { const k = 'marginalia-reloaded', last = +(sessionStorage.getItem(k) ?? 0); if (Date.now() - last < 20000) return; sessionStorage.setItem(k, String(Date.now())); e.preventDefault(); location.reload(); } catch { /* the message on the page says what to do */ } });
createRoot(document.getElementById('root')!).render(<Guard><World /></Guard>);
