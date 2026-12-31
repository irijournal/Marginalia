// Puts the parts of PDF.js that are fetched while reading (its worker, fonts, character maps and
// picture decoders) beside the app, always from the same version as the library itself.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL(p, import.meta.url)), from = at('../node_modules/pdfjs-dist/'), to = at('../public/pdfjs/');
rmSync(to, { recursive: true, force: true }); mkdirSync(to, { recursive: true });
cpSync(from + 'legacy/build/pdf.worker.min.mjs', to + 'pdf.worker.min.mjs');
for (const d of ['standard_fonts', 'cmaps', 'iccs']) cpSync(from + d, to + d, { recursive: true });
mkdirSync(to + 'wasm'); for (const f of readdirSync(from + 'wasm')) if (!/quickjs/i.test(f)) cpSync(`${from}wasm/${f}`, `${to}wasm/${f}`);
