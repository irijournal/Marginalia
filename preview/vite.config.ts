import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
/** A single static page with relative paths, for showing the app without a server. */
export default defineConfig({
  root: at('.'), base: './', publicDir: at('../public'),
  define: { __PREVIEW__: 'true', 'process.env.NODE_ENV': JSON.stringify('production') },
  plugins: [react(), tailwindcss(), { name: 'plain-tags', transformIndexHtml: { order: 'post', handler: (h: string) => h.replace(/ crossorigin/g, '') } }],
  resolve: { alias: { '@': at('../src') } },
  build: {
    outDir: at('../dist-preview'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 2500, assetsInlineLimit: 0, sourcemap: false, cssCodeSplit: false,
    // Plain, steady names: an update then replaces the same few files.
    rolldownOptions: { output: {
      entryFileNames: 'app/[name].js', chunkFileNames: 'app/[name].js', assetFileNames: (i: { names?: string[] }) => (/\.css$/.test(i.names?.[0] ?? '') ? 'app/style.css' : 'app/[name][extname]'),
    } },
  } as never,
  worker: { format: 'es' },
});
