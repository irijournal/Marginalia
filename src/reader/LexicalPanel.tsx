'use client';
import { useEffect, useState } from 'react';

type Sense = { id: string; partOfSpeech: string; definition: string[]; examples: string[]; synonyms: string[]; antonyms: string[]; related: string[] };
type Result = { word: string; language: string; etymology: string | null; dictionary: any[]; senses: Sense[]; relations: { id: string; type: string; definition: string; words: string[] }[]; sources: { dictionary: string; wiktionary: string; dictionaryLicense: string; wordnet: string; wordnetLicense: string }; error?: string };

export function LexicalPanel({ initial, context }: { initial: string; context?: string }) {
  const [word, setWord] = useState(initial), [language, setLanguage] = useState('en'), [data, setData] = useState<Result | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  useEffect(() => {
    if (!word.trim()) { setData(null); setError('Choose a word to explore.'); return; }
    const controller = new AbortController(), timer = setTimeout(async () => {
      setBusy(true); setError('');
      try {
        const response = await fetch(`/api/lexicon/${encodeURIComponent(word.trim())}?lang=${language}`, { signal: controller.signal });
        const result = await response.json();
        if (!response.ok) { setData(null); setError(result.error || 'The entry could not be found.'); }
        else { setData(result); setError(''); }
      } catch { if (!controller.signal.aborted) { setData(null); setError('The word service could not be reached. Try again in a moment.'); } }
      finally { if (!controller.signal.aborted) setBusy(false); }
    }, 220);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [word, language]);
  const dictionary = data?.dictionary ?? [], senses = data?.senses ?? [];
  return <div className="pick-more lexical-panel" aria-label="Dictionary and thesaurus">
    <label className="block text-xs font-semibold text-soft" htmlFor="lexical-word">Explore a word</label>
    {context?.trim() && <p className="rounded-md bg-[var(--wash)] px-2 py-1.5 text-xs leading-relaxed text-soft"><span className="font-semibold">In the passage · </span>{context.trim().slice(0, 360)}</p>}
    <div className="grid grid-cols-[1fr_auto] gap-2"><input id="lexical-word" value={word} onChange={(e) => setWord(e.target.value)} maxLength={64} className="w-full rounded-lg border border-[var(--rule)] bg-transparent px-3 py-2 text-base outline-none focus:border-[var(--ink)]" aria-label="Word to look up" /><select value={language} onChange={(e) => setLanguage(e.target.value)} aria-label="Dictionary language" className="max-w-32 rounded-lg border border-[var(--rule)] bg-transparent px-2 text-sm"><option value="en">English</option><option value="hi">Hindi</option><option value="sa">Sanskrit</option><option value="ur">Urdu</option><option value="ar">Arabic</option><option value="fr">French</option><option value="de">German</option><option value="es">Spanish</option><option value="it">Italian</option><option value="la">Latin</option></select></div>
    {busy && <p className="text-sm text-soft" role="status">Looking through the dictionaries…</p>}
    {error && <p className="text-sm text-soft" role="status">{error}</p>}
    {data?.etymology && <section className="border-t border-[var(--rule)] pt-2 text-sm"><p className="hand text-sm text-soft">Etymology</p><p>{data.etymology}</p></section>}
    {dictionary.map((entry: any, i: number) => <section key={`d${i}`} className="grid gap-1 border-t border-[var(--rule)] pt-2">
      <p className="hand text-sm text-soft">{({ en: 'English', hi: 'Hindi', sa: 'Sanskrit', ur: 'Urdu', ar: 'Arabic', fr: 'French', de: 'German', es: 'Spanish', it: 'Italian', la: 'Latin' } as Record<string, string>)[language] ?? language.toUpperCase()} dictionary · {entry.partOfSpeech} · {entry.pronunciations?.find((p: any) => p.type === 'ipa')?.text || ''}</p>
      {entry.forms?.length > 0 && <p className="text-xs text-soft">Forms: {entry.forms.slice(0, 6).map((f: any) => f.word).join(', ')}</p>}
      {typeof entry.etymology === 'string' && <p className="text-sm"><span className="text-soft">Etymology · </span>{entry.etymology.slice(0, 400)}</p>}
      {(entry.senses ?? []).slice(0, 6).map((sense: any, j: number) => <div key={j} className="pb-2 text-sm">
        <p>{sense.definition}</p>
        {sense.tags?.length > 0 && <p className="text-xs text-soft">{sense.tags.join(' · ')}</p>}
        {sense.examples?.slice(0, 1).map((example: string, k: number) => <p key={k} className="pl-3 text-soft italic">“{example.slice(0, 240)}{example.length > 240 ? '…' : ''}”</p>)}
        {sense.synonyms?.length > 0 && <p className="text-xs text-soft">Synonyms: {sense.synonyms.slice(0, 8).join(', ')}</p>}
        {sense.antonyms?.length > 0 && <p className="text-xs text-soft">Antonyms: {sense.antonyms.slice(0, 8).join(', ')}</p>}
        {sense.translations?.length > 0 && <p className="text-xs text-soft">Across languages: {sense.translations.map((t: any) => `${t.language}: ${t.word}`).join(' · ')}</p>}
        {sense.subsenses?.map((sub: any, k: number) => <p key={k} className="pl-3 text-sm text-soft">↳ {sub.definition}</p>)}
      </div>)}
    </section>)}
    {senses.length > 0 && language === 'en' && <section className="grid gap-2 border-t border-[var(--rule)] pt-2">
      <p className="hand text-sm text-soft">Open English WordNet · senses and relations</p>
      {senses.slice(0, 8).map((sense) => <div key={sense.id} className="grid gap-1 text-sm">
        <p className="text-xs italic text-soft">{sense.partOfSpeech}</p>
        {sense.definition.map((definition, j) => <p key={j}>{definition}</p>)}
        {sense.synonyms.length > 0 && <p><span className="text-soft">Synonyms · </span>{sense.synonyms.join(', ')}</p>}
        {sense.antonyms.length > 0 && <p><span className="text-soft">Antonyms · </span>{sense.antonyms.join(', ')}</p>}
        {sense.related.length > 0 && <p><span className="text-soft">Related forms · </span>{sense.related.join(', ')}</p>}
        {sense.examples.map((example, j) => <p key={j} className="pl-3 text-soft italic">“{example}”</p>)}
      </div>)}
      {data?.relations.map((relation) => <div key={relation.id} className="text-sm"><p className="text-soft">{relation.type}</p><p>{relation.words.join(', ')}</p><p className="text-soft">{relation.definition}</p></div>)}
    </section>}
    {data && <p className="border-t border-[var(--rule)] pt-2 text-[11px] leading-relaxed text-soft">{dictionary.length > 0 && <>Dictionary data from <a href={data.sources.wiktionary} target="_blank" rel="noreferrer" className="underline">Wiktionary</a> via <a href={data.sources.dictionary} target="_blank" rel="noreferrer" className="underline">FreeDictionaryAPI.com</a> ({data.sources.dictionaryLicense}). </>}{data.language === 'en' && senses.length > 0 && <>WordNet: <a href={data.sources.wordnet} target="_blank" rel="noreferrer" className="underline">Open English WordNet</a> ({data.sources.wordnetLicense}; Open English WordNet Community, derived from Princeton WordNet).</>}</p>}
  </div>;
}
