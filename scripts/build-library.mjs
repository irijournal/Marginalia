// Builds the starter shelf in public/library from public-domain texts.
// Usage: node scripts/build-library.mjs <folder holding the nltk gutenberg texts> <butler.txt> <cowper.txt> <nietzsche.txt>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { strToU8, zipSync } from 'fflate';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { flowFromText, polish, spansFromUnderscores, titleish, countWords, splitLong } from '../src/lib/flow.ts';
const require = createRequire(import.meta.url);
const hershey = require('hersheytext');

const [G, BUTLER, COWPER, NIETZSCHE] = process.argv.slice(2);
const OUT = path.resolve('public/library'); fs.mkdirSync(OUT, { recursive: true });
const read = (f) => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
const nltk = (n) => read(path.join(G, n + '.txt')).replace(/^\[[^\]]+\]\s*/, '');
const groupsOf = (t) => t.split(/\n[ \t]*\n+/).map((g) => g.split('\n').map((l) => l.trimEnd())).filter((g) => g.some((l) => l.trim()));
const para = (g) => ({ t: 'p', ...spansFromUnderscores(polish(g.map((l) => l.trim()).join(' ').replace(/\s+/g, ' ').trim())) });
const verse = (g) => { const base = Math.min(...g.filter((l) => l.trim()).map((l) => l.match(/^\s*/)[0].length)); return { t: 'v', ...spansFromUnderscores(g.map((l) => polish(l.slice(base)).replace(/^ +/, (m) => '\u2003'.repeat(Math.min(4, Math.ceil(m.length / 2))))).join('\n')) }; };
const flows = {}, words = {};
function save(key, chapters, notice) { chapters = chapters.filter((c) => c.blocks.length).reduce((a, c) => { const p = a.at(-1); if (p && p.title === c.title && c.title !== 'Introduction') p.blocks.push(...c.blocks); else a.push(c); return a; }, []); chapters.forEach((c, i) => (c.id = 'c' + i)); const f = { ...splitLong({ chapters }), lang: 'en', notice }; flows[key] = f; words[key] = countWords(f); fs.writeFileSync(path.join(OUT, key + '.json'), JSON.stringify(f)); console.log(key.padEnd(12), String(chapters.length).padStart(3), 'chapters', String(words[key]).padStart(7), 'words'); }
/** Splits on heading lines; the next short group becomes the chapter's name when asked. */
function chaptered(t, re, { name = false, first = 'Opening', label = (h) => titleish(h) } = {}) {
  const out = []; let cur = { title: first, blocks: [] }; const gs = groupsOf(t);
  for (let i = 0; i < gs.length; i++) { const g = gs[i], flat = g.join(' ').trim();
    if (g.length <= 2 && flat.length < 110 && re.test(flat)) { if (cur.blocks.length) out.push(cur); let title = label(flat.replace(/\s+/g, ' ')); if (name && gs[i + 1] && gs[i + 1].join(' ').length < 110) { title = title.replace(/\.$/, '') + '. ' + titleish(polish(gs[++i].join(' ').trim())).replace(/\.$/, ''); } cur = { title: polish(title), blocks: [] }; continue; }
    cur.blocks.push(g); }
  if (cur.blocks.length) out.push(cur); return out;
}
const versey = (g) => g.length > 1 && g.filter((l) => l.trim().length > 56).length / g.length < 0.2 && g.filter((l) => /^[\s"'(_]*[A-Z]/.test(l)).length / g.length > 0.6;
const auto = (g) => { const flat = g.join(' ').trim(); if (/^[\s*]+$/.test(flat)) return { t: 'hr', x: '' }; return versey(g) ? verse(g) : para(g); };

/* prose */
save('alice', chaptered(nltk('carroll-alice'), /^CHAPTER [IVX]+\./).map((c) => ({ ...c, blocks: c.blocks.filter((g) => !/^THE END$/.test(g.join('').trim())).map(auto) })));
save('persuasion', chaptered(nltk('austen-persuasion'), /^Chapter \d+$/).map((c) => ({ ...c, blocks: c.blocks.filter((g) => !/^Finis$/i.test(g.join('').trim())).map(auto) })));
save('thursday', chaptered(nltk('chesterton-thursday'), /^CHAPTER [IVX]+$/, { name: true, first: 'To Edmund Clerihew Bentley' }).map((c, i) => ({ ...c, blocks: c.blocks.filter((g) => !/^To Edmund Clerihew Bentley$/.test(g.join('').trim())).map((g) => (i === 0 && g.length > 2 ? verse(g) : auto(g))) })));
save('mobydick', chaptered(nltk('melville-moby_dick'), /^(CHAPTER \d+|ETYMOLOGY\.?|EXTRACTS\.?|EXTRACTS \(.*\)\.?|Epilogue\.?)$/i, { label: (h) => (/^EXTRACTS/i.test(h) ? 'Extracts' : titleish(h.replace(/\.$/, ''))) }).map((c) => { if (/^Chapter \d+$/i.test(c.title) && c.blocks[0]?.join(' ').length < 110) { const n = c.blocks.shift().join(' ').trim(); c.title += '. ' + polish(n).replace(/\.$/, ''); } return { ...c, blocks: c.blocks.map(auto) }; }));
save('beyondgood', chaptered(read(NIETZSCHE).split(/\n\s*PREFACE\.\s*\n/)[0], /^(PREFACE|CHAPTER [IVX]+\. .+|FROM THE HEIGHTS)$/).map((c) => ({ ...c, blocks: c.blocks.map((g) => (/^From the/i.test(c.title) && g.length > 2 ? verse(g) : para(g))) })), 'Translated by Helen Zimmern.');

/* the Iliad: Butler's twenty-four books begin with a word in capitals */
{
  const L = read(BUTLER).split('\n'), starts = [0], cues = ['Now the other gods and the armed', 'When the companies were thus arrayed', 'Now the gods were sitting with Jove', 'Then Pallas Minerva put valour', 'THE fight between', 'WITH these words Hector', 'NOW when Morning', 'THUS did the Trojans watch', 'NOW the other princes', 'AND now as Dawn', 'SO THE son of Menoetius', 'NOW when Jove had', 'NESTOR was sitting', 'BUT when their flight', 'THUS did they fight about', 'BRAVE Menelaus', 'THUS then did they fight', 'NOW when Dawn', 'THUS, then, did the Achaeans arm', 'NOW when they came', 'THUS the Trojans', 'Thus did they make their moan', 'THE assembly now'];
  for (const c of cues) { let i = L.findIndex((l, k) => k > starts[starts.length - 1] && l.toLowerCase().startsWith(c.toLowerCase())); if (i < 0) { console.warn('  no opening for', c); continue; } let j = i; while (j > 0 && !L[j - 1].trim() ) j--; const up = L.slice(Math.max(0, i - 9), i).findIndex((l) => l.includes('--') && /^[A-Z]/.test(l)); if (up >= 0) { const s = Math.max(0, i - 9) + up; if (L.slice(s, i).join(' ').split('--').length > 2) i = s; } starts.push(i); }
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII', 'XIX', 'XX', 'XXI', 'XXII', 'XXIII', 'XXIV'];
  const ends = (l) => l.length < 58 || /[.!?:"']$/.test(l);
  save('iliad', starts.map((a, i) => { const ls = L.slice(a, starts[i + 1] ?? L.length); const ps = []; let cur = []; ls.forEach((l, k) => { if (!l.trim()) { if (cur.length) ps.push(cur); cur = []; return; } cur.push(l); if (l.length < 60 && /[.!?"']$/.test(l) && ls[k + 1] && /^["A-Z]/.test(ls[k + 1])) { ps.push(cur); cur = []; } void ends; }); if (cur.length) ps.push(cur); return { title: 'Book ' + roman[i], blocks: ps.map((g) => { const b = para(g); b.x = b.x.replace(/^((?:SO THE|[A-Z]{2,}))(?=[ ,])/, (m) => titleish(m)); return b; }) }; }), 'Translated into prose by Samuel Butler, 1898.');
}

/* verse */
{
  const out = []; let part = '', cur = null; const push = () => cur?.blocks.length && out.push(cur);
  for (const g of groupsOf(nltk('blake-poems'))) { const flat = g.join(' ').trim(), caps = g.length <= 2 && flat === flat.toUpperCase() && /[A-Z]{3}/.test(flat);
    if (/^SONGS OF INNOCENCE AND OF EXPERIENCE/.test(flat)) continue;
    if (/^(SONGS OF INNOCENCE|SONGS OF EXPERIENCE|THE BOOK OF THEL|APPENDIX)$/i.test(flat)) { part = titleish(flat.toUpperCase()); push(); cur = /THEL/i.test(flat) ? { title: 'The Book of Thel', blocks: [] } : null; if (cur) part = ''; continue; }
    if (caps) { if (cur && /Thel/.test(cur.title)) { cur.blocks.push({ t: 'sub', x: titleish(flat) }); continue; } push(); cur = { title: titleish(polish(flat.replace(/\s+/g, ' '))), blocks: part ? [{ t: 'note', x: part }] : [] }; continue; }
    cur ??= { title: part || 'Songs', blocks: [] }; cur.blocks.push(verse(g)); }
  push(); save('blake', out);
}
{
  const t = nltk('whitman-leaves').replace(/\n {4,}(?=\S)/g, ' '); const out = []; let cur = { title: 'Come, said my soul', blocks: [] };
  for (const g of groupsOf(t)) { const flat = g.join(' ').trim(); const bk = /^\[BOOK\s*([IVXL]+)\.?\s*(.*?)\]$/.exec(flat);
    if (bk) { if (cur.blocks.length) out.push(cur); cur = { title: 'Book ' + bk[1] + (bk[2] ? '. ' + titleish(bk[2]) : ''), blocks: [] }; continue; }
    if (/^\}\s*/.test(flat) && g.length === 1) { const ti = polish(flat.replace(/^\}\s*/, '')); if (!cur.blocks.length && cur.title.length < 14) cur.title += '. ' + ti; cur.blocks.push({ t: 'h', x: ti }); continue; }
    if (/^\d+$/.test(flat)) { cur.blocks.push({ t: 'sub', x: flat }); continue; }
    cur.blocks.push(verse(g)); }
  out.push(cur); save('leaves', out);
}
{
  const out = []; let act = '', cur = null; const names = { Primus: 'one', Secundus: 'two', Tertius: 'three', Quartus: 'four', Quintus: 'five', Prima: 'one', Secunda: 'two', Tertia: 'three', Quarta: 'four', Quinta: 'five', Sexta: 'six', Septima: 'seven' };
  for (const g of groupsOf(nltk('shakespeare-hamlet'))) { const flat = g.join(' ').trim(); const a = /^Actus (\w+)\.?(?:\s*Sc\w+ (\w+)\.?)?$/.exec(flat), s = /^Sc\w+ (\w+)\.?$/.exec(flat);
    if (a || s) { if (a) act = names[a[1]] ?? a[1]; const sc = a ? (a[2] ? names[a[2]] : null) : names[s[1]] ?? s[1]; if (cur?.blocks.length) out.push(cur); cur = { title: `Act ${act}${sc ? ', scene ' + sc : ''}`, blocks: [] }; continue; }
    cur ??= { title: 'Hamlet', blocks: [] }; let sp = null;
    const done = () => { if (sp) cur.blocks.push(sp); sp = null; };
    for (const l of g) { const m = /^\s+((?:\d\. ?)?[A-Z][A-Za-z]*(?: ?(?:&|and) ?[A-Z][a-z]+)?\.)\s+(.*)$/.exec(l); const stage = /^\s*(Enter|Exit|Exeunt|Manet|Florish|Flourish|Drum|Trumpet|Hoboyes|Dumbe|FINIS|They |Drinkes|Sound|Musicke|Ghost cries|Ordenance|Kils|Dyes|Play\.|In scuffling|Marching|Letter\.|A Letter|Sings|Song)/.test(l);
      if (m && !stage) { done(); sp = { t: 'v', x: m[1] + ' ' + polish(m[2]), s: [[0, m[1].length, 'sc']] }; } else if (stage) { done(); const x = polish(l.trim()); cur.blocks.push({ t: 'p', x, s: [[0, x.length, 'i']] }); } else if (sp) sp.x += '\n' + polish(l.trim()); else cur.blocks.push({ t: 'v', x: polish(l.trim()) }); }
    done(); }
  out.push(cur); save('hamlet', out, 'First Folio spelling, 1623.');
}

/* ---------- a real EPUB and a real PDF ---------- */
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
{
  const f = flows.alice, inline = (b) => { let o = '', at = 0; for (const [a, z, k] of b.s ?? []) { const tag = k === 'i' ? 'em' : k === 'b' ? 'strong' : 'span'; o += xml(b.x.slice(at, a)) + `<${tag}>` + xml(b.x.slice(a, z)) + `</${tag}>`; at = z; } return o + xml(b.x.slice(at)); };
  const page = (t, b) => `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><title>${xml(t)}</title><meta charset="utf-8"/><link rel="stylesheet" href="style.css"/></head><body>${b}</body></html>`;
  const chap = f.chapters.map((c, i) => [`chapter-${i + 1}.xhtml`, page(c.title, `<section epub:type="chapter"><h1>${xml(c.title)}</h1>${c.blocks.map((b) => (b.t === 'hr' ? '<hr/>' : b.t === 'v' ? `<p class="verse">${inline(b).replace(/\n/g, '<br/>')}</p>` : `<p>${inline(b)}</p>`)).join('\n')}</section>`), c.title]);
  const nav = page('Contents', `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${chap.map(([h, , t]) => `<li><a href="${h}">${xml(t)}</a></li>`).join('')}</ol></nav>`);
  const opf = `<?xml version="1.0" encoding="utf-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="en"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:marginalia:sample:alice</dc:identifier><dc:title>Alice’s Adventures in Wonderland</dc:title><dc:creator>Lewis Carroll</dc:creator><dc:language>en</dc:language><dc:date>1865</dc:date><dc:subject>Fantasy fiction</dc:subject><dc:rights>Public domain</dc:rights><dc:description>Alice follows a white rabbit down a hole and argues with everyone she meets.</dc:description><meta property="dcterms:modified">2026-01-01T00:00:00Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${chap.map(([h], i) => `<item id="ch${i + 1}" href="${h}" media-type="application/xhtml+xml"/>`).join('')}</manifest><spine toc="ncx">${chap.map((_, i) => `<itemref idref="ch${i + 1}"/>`).join('')}</spine></package>`;
  const ncx = `<?xml version="1.0" encoding="utf-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="urn:marginalia:sample:alice"/></head><docTitle><text>Alice’s Adventures in Wonderland</text></docTitle><navMap>${chap.map(([h, , t], i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${xml(t)}</text></navLabel><content src="${h}"/></navPoint>`).join('')}</navMap></ncx>`;
  const files = { mimetype: [strToU8('application/epub+zip'), { level: 0 }], 'META-INF/container.xml': strToU8('<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'), 'OEBPS/content.opf': strToU8(opf), 'OEBPS/toc.ncx': strToU8(ncx), 'OEBPS/nav.xhtml': strToU8(nav), 'OEBPS/style.css': strToU8('body{font-family:serif;line-height:1.5}.verse{margin-left:2em}') };
  for (const [h, b] of chap) files['OEBPS/' + h] = strToU8(b);
  fs.writeFileSync(path.join(OUT, 'alice.epub'), zipSync(files, { level: 9, mtime: new Date('2026-01-01') })); fs.rmSync(path.join(OUT, 'alice.json'));
}
{
  const src = read('scripts/sources/essay.txt').split('\n').filter(Boolean), pdf = await PDFDocument.create(), R = await pdf.embedFont(StandardFonts.TimesRoman), I = await pdf.embedFont(StandardFonts.TimesRomanItalic), B = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const W = 419.5, H = 595.3, L = 62, M = 70, w = W - L - 74, ink = rgb(0.1, 0.12, 0.2); let pg, y, n = 0; pdf.setTitle('Beside the Text'); pdf.setAuthor('Marginalia (sample essay)'); pdf.setSubject('A short history of writing in books'); pdf.setCreationDate(new Date('2026-01-01')); pdf.setModificationDate(new Date('2026-01-01'));
  const turn = () => { pg = pdf.addPage([W, H]); n++; y = H - M; pg.drawText(String(n), { x: W / 2 - 3, y: 34, size: 9.5, font: R, color: ink }); if (n > 1) pg.drawText('Beside the Text', { x: L, y: H - 42, size: 9, font: I, color: ink }); }; turn();
  const set = (t, font, size, lead, { indent = 0, hang = 0, after = 0 } = {}) => { const ws = t.split(' '); let line = '', x = indent; const flush = (last) => { if (y < 62) turn(); const parts = line.split(' '); const free = w - x - font.widthOfTextAtSize(line, size), gap = !last && parts.length > 1 ? free / (parts.length - 1) : 0; let cx = L + x; for (const p of parts) { pg.drawText(p, { x: cx, y, size, font, color: ink }); cx += font.widthOfTextAtSize(p + ' ', size) + gap; } y -= lead; x = hang; line = ''; }; for (const q of ws) { const tr = line ? line + ' ' + q : q; if (font.widthOfTextAtSize(tr, size) > w - x) { flush(false); line = q; } else line = tr; } if (line) flush(true); y -= after; };
  let bib = false, first = true;
  for (const l of src) { if (l.startsWith('# ')) { const [a, b] = l.slice(2).split(': '); y -= 26; set(a, B, 23, 27); set(b[0].toUpperCase() + b.slice(1), I, 13, 18, { after: 8 }); set('A sample essay written for Marginalia. Follow the reading list before you cite it.', I, 9, 12, { after: 16 }); }
    else if (l.startsWith('## ')) { if (y < 130) turn(); y -= 12; set(l.slice(3), B, 12.5, 17, { after: 3 }); bib = /Further/.test(l); first = true; }
    else { set(l, R, bib ? 9.6 : 11.2, bib ? 12.6 : 15.4, bib ? { hang: 14, after: 3 } : { indent: first ? 0 : 16 }); first = false; } }
  fs.writeFileSync(path.join(OUT, 'beside-the-text.pdf'), await pdf.save()); console.log('pdf', n, 'pages'); words.essay = src.join(' ').split(/\s+/).length;
  save('essay', [{ title: 'Beside the Text', blocks: src.slice(1).map((l) => (l.startsWith('## ') ? { t: 'h', x: l.slice(3) } : { t: 'p', x: l })) }]); fs.rmSync(path.join(OUT, 'essay.json'));
  globalThis.essayPages = n;
}

/* ---------- poems ---------- */
const poems = read('scripts/sources/poems.txt').split(/\n---\n?/).filter((s) => s.trim()).map((s) => { const [h, ...ls] = s.trim().split('\n'), [title, poet, year, lists] = h.slice(2).split(' | '); return { title, poet, year, lists: lists.split(','), lines: ls }; });
const fromFlow = (key, title, poet, year, lists, find) => { for (const c of flows[key].chapters) { let i = c.title === find && key === 'blake' ? 0 : c.blocks.findIndex((b) => b.t === 'h' && b.x === find); if (i < 0) continue; const lines = []; if (key !== 'blake') i++; for (; i < c.blocks.length && c.blocks[i].t !== 'h'; i++) if (c.blocks[i].t === 'v') lines.push(...c.blocks[i].x.split('\n').map((l) => l.trimEnd()), ''); while (lines.at(-1) === '') lines.pop(); poems.push({ title, poet, year, lists, lines }); return; } throw new Error('poem not found: ' + find); };
fromFlow('blake', 'The Tiger', 'William Blake', '1794', ['Mysticism', 'Poems to memorise'], 'The Tiger'); fromFlow('blake', 'London', 'William Blake', '1794', ['Political'], 'London'); fromFlow('blake', 'The Sick Rose', 'William Blake', '1794', ['Love', 'Grief'], 'The Sick Rose'); fromFlow('blake', 'The Garden of Love', 'William Blake', '1794', ['Love', 'Political'], 'The Garden of Love'); fromFlow('blake', 'A Poison Tree', 'William Blake', '1794', ['Favourite lines'], 'A Poison Tree');
fromFlow('leaves', 'A Noiseless Patient Spider', 'Walt Whitman', '1891', ['Existentialism', 'Nature'], 'A Noiseless Patient Spider'); fromFlow('leaves', 'O Me! O Life!', 'Walt Whitman', '1891', ['Existentialism'], 'O Me! O Life!'); fromFlow('leaves', 'When I Heard the Learn’d Astronomer', 'Walt Whitman', '1891', ['Nature', 'Favourite lines'], 'When I Heard the Learn’d Astronomer');
const by = (t) => poems.find((p) => p.title.startsWith(t));
by('Where the mind').translator = 'the poet, from his own Bengali'; by('O servant').translator = 'Rabindranath Tagore'; by('O servant').about = 'From Songs of Kabir, 1915.';
poems.push({ title: 'A Book of Verses underneath the Bough', poet: 'Omar Khayyám', year: '1889', translator: 'Edward FitzGerald, fifth edition', lists: ['Love', 'Mysticism'], lines: ['A Book of Verses underneath the Bough,', 'A Jug of Wine, a Loaf of Bread—and Thou', 'Beside me singing in the Wilderness—', 'Oh, Wilderness were Paradise enow!'], also: [{ by: 'Edward FitzGerald, first edition, 1859', lines: ['Here with a Loaf of Bread beneath the Bough,', 'A Flask of Wine, a Book of Verse—and Thou', 'Beside me singing in the Wilderness—', 'And Wilderness is Paradise enow.'] }], about: 'FitzGerald kept rewriting his own translation. Setting two editions side by side shows him changing his mind.' });
{
  const b = read(BUTLER).split('\n').slice(0, 6).join(' '), cw = read(COWPER).split('\n').slice(0, 9);
  poems.push({ title: 'The opening of the Iliad', poet: 'Homer', year: 'c. 8th century BCE', translator: 'William Cowper, 1791', lists: ['Favourite lines', 'Grief'], lines: cw.map((l) => polish(l)), original: { lang: 'Greek', lines: ['μῆνιν ἄειδε θεὰ Πηληϊάδεω Ἀχιλῆος', 'οὐλομένην, ἣ μυρί᾽ Ἀχαιοῖς ἄλγε᾽ ἔθηκε,', 'πολλὰς δ᾽ ἰφθίμους ψυχὰς Ἄϊδι προΐαψεν', 'ἡρώων, αὐτοὺς δὲ ἑλώρια τεῦχε κύνεσσιν', 'οἰωνοῖσί τε πᾶσι, Διὸς δ᾽ ἐτελείετο βουλή,', 'ἐξ οὗ δὴ τὰ πρῶτα διαστήτην ἐρίσαντε', 'Ἀτρεΐδης τε ἄναξ ἀνδρῶν καὶ δῖος Ἀχιλλεύς.'] }, also: [{ by: 'Alexander Pope, 1715', lines: ['Achilles’ wrath, to Greece the direful spring', 'Of woes unnumber’d, heavenly goddess, sing!', 'That wrath which hurl’d to Pluto’s gloomy reign', 'The souls of mighty chiefs untimely slain;', 'Whose limbs unburied on the naked shore,', 'Devouring dogs and hungry vultures tore.', 'Since great Achilles and Atrides strove,', 'Such was the sovereign doom, and such the will of Jove!'] }, { by: 'Samuel Butler, 1898 (prose)', lines: [polish(b)] }], about: 'Four ways into the same first word: mēnin, wrath. Watch where each translator puts it.' });
}
/* New poems go at the end, so the ones people already have keep their numbers. */
poems.push({ title: 'पाँच दोहे', poet: 'Kabir', year: '15th century', lang: 'hi', lists: ['Mysticism', 'Poems to memorise'], lines: ['धीरे-धीरे रे मना, धीरे सब कुछ होय।', 'माली सींचे सौ घड़ा, ऋतु आए फल होय॥', '', 'पोथी पढ़ि पढ़ि जग मुआ, पंडित भया न कोय।', 'ढाई आखर प्रेम का, पढ़े सो पंडित होय॥', '', 'बुरा जो देखन मैं चला, बुरा न मिलिया कोय।', 'जो दिल खोजा आपना, मुझसे बुरा न कोय॥', '', 'काल करे सो आज कर, आज करे सो अब।', 'पल में परलय होएगी, बहुरि करेगा कब॥', '', 'निंदक नियरे राखिए, आँगन कुटी छवाय।', 'बिन पानी, साबुन बिना, निर्मल करे सुभाय॥'], also: [{ by: 'The plain sense in English, written for Marginalia', lines: ['Slowly, slowly, my mind: everything comes slowly.', 'The gardener may pour a hundred pots; the fruit waits for its season.', '', 'The world wore itself out over books, and nobody grew wise.', 'Whoever reads the two and a half letters of love is the wise one.', '', 'I went out looking for someone bad, and met no one bad.', 'When I searched my own heart, there was no one worse than me.', '', 'What you would do tomorrow, do today. What you would do today, do now.', 'The flood can come in a moment, and when will you do it then?', '', 'Keep the one who finds fault near you. Build them a hut in your yard.', 'Without water, without soap, they wash your nature clean.'] }], about: 'Five couplets sung under Kabir’s name. The wording changes from singer to singer, and not every one can be traced back to him.' });
fs.writeFileSync(path.join(OUT, 'poems.json'), JSON.stringify(poems)); console.log('poems', poems.length);

/* ---------- handwriting: real pen strokes from a single-line font ---------- */
const seedy = (s) => { let a = 7; for (const c of s) a = (a * 31 + c.charCodeAt(0)) >>> 0; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); };
/** Units are twentieths of an em, the same as marks made on the page. */
export function write(text, { x = 0, y = 0, size = 15, color = '#3b4a8c', w = 1.05, tool = 'pencil', o = 0.9, font = 'ems_nixish', wrap = 0, lead = 1.25, slant = 0 } = {}) {
  const r = seedy(text), data = hershey.getFontData(font), k = size / 1000, strokes = []; let cx = x, cy = y; const space = 300;
  const adv = (word) => [...word].reduce((n, c) => n + (data.chars[c]?.width ?? 380), 0) * k;
  for (const word of text.split(/( |\n)/)) { if (word === '\n') { cx = x; cy += size * lead; continue; } if (word === ' ') { cx += space * k; continue; } if (!word) continue; if (wrap && cx > x && cx + adv(word) > x + wrap) { cx = x; cy += size * lead; }
    for (const ch of word) { const g = data.chars[ch]; if (!g) { cx += 380 * k; continue; } const jy = (r() - 0.5) * size * 0.05;
      for (const run of (g.d ?? '').split('M').slice(1)) { const p = run.trim().split(/[\sL]+/).map(Number).filter((v) => !Number.isNaN(v)), pts = []; const n = p.length / 2; for (let i = 0; i < p.length; i += 2) { const t = i / 2 / Math.max(1, n - 1), py = cy + jy - p[i + 1] * k + size * 0.75; pts.push(+(cx + p[i] * k + (cy + size * 0.75 - py) * slant).toFixed(2), +py.toFixed(2), +(0.42 + 0.3 * Math.sin(Math.PI * t) + r() * 0.12).toFixed(2)); } if (pts.length >= 6) strokes.push({ tool, color, w, o, pts }); }
      cx += g.width * k * (0.97 + r() * 0.05); } }
  return strokes;
}
const curve = (pts, o) => ({ tool: 'pencil', color: '#3b4a8c', w: 1.5, o: 0.9, ...o, pts: pts.flatMap(([x, y], i) => [x, y, +(0.45 + 0.25 * Math.sin((i / pts.length) * Math.PI)).toFixed(2)]) });
const seek = (key, text) => { for (const [ch, c] of flows[key].chapters.entries()) for (const [b, q] of c.blocks.entries()) { const o = q.x.indexOf(text); if (o >= 0) return { ch, b, o, title: c.title }; } throw new Error(`not in ${key}: ${text}`); };

/* sample marks: every quotation below is looked up in the text it claims to come from */
const marks = [], quotes = [];
const range = (book, text, style, meaning, extra = {}) => { const p = seek(book, text), bl = flows[book].chapters[p.ch].blocks[p.b].x; const m = { id: `s${book}${marks.length}`, book: 's' + book, kind: 'range', a: { ch: p.ch, b: p.b, o: p.o }, to: { b: p.b, o: p.o + text.length }, style, meaning, text, before: bl.slice(Math.max(0, p.o - 24), p.o), after: bl.slice(p.o + text.length, p.o + text.length + 24), ...extra }; marks.push(m); return m; };
const ink = (book, at, side, strokes) => { const p = seek(book, at); marks.push({ id: `s${book}${marks.length}`, book: 's' + book, kind: 'ink', a: { ch: p.ch, b: p.b, o: p.o, side }, strokes }); };
const note = (book, at, side, text, noteKind = 'note') => { const p = seek(book, at); marks.push({ id: `s${book}${marks.length}`, book: 's' + book, kind: 'note', a: { ch: p.ch, b: p.b, o: p.o, side }, note: text, noteKind }); };
const quote = (book, text, title, author, color, tags, n, year) => { const p = seek(book, text); quotes.push({ id: `sq${quotes.length}`, book: 's' + book, text, title, author, year, where: p.title, pos: { ch: p.ch, b: p.b, o: p.o }, tags, lists: [], meaning: color, note: n }); };

range('mobydick', 'Call me Ishmael.', 'circle', 'question'); ink('mobydick', 'Call me Ishmael.', 'l', write('is that his real name?', { x: -118, y: 1, size: 15, wrap: 100, color: '#2f63b5' }));
range('mobydick', 'a damp, drizzly November in my soul', 'highlight', 'beautiful');
ink('mobydick', 'a damp, drizzly November in my soul', 'r', [...write('weather as mood! he goes to sea instead of falling apart', { x: 20, y: -16, size: 15, wrap: 112, color: '#a5314f' }), curve([[14, 4], [9, 8], [5, 9], [2, 8]], { color: '#a5314f' })]);
range('mobydick', 'meditation and water are wedded for ever', 'wavy', 'theory');
ink('mobydick', 'meditation and water are wedded for ever', 'l', [curve([[-6, -4], [-11, -3], [-12, 10], [-12, 24], [-11, 38], [-6, 40]], { w: 1.7 }), ...write('compare Whitman, Sea-Drift', { x: -116, y: 6, size: 14, wrap: 98 })]);
range('mobydick', 'It is the image of the ungraspable phantom of life; and this is the key to it all.', 'underline', 'important');
note('mobydick', 'Why did the old Persians hold the sea holy?', 'r', 'Is this true, or is Ishmael showing off? Look for a source.', 'question');
range('blake', 'And all must love the human form', 'highlight', 'theory');
range('persuasion', 'She had been forced into prudence in her youth, she learned romance as she grew older', 'underline', 'important');
range('persuasion', 'You pierce my soul. I am half agony, half hope.', 'highlight', 'beautiful'); ink('persuasion', 'You pierce my soul. I am half agony, half hope.', 'l', write('eight and a half years of silence in one line', { x: -118, y: -4, size: 14, wrap: 102, color: '#a5314f' }));
range('thursday', 'The philosopher may sometimes love the infinite; the poet always loves the finite', 'highlight', 'theory');
range('iliad', 'Men come and go as leaves year by year upon the trees', 'highlight', 'beautiful');

quote('mobydick', 'Whenever I find myself growing grim about the mouth; whenever it is a damp, drizzly November in my soul', 'Moby-Dick', 'Herman Melville', 'beautiful', ['weather', 'melancholy'], 'Weather as a way of saying you are not all right.', '1851');
quote('mobydick', 'Yes, as every one knows, meditation and water are wedded for ever.', 'Moby-Dick', 'Herman Melville', 'theory', ['water'], undefined, '1851');
quote('persuasion', 'You pierce my soul. I am half agony, half hope.', 'Persuasion', 'Jane Austen', 'beautiful', ['letters', 'waiting'], 'The letter is the plot.', '1817');
quote('persuasion', 'She had been forced into prudence in her youth, she learned romance as she grew older', 'Persuasion', 'Jane Austen', 'important', ['age', 'waiting'], undefined, '1817');
quote('leaves', 'Do I contradict myself?', 'Leaves of Grass', 'Walt Whitman', 'question', ['self'], undefined, '1891');
quote('iliad', 'Men come and go as leaves year by year upon the trees', 'The Iliad', 'Homer, translated by Samuel Butler', 'evidence', ['mortality', 'leaves'], 'Glaucus to Diomed. Set beside Whitman’s leaves?', '1898');
quote('beyondgood', 'He who fights with monsters should be careful lest he thereby become a monster', 'Beyond Good and Evil', 'Friedrich Nietzsche, translated by Helen Zimmern', 'disagree', ['self'], 'Everyone quotes this one. The next line, about the abyss, is the better half.', '1886') ;

const board = { id: 'sboard', title: 'Weather and feeling', type: 'garden', layout: 'free', paper: 'dotted', books: ['smobydick', 'spersuasion'], quotes: ['sq0', 'sq2', 'sq5'], strokes: [], question: 'Why do writers reach for weather when they mean a mood?',
  nodes: [{ id: 'n1', kind: 'title', x: 0, y: 0, w: 260, text: 'Weather and feeling' }, { id: 'n2', kind: 'quote', x: -390, y: -170, w: 250, text: 'a damp, drizzly November in my soul', ref: { type: 'quote', id: 'sq0' } }, { id: 'n3', kind: 'quote', x: 360, y: -190, w: 240, text: 'I am half agony, half hope.', ref: { type: 'quote', id: 'sq2' } }, { id: 'n4', kind: 'question', x: 20, y: -230, w: 210, text: 'Is the weather a cause or a costume?' }, { id: 'n5', kind: 'quote', x: -370, y: 150, w: 250, text: 'Men come and go as leaves year by year upon the trees', ref: { type: 'quote', id: 'sq5' } }, { id: 'n6', kind: 'sticky', x: 40, y: 190, w: 190, text: 'Seasons let a writer measure time without a clock', color: '#F2C230' }, { id: 'n7', kind: 'card', x: 370, y: 120, w: 230, text: 'Austen keeps the storm indoors: the autumn walk at Uppercross happens inside Anne.' }],
  edges: [{ id: 'e1', a: 'n1', b: 'n2' }, { id: 'e2', a: 'n1', b: 'n3' }, { id: 'e3', a: 'n1', b: 'n4' }, { id: 'e4', a: 'n1', b: 'n5' }, { id: 'e5', a: 'n5', b: 'n6', label: 'time' }, { id: 'e6', a: 'n1', b: 'n7' }] };
const page = { id: 'spage', book: 'smobydick', title: 'Loomings', section: 'Chapter notes', paper: 'ruled', order: 0, body: 'Ishmael gives three reasons for going to sea and none of them is money.\n\nAsk: who is he talking to?', strokes: write('water = thinking?', { x: 64, y: 222, size: 34, w: 1.9 }) };
const cap = (id, title, author, extra) => ({ id: 's' + id, title, author, words: words[id] ?? 0, key: id, ...extra });
const books = [
  cap('alice', 'Alice’s Adventures in Wonderland', 'Lewis Carroll', { format: 'epub', file: 'alice.epub', year: '1865', hood: 'literature', state: 'reading', progress: 0.18, subjects: ['Fantasy', 'Nonsense'], tags: ['comfort'], fav: true, design: { wallIndex: 0, plan: 'classic', face: 'emily', face2: 'savers', motif: 'rabbit', door: 'tiny', window: 'arch', crown: 'chimneys', props: ['mushrooms'], cover: 'vignette' }, about: 'Alice follows a white rabbit down a hole and argues with everyone she meets.' }),
  cap('mobydick', 'Moby-Dick', 'Herman Melville', { year: '1851', hood: 'literature', state: 'reading', progress: 0.012, at: seek('mobydick', 'Call me Ishmael.'), subjects: ['Sea stories', 'Whaling'], tags: ['sea', 'obsession'], design: { wallIndex: 1, plan: 'classic', face: 'grover', face2: 'fell', motif: 'whale', door: 'studded', window: 'round', crown: 'plain', props: ['anchor'], cover: 'poster' }, about: 'A whaling voyage, told by a man who would rather talk about everything else first.' }),
  cap('blake', 'Songs of Innocence and of Experience', 'William Blake', { year: '1794', hood: 'poetry', state: 'completed', progress: 1, subjects: ['English poetry'], tags: ['visionary'], design: { wallIndex: 2, plan: 'author', face: 'griffy', face2: 'fell', motif: 'lamb', door: 'studded', window: 'gothic', crown: 'plain', cover: 'folk' }, about: 'Two sets of songs that answer each other, with The Book of Thel.' }),
  cap('persuasion', 'Persuasion', 'Jane Austen', { year: '1817', hood: 'literature', state: 'paused', progress: 0.46, at: seek('persuasion', 'She had been forced into prudence in her youth'), subjects: ['Love stories', 'England'], tags: ['waiting'], design: { wallIndex: 3, plan: 'vertical', face: 'berkshire', face2: 'fell', motif: 'letter', door: 'arch', window: 'sash', crown: 'plain', cover: 'label' }, about: 'Anne Elliot was talked out of love at nineteen. Eight years later he comes back.' }),
  cap('thursday', 'The Man Who Was Thursday', 'G. K. Chesterton', { year: '1908', hood: 'mystery', state: 'unread', progress: 0, subjects: ['Detective stories', 'Anarchists'], tags: [], design: { wallIndex: 4, plan: 'shop', face: 'londrina', face2: 'kelly', motif: 'balloon', crown: 'plain', cover: 'scene' }, about: 'A poet joins a council of anarchists, each named for a day of the week.' }),
  cap('iliad', 'The Iliad', 'Homer', { year: '1898', hood: 'history', state: 'paused', progress: 0.21, translator: 'Samuel Butler', subjects: ['Epic poetry', 'Trojan War'], tags: ['ancient'], design: { wallIndex: 5, plan: 'balcony', face: 'caesar', face2: 'fell', motif: 'helmet', door: 'pilaster', window: 'sash', crown: 'pediment', props: ['topiary'], cover: 'arch' }, about: 'Samuel Butler’s plain prose version of a few weeks near the end of a ten-year war.' }),
  cap('leaves', 'Leaves of Grass', 'Walt Whitman', { year: '1891', hood: 'poetry', state: 'reading', progress: 0.07, subjects: ['American poetry'], tags: ['self', 'dipping in'], design: { wallIndex: 9, plan: 'classic', face: 'surfer', face2: 'hand', motif: 'grass', crown: 'grass', door: 'plain', window: 'sash', cover: 'scene' }, about: 'The book Whitman spent his whole life rewriting.' }),
  cap('essay', 'Beside the Text', 'Marginalia', { format: 'pdf', file: 'beside-the-text.pdf', year: '2026', kind: 'essay', hood: 'research', pages: globalThis.essayPages, state: 'unread', progress: 0, subjects: ['Book history', 'Reading'], tags: ['marginalia'], design: { wallIndex: 7, plan: 'ornate', face: 'macondo', face2: 'fell', motif: 'manicule', crown: 'dome', door: 'ogee', window: 'ogee', props: ['pots'], cover: 'arch' }, about: 'A short sample essay on the history of writing in books, with a reading list. It is a real PDF, for trying the pen.' }),
  cap('beyondgood', 'Beyond Good and Evil', 'Friedrich Nietzsche', { year: '1886', hood: 'philosophy', state: 'unread', progress: 0, translator: 'Helen Zimmern', subjects: ['Philosophy', 'Ethics'], tags: [], design: { wallIndex: 6, plan: 'author', face: 'abril', face2: 'kelly', motif: 'mountain', crown: 'turret', window: 'sash', cover: 'poster' }, about: 'Aphorisms aimed at philosophers who are too sure of themselves.' }),
  cap('hamlet', 'Hamlet', 'William Shakespeare', { year: '1623', hood: 'literature', state: 'completed', progress: 1, subjects: ['Tragedy', 'Drama'], tags: ['folio'], design: { wallIndex: 10, plan: 'balcony', face: 'uncial', face2: 'fell', motif: 'skull', crown: 'battlement', window: 'tall', cover: 'vignette' }, about: 'The First Folio text, with its spelling left alone. Good for a historian.' }),
];
/** five weeks of believable reading, kept as days-ago so it is always recent */
const r = seedy('sessions'), sessions = []; const ids = ['smobydick', 'smobydick', 'spersuasion', 'salice', 'sleaves', 'siliad', 'sblake'];
for (let d = 1; d <= 36; d++) { if (r() < 0.36) continue; const n = r() < 0.25 ? 2 : 1; for (let k = 0; k < n; k++) { const secs = Math.round((6 + r() * r() * 50) * 60); sessions.push({ d, h: +(r() < 0.72 ? 20 + r() * 3 : 8 + r() * 9).toFixed(2), secs, book: ids[Math.floor(r() * ids.length)], words: Math.round((secs / 60) * (150 + r() * 80)), pages: Math.max(1, Math.round(secs / 100)), mode: r() < 0.14 ? 'listen' : 'read' }); } }
const kinds = ['mark', 'mark', 'mark', 'quote', 'note', 'link', 'question', 'source', 'poem', 'thought', 'sketch'], events = []; for (let i = 0; i < 74; i++) events.push({ d: Math.floor(r() * 35), kind: kinds[Math.floor(r() * kinds.length)], book: ids[Math.floor(r() * ids.length)] });
const recommendations = [{ title: 'Middlemarch', author: 'George Eliot', from: 'A sample friend', why: 'Dorothea underlines things in the wrong books too. You will argue with her and miss her afterwards.' }, { title: 'The Pillow Book', author: 'Sei Shōnagon', from: 'A sample friend', why: 'Lists! Whole pages of lists. Read it a page at a time.' }];
fs.writeFileSync(path.join(OUT, 'samples.json'), JSON.stringify({ books, marks, quotes, board, page, sessions, events, recommendations }));
console.log('marks', marks.length, 'quotes', quotes.length, 'sessions', sessions.length);
