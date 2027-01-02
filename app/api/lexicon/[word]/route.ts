import { NextRequest, NextResponse } from 'next/server';
import { parseHTML } from 'linkedom';

export const runtime = 'nodejs';
export const revalidate = 600;

const WORDNET = 'https://en-word.net/api';
const DICTIONARY = 'https://freedictionaryapi.com/api/v1/entries';
type AnyRecord = Record<string, any>;

async function json<T>(url: string, ms = 6500): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: 'application/json', 'user-agent': 'Marginalia/1.0 (https://github.com/irijournal/Marginalia)' },
      next: { revalidate: 600 },
    });
    if (!response.ok) return null;
    return await response.json() as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function words(relations: AnyRecord[] = []) {
  return [...new Set(relations.map((r) => String(r?.target_lemma ?? '').trim()).filter(Boolean))].slice(0, 12);
}

const LANGUAGE_NAMES: Record<string, string> = { en: 'English', hi: 'Hindi', sa: 'Sanskrit', ur: 'Urdu', ar: 'Arabic', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', la: 'Latin' };
async function fetchEtymology(word: string, language: string) {
  const name = LANGUAGE_NAMES[language] ?? language;
  const base = new URL('https://en.wiktionary.org/w/api.php');
  const params = { action: 'parse', page: word, prop: 'tocdata', format: 'json', formatversion: '2' };
  base.search = new URLSearchParams(params).toString();
  const parsed = await json<AnyRecord>(base.toString(), 3500);
  const sections = parsed?.parse?.tocdata?.sections;
  if (!Array.isArray(sections)) return null;
  let currentLanguage = '';
  let sectionId: string | undefined;
  for (const section of sections) {
    if (section.hLevel === 2) currentLanguage = section.line;
    else if (currentLanguage === name && section.hLevel === 3 && /^Etymology(?: \d+)?$/.test(section.line)) { sectionId = section.index; break; }
  }
  if (!sectionId) return null;
  const sectionUrl = new URL('https://en.wiktionary.org/w/api.php');
  sectionUrl.search = new URLSearchParams({ action: 'parse', page: word, prop: 'text', section: sectionId, format: 'json', formatversion: '2' }).toString();
  const sectionData = await json<AnyRecord>(sectionUrl.toString(), 3500);
  const html = sectionData?.parse?.text;
  if (typeof html !== 'string') return null;
  const { document } = parseHTML(`<html><body>${html}</body></html>`);
  const parts = Array.from(document.querySelectorAll('p'))
    .filter((node) => !node.closest('.mw-editsection, .reference, .mw-cite-backlink'))
    .map((node) => (node.textContent ?? '').replace(/\s+/g, ' ').trim())
    .filter((text) => text.length > 8 && !/^edit$/.test(text) && !/Lua error in Module/i.test(text));
  const unique = [...new Set(parts)];
  return unique.join(' ').slice(0, 900) || null;
}

export async function GET(request: NextRequest, context: { params: Promise<{ word: string }> }) {
  const { word: raw } = await context.params;
  const word = decodeURIComponent(raw).normalize('NFKC').trim().replace(/\s+/g, ' ');
  if (!word || word.length > 64 || !/[\p{L}]/u.test(word) || /[<>\\]/.test(word)) {
    return NextResponse.json({ error: 'Enter a word or short phrase.' }, { status: 400 });
  }

  const language = (request.nextUrl.searchParams.get('lang') || 'en').toLowerCase();
  if (!LANGUAGE_NAMES[language]) return NextResponse.json({ error: 'Choose one of the available dictionary languages.' }, { status: 400 });
  const encoded = encodeURIComponent(word.toLocaleLowerCase(language));
  const [dictionaryData, lexical, etymology] = await Promise.all([
    json<AnyRecord>(`${DICTIONARY}/${language}/${encoded}${language === 'en' ? '?translations=true' : ''}`),
    language === 'en' ? json<AnyRecord[]>(`${WORDNET}/lemma/${encoded}`) : Promise.resolve(null),
    fetchEtymology(word, language),
  ]);

  const dictionary = Array.isArray(dictionaryData?.entries) ? dictionaryData.entries.slice(0, 8).map((entry: AnyRecord) => ({
    partOfSpeech: entry.partOfSpeech,
    pronunciations: (entry.pronunciations ?? []).slice(0, 4),
    forms: (entry.forms ?? []).slice(0, 8),
    etymology: entry.etymology ?? entry.etymologyText ?? null,
    senses: (entry.senses ?? []).slice(0, 10).map((sense: AnyRecord) => ({
      definition: sense.definition, tags: (sense.tags ?? []).slice(0, 6),
      examples: (sense.examples ?? []).slice(0, 1).map((x: string) => x.slice(0, 300)),
      synonyms: (sense.synonyms ?? entry.synonyms ?? []).slice(0, 12),
      antonyms: (sense.antonyms ?? entry.antonyms ?? []).slice(0, 12),
      translations: (sense.translations ?? []).slice(0, 6).map((t: AnyRecord) => ({ language: t.language?.name, code: t.language?.code, word: t.word })),
      subsenses: (sense.subsenses ?? []).slice(0, 3).map((sub: AnyRecord) => ({ definition: sub.definition, tags: (sub.tags ?? []).slice(0, 4) })),
    })),
    sourceUrl: dictionaryData?.source?.url, sourceLicense: dictionaryData?.source?.license,
  })) : [];
  const senses = Array.isArray(lexical) ? lexical.slice(0, 16) : [];
  const relationPairs = [...new Map(senses.flatMap((s) => ([...(s.hypernym ?? []).slice(0, 2).map((id: string) => ['Broader concept', id] as const), ...(s.hyponym ?? []).slice(0, 2).map((id: string) => ['Narrower concept', id] as const)])).map(([type, id]) => [type + ':' + id, { type, id }])).values()].slice(0, 6);
  const related = await Promise.all(relationPairs.map(({ id }) => json<AnyRecord>(`${WORDNET}/synset/${encodeURIComponent(id)}`)));
  const relations = related.flatMap((s, i) => s ? [{
    type: relationPairs[i].type, id: s.id,
    definition: Array.isArray(s!.definition) ? s!.definition[0] : '',
    words: (s.members ?? []).map((m: AnyRecord) => m.lemma).filter(Boolean).slice(0, 8),
  }] : []);

  const result = {
    word, language, etymology,
    dictionary: Array.isArray(dictionary) ? dictionary.slice(0, 4) : [],
    senses: senses.map((s) => ({
      id: s.id,
      partOfSpeech: s.partOfSpeech,
      definition: Array.isArray(s.definition) ? s.definition.slice(0, 2) : [],
      examples: Array.isArray(s.example) ? s.example.slice(0, 2).map((e: unknown) => typeof e === 'string' ? e : (e as AnyRecord)?.text).filter(Boolean) : [],
      synonyms: (s.members ?? []).map((m: AnyRecord) => m.lemma).filter((x: string) => x && x.toLocaleLowerCase() !== word.toLocaleLowerCase()).slice(0, 12),
      antonyms: words(s.antonym),
      related: words(s.derivation),
      similar: Array.isArray(s.similar) ? s.similar.length : 0,
    })),
    relations,
    sources: {
      dictionary: 'https://freedictionaryapi.com/',
      wiktionary: dictionaryData?.source?.url ?? `https://en.wiktionary.org/wiki/${encoded}`,
      dictionaryLicense: dictionaryData?.source?.license?.name ?? 'CC BY-SA 4.0',
      wordnet: 'https://en-word.net/',
      wordnetLicense: 'CC BY 4.0',
    },
  };

  if (!result.dictionary.length && !result.senses.length && !result.etymology) {
    return NextResponse.json({ ...result, error: 'No entry found for this word.' }, {
      status: 404,
      headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' },
    });
  }

  return NextResponse.json(result, {
    headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=1800' },
  });
}
