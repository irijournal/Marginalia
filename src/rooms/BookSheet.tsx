[stdout cut: the last 4000 of 15381 bytes]
 })} options={opt<Plan>({ classic: 'Town house', author: 'Author first', vertical: 'Tall and thin', shop: 'Corner shop', balcony: 'With a balcony', ornate: 'Ornate' })} /></Field>
      <Field label="Roof"><Select value={(d.crown ?? '') as Crown | ''} onChange={(v) => set({ crown: v || undefined })} options={opt<Crown>({ plain: 'Flat', gable: 'Gable', dome: 'Dome', turret: 'Turret', battlement: 'Battlements', mansard: 'Mansard', chimneys: 'Chimneys', pediment: 'Pediment', grass: 'Grass roof' })} /></Field>
      <Field label="Windows"><Select value={(d.window ?? '') as WindowKind | ''} onChange={(v) => set({ window: v || undefined })} options={opt<WindowKind>({ sash: 'Sash', arch: 'Arched', round: 'Porthole', gothic: 'Gothic', ogee: 'Ogee', deco: 'Deco', tall: 'Tall' })} /></Field>
      <Field label="Door"><Select value={(d.door ?? '') as DoorKind | ''} onChange={(v) => set({ door: v || undefined })} options={opt<DoorKind>({ arch: 'Arched', pilaster: 'Columns', studded: 'Studded', round: 'Round', double: 'Double', ogee: 'Ogee', tiny: 'With a tiny one beside it', plain: 'Plain' })} /></Field></div>
    <Field label="Picture"><div className="flex max-h-40 flex-wrap gap-1 overflow-auto p-1" role="radiogroup" aria-label="Picture">{MOTIFS.map((m) => <button key={m} type="button" role="radio" aria-checked={look.cover.motif === m} aria-label={m} className={cx('rounded-md p-1 hover:bg-wash', look.cover.motif === m && 'bg-(--glow)')} onClick={() => set({ motif: m })}><Motif name={m} size={34} /></button>)}</div></Field>
    <div className="flex flex-wrap gap-2"><Button small icon="refresh" onClick={shuffle}>Surprise me</Button><Button small icon="upload" onClick={() => file.current?.click()}>Use my own cover</Button>{b.coverImage && <Button small look="text" onClick={() => patch('books', b.id, { coverImage: undefined })}>Back to the drawn cover</Button>}<input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void own(e.target.files?.[0]); e.target.value = ''; }} /></div>
  </div><div className="hidden justify-self-center lg:block">{house && <svg className="lit" width={132} viewBox={`-4 ${house.top - 6} ${house.w + house.d + 8} ${30 - house.top}`} role="img" aria-label="Its building in the town" dangerouslySetInnerHTML={{ __html: house.svg }} />}</div></div>;
}
function Details({ b }: { b: Book }) {
  const set = (p: Partial<Book>) => patch('books', b.id, p);
  return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Title"><Input defaultValue={b.title} onBlur={(e) => e.target.value.trim() && set({ title: e.target.value.trim() })} /></Field><Field label="Author"><Input defaultValue={b.author} onBlur={(e) => set({ author: e.target.value.trim() })} /></Field>
    <Field label="Year"><Input defaultValue={b.year} onBlur={(e) => set({ year: e.target.value.trim() || undefined })} /></Field><Field label="Publisher"><Input defaultValue={b.publisher} onBlur={(e) => set({ publisher: e.target.value.trim() || undefined })} /></Field>
    <Field label="Kind"><Select value={b.kind} onChange={(kind: BookKind) => set({ kind })} options={[{ v: 'book', t: 'Book' }, { v: 'article', t: 'Article' }, { v: 'essay', t: 'Essay' }, { v: 'paper', t: 'Academic paper' }, { v: 'poem', t: 'Poem' }]} /></Field>
    <Field label="Neighbourhood"><Select value={b.hood} onChange={(hood: Hood) => set({ hood })} options={(Object.keys(HOODS) as Hood[]).map((v) => ({ v, t: HOODS[v] }))} /></Field>
    <div className="sm:col-span-2"><Field label="Subjects"><TagInput label="Add a subject" value={b.subjects ?? []} onChange={(subjects) => set({ subjects })} /></Field></div>
    <div className="sm:col-span-2"><Field label="About it"><TextArea value={b.about ?? ''} onChange={(e) => set({ about: e.target.value })} /></Field></div>
    <Field label="Link"><Input type="url" defaultValue={b.source.url} onBlur={(e) => set({ source: { ...b.source, url: e.target.value.trim() || undefined } })} /></Field>
  </div>;
}
void Chips; void Icon; void get; void put;