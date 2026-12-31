import type { MotifName } from '../art/motifs';
import type { Tally } from '../lib/life';

const up = (n: number, of: number) => Math.min(1, n / of);
export type ClubCard = { key: string; name: string; motif: MotifName; line: string; how: string; need: (t: Tally) => number };
export const CARDS: ClubCard[] = [
  { key: 'night', name: 'The Night Reader', motif: 'moon', line: 'One more page, said the page.', how: 'Read after ten in the evening, three times', need: (t) => up(t.late, 3) },
  { key: 'hunter', name: 'The Quote Hunter', motif: 'magnifier', line: 'Knows a good sentence by its footprints.', how: 'Keep ten quotations', need: (t) => up(t.quotes, 10) },
  { key: 'margin', name: 'The Margin Artist', motif: 'quill', line: 'The edges of the page belong to you.', how: 'Make twenty marks by hand', need: (t) => up(t.ink, 20) },
  { key: 'historian', name: 'The Curious Historian', motif: 'scroll', line: 'Asks who wrote it, and for whom.', how: 'Read from History Row five times', need: (t) => up(t.history, 5) },
  { key: 'poetry', name: 'The Poetry Collector', motif: 'swallow', line: 'Carries small things a long way.', how: 'Read twelve poems', need: (t) => up(t.poems, 12) },
  { key: 'detective', name: 'The Intellectual Detective', motif: 'spectacles', line: 'Follows the argument out of the room.', how: 'Ask ten questions in the margins', need: (t) => up(t.questions, 10) },
  { key: 'stars', name: 'The Constellation Maker', motif: 'stars', line: 'Draws lines between far-off things.', how: 'Join fifteen ideas together', need: (t) => up(t.links, 15) },
  { key: 'dipper', name: 'The Happy Dipper', motif: 'teacup', line: 'Ten minutes is a proper amount of reading.', how: 'Have eight short sittings', need: (t) => up(t.short, 8) },
  { key: 'wanderer', name: 'The Wanderer', motif: 'balloon', line: 'Never did like a straight road.', how: 'Read in four neighbourhoods', need: (t) => up(t.hoods, 4) },
  { key: 'dissenter', name: 'The Polite Dissenter', motif: 'umbrella', line: 'Brings an umbrella to every argument.', how: 'Mark five disagreements', need: (t) => up(t.disagrees, 5) },
  { key: 'listener', name: 'The Listener', motif: 'owl', line: 'Hears the comma.', how: 'Listen three times', need: (t) => up(t.listens, 3) },
  { key: 'cutter', name: 'The Paper Cutter', motif: 'bee', line: 'Snip. Keep. Snip.', how: 'Clip six pictures from pages', need: (t) => up(t.clips, 6) },
  { key: 'gardener', name: 'The Idea Gardener', motif: 'sprig', line: 'Waters it and waits.', how: 'Grow three boards', need: (t) => up(t.boards, 3) },
  { key: 'lamplighter', name: 'The Lamplighter', motif: 'lantern', line: 'Opens a door and leaves the light on.', how: 'Open eight different books', need: (t) => up(t.opened, 8) },
  { key: 'finisher', name: 'The Last Page', motif: 'key', line: 'Closes the cover, sits for a minute.', how: 'Finish a book', need: (t) => up(t.finished, 1) },
  { key: 'scholar', name: 'The Footnote', motif: 'manicule', line: 'Small print, large opinions.', how: 'Copy five citations', need: (t) => up(t.cites, 5) },
  { key: 'dawn', name: 'The Early Bird', motif: 'sun', line: 'Reads the world before it starts.', how: 'Read before eight in the morning, twice', need: (t) => up(t.early, 2) },
  { key: 'snail', name: 'The Slow Reader', motif: 'snail', line: 'Gets there. Sees more.', how: 'Read for five hours altogether', need: (t) => up(t.secs, 18000) },
];
export type Quest = { key: string; name: string; line: string; need: (t: Tally) => number; acorns: number };
/** Optional, one at a time if you like, and none of them expire. */
export const QUESTS: Quest[] = [
  { key: 'q1', name: 'Five minutes of anything', line: 'Open any book and read for five minutes.', need: (t) => up(t.secs, 300), acorns: 5 },
  { key: 'q2', name: 'Say something back', line: 'Write one note in a margin.', need: (t) => up(t.notes + t.ink, 1), acorns: 5 },
  { key: 'q3', name: 'Two books, one thought', line: 'Join two ideas on a board.', need: (t) => up(t.links, 1), acorns: 8 },
  { key: 'q4', name: 'Learn a stanza', line: 'Read the same collection of poems until one sticks. Favourite it.', need: (t) => up(t.poemFavs, 1), acorns: 6 },
  { key: 'q5', name: 'Where does it come from?', line: 'Copy a full citation for a quotation.', need: (t) => up(t.cites, 1), acorns: 6 },
  { key: 'q6', name: 'Remember without looking', line: 'Try one recall question after a reading.', need: (t) => up(t.recalls, 1), acorns: 8 },
];
export const UNLOCKS: { key: string; name: string; kind: 'companion' | 'bookmark' | 'lamp'; cost: number; motif: MotifName; line: string }[] = [
  { key: 'snail', name: 'Bartholomew the snail', kind: 'companion', cost: 15, motif: 'snail', line: 'Crosses the bottom of the page, eventually.' },
  { key: 'moth', name: 'A lamplight moth', kind: 'companion', cost: 25, motif: 'moth', line: 'Sits by the page number after dark.' },
  { key: 'swallow', name: 'A swallow', kind: 'companion', cost: 35, motif: 'swallow', line: 'Turns up when you turn the page.' },
  { key: 'cat', name: 'The library cat', kind: 'companion', cost: 50, motif: 'cat', line: 'Will sit wherever you were about to write.' },
  { key: 'owl', name: 'A small owl', kind: 'companion', cost: 60, motif: 'owl', line: 'Reads over your shoulder. Says nothing.' },
  { key: 'feather', name: 'Feather bookmark', kind: 'bookmark', cost: 20, motif: 'quill', line: 'Replaces the ribbon in your reader.' },
  { key: 'sprig', name: 'Pressed sprig', kind: 'bookmark', cost: 20, motif: 'sprig', line: 'Someone left it at an important page.' },
  { key: 'key', name: 'Brass key', kind: 'bookmark', cost: 30, motif: 'key', line: 'Heavy enough to hold the page open.' },
  { key: 'moonlamp', name: 'Moon lamps', kind: 'lamp', cost: 40, motif: 'moon', line: 'The street lamps turn into small moons.' },
];
