import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
/**
 * A single static page with relative paths, so it runs from any folder on any host.
 * SITE=1 builds the public site: its files carry a fingerprint, so a phone never mixes an
 * old half of the app with a new one. Without it the names stay plain and steady.
 */
const site = !!process.env.SITE, tag = site ? '-[hash]' : '';
export default defineConfig({
  root: at('.'), base: './', publicDir: at('../public'),
  define: { __PREVIEW__: 'true', 'process.env.NODE_ENV': JSON.stringify('production') },
  plugins: [react(), tailwindcss(), { name: 'plain-tags', transformIndexHtml: { order: 'post', handler: (h: string) => h.replace(/ crossorigin/g, '').replace('<!--site-->', site ? '<meta name="robots" content="noindex">' : '') } }],
  resolve: { alias: { '@': at('../src') } },
  build: {
    outDir: at(site ? '../dist-site' : '../dist-preview'), emptyOutDir: true, target: ['es2021', 'chrome96', 'safari15.4', 'firefox100'], chunkSizeWarningLimit: 2500, assetsInlineLimit: 0, sourcemap: false, cssCodeSplit: false,
    rolldownOptions: { output: {
      entryFileNames: `app/[name]${tag}.js`, chunkFileNames: `app/[name]${tag}.js`, assetFileNames: (i: { names?: string[] }) => (/\.css$/.test(i.names?.[0] ?? '') ? `app/style${tag}.css` : `app/[name]${tag}[extname]`),
    } },
  } as never,
  worker: { format: 'es' },
});
