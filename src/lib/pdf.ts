'use client';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { isPreview } from './platform';

/* eslint-disable @typescript-eslint/no-explicit-any */
let lib: Promise<typeof import('pdfjs-dist')> | undefined;
export function pdfjs() {
  /* The sturdier build of the library, so a phone that is a few years old can still open a PDF. */
  lib ??= import('pdfjs-dist/legacy/build/pdf.mjs').then(async (m) => {
    m.GlobalWorkerOptions.workerSrc = new URL(isPreview ? 'pdfjs/pdf.worker.min.mjs' : '/pdfjs/pdf.worker.min.mjs', document.baseURI).href;
    return m;
  });
  return lib;
}
export async function openPdf(data: ArrayBuffer): Promise<PDFDocumentProxy> {
  const m = await pdfjs(), root = isPreview ? 'pdfjs/' : '/pdfjs/', abs = new URL(root, document.baseURI).href;
  try { return await m.getDocument({ data: new Uint8Array(data), cMapUrl: abs + 'cmaps/', cMapPacked: true, standardFontDataUrl: abs + 'standard_fonts/', wasmUrl: abs + 'wasm/', iccUrl: abs + 'iccs/', isEvalSupported: false } as any).promise; }
  catch (e: any) { if (e?.name === 'PasswordException') throw new Error('This PDF is locked with a password. Save an unlocked copy, then add that.'); throw new Error('This PDF could not be opened. The file may be damaged.'); }
}
export async function readPdf(data: ArrayBuffer) {
  const d = await openPdf(data.slice(0)); const info: any = (await d.getMetadata().catch(() => null))?.info ?? {};
  let words = 0, sample = '', big = ''; const look = Math.min(d.numPages, 12);
  for (let i = 1; i <= look; i++) { const c = await (await d.getPage(i)).getTextContent().catch(() => null); if (i === 1 && c) big = largest(c.items as any[]); const t = c?.items.map((x: any) => x.str ?? '').join(' ') ?? ''; if (i < 3) sample += t; words += t.split(/\s+/).filter(Boolean).length; }
  const good = (s?: string) => (s && !/^(untitled|microsoft word|document\d*|.*\.(docx?|indd|tex|dvi))/i.test(s.trim()) ? s.trim() : undefined);
  const out = { title: good(info.Title) ?? good(big), author: good(info.Author), year: /D:(\d{4})/.exec(info.CreationDate ?? '')?.[1], subjects: info.Keywords ? String(info.Keywords).split(/[,;]/).map((s) => s.trim()).filter(Boolean).slice(0, 8) : [], pages: d.numPages, words: Math.round((words / look) * d.numPages), sample };
  await (d as any).loadingTask?.destroy?.(); return out;
}
/** With no title in the file's own details, the biggest lettering on the first page is a fair guess. It can be changed. */
function largest(items: any[]): string {
  const l = items.filter((x) => x.str?.trim()).map((x) => ({ s: String(x.str), h: Math.hypot(x.transform[2], x.transform[3]), y: x.transform[5] as number })); if (!l.length) return ''; const top = Math.max(...l.map((x) => x.h)), body = l.map((x) => x.h).sort((a, b) => a - b)[l.length >> 1]; if (top < body * 1.15) return '';
  let out = '', y: number | undefined; for (const x of l) if (x.h > top * 0.93) { if (y !== undefined && Math.abs(x.y - y) > top * 3) break; out += (out && !/\s$/.test(out) && (y === undefined || Math.abs(x.y - y) > 2) ? ' ' : '') + x.s; y = x.y; }
  return out.replace(/\s+/g, ' ').trim().slice(0, 140);
}
