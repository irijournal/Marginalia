import type { BookState, Crown, DoorKind, Plan, Prop, WindowKind } from '../art/building';
import type { CoverLayout } from '../art/cover';
import type { FaceKey } from '../art/lettering';
import type { MotifName } from '../art/motifs';
import type { Wall } from '../art/palette';
import type { ArgumentMap } from './figvoice';

export type Id = string;
/** Everything saved has an id, when it was made and when it last changed. */
export type Rec = { id: Id; at: number; up: number; /** arrived with the starter shelf */ demo?: boolean };

export type Hood = 'literature' | 'history' | 'philosophy' | 'poetry' | 'mystery' | 'research';
export const HOODS: Record<Hood, string> = { literature: 'Literature Lane', history: 'History Row', philosophy: 'Philosophers’ Walk', poetry: 'Poetry Quarter', mystery: 'Mystery Court', research: 'Research Yard' };
export type { BookState };

/** Where you are: chapter, block and character for text; page for PDF. */
export type Pos = { ch: number; b: number; o: number } | { page: number };
export const isPage = (p: Pos | undefined): p is { page: number } => !!p && 'page' in p;

export type Design = {
  wall?: Wall; wallIndex?: number; face?: FaceKey; face2?: FaceKey; motif?: MotifName;
  plan?: Plan; crown?: Crown; window?: WindowKind; door?: DoorKind; props?: Prop[]; cover?: CoverLayout; w?: number; h?: number;
};

export type SourceKind = 'sample' | 'upload' | 'gutenberg' | 'sarit' | 'openlibrary' | 'link' | 'paste' | 'feed' | 'friend';
export type BookFormat = 'text' | 'epub' | 'pdf' | 'web' | 'bookmark';
export type BookKind = 'book' | 'article' | 'essay' | 'paper' | 'poem';
export type Book = Rec & {
  title: string; author: string; year?: string; publisher?: string; language?: string; subjects?: string[]; about?: string;
  kind: BookKind; format: BookFormat;
  source: { kind: SourceKind; url?: string; site?: string; file?: string; ref?: string; note?: string; rights?: string };
  /** Key of the readable text (a Flow), and of the untouched original file. */
  text?: string; file?: string; coverImage?: string;
  words: number; pages?: number;
  state: BookState; progress: number; pos?: Pos; furthest?: number; openedAt?: number; finishedAt?: number;
  /** Listening keeps its own place. */
  heard?: Pos; fav?: boolean; tags: string[]; shelves: string[]; hood: Hood; design: Design; order: number;
};

/* ---------- readable text ---------- */
/** x is inline text; em/strong/small-caps kept as marks so offsets stay plain-text offsets. */
export type Span = [from: number, to: number, kind: 'i' | 'b' | 'sc' | 'sup'];
export type Block = { t: 'p' | 'h' | 'sub' | 'q' | 'v' | 'hr' | 'img' | 'li' | 'pre' | 'note'; x: string; s?: Span[]; cfi?: string; src?: string; alt?: string; n?: number };
export type Chapter = { id: string; title: string; blocks: Block[]; href?: string };
export type Flow = { chapters: Chapter[]; lang?: string; notice?: string };

/* ---------- marks ---------- */
export type ToolName = 'pencil' | 'pen' | 'coloured' | 'crayon' | 'highlighter';
export type ShapeName = 'line' | 'arrow' | 'rect' | 'circle' | 'bracket' | 'underline';
/** Points are x, y, pressure triples, kept as numbers so nothing is ever flattened to pixels. */
export type Stroke = { tool: ToolName; color: string; w: number; o: number; pts: number[]; shape?: ShapeName };
export type Meaning = 'important' | 'beautiful' | 'evidence' | 'theory' | 'question' | 'disagree' | (string & {});
export type Anchor = { ch: number; b: number; o: number; side?: 'l' | 'r'; cfi?: string } | { page: number };
export type RangeStyle = 'highlight' | 'underline' | 'wavy' | 'circle' | 'bracket' | 'strike';
export type Mark = Rec & {
  book: Id; kind: 'ink' | 'range' | 'note' | 'bookmark'; a: Anchor;
  /** ink: relative to the anchor, in ems of the reading size (text) or in PDF points (pdf) */
  strokes?: Stroke[];
  /** range: runs from the anchor to here */
  to?: { b: number; o: number }; style?: RangeStyle; color?: string; meaning?: Meaning; text?: string; before?: string; after?: string;
  rects?: number[][];
  note?: string; noteKind?: 'note' | 'question' | 'reference'; dy?: number;
  /** words typed straight onto the page: where, in ink units from the anchor, and how large */
  spot?: [number, number]; size?: number;
};
export type Quote = Rec & {
  book?: Id; poem?: Id; text: string; title: string; author: string; where?: string; page?: number; pos?: Pos; year?: string;
  note?: string; tags: string[]; lists: string[]; color: string; meaning?: Meaning; mark?: Id;
  /** a visual clipping keeps its picture as well */
  image?: string; iw?: number; ih?: number; url?: string;
};

/* ---------- notebook, boards, poems ---------- */
export type Paper = 'blank' | 'ruled' | 'dotted' | 'graph' | 'cream';
export type NotePage = Rec & { book?: Id; title: string; section: string; paper: Paper; body: string; strokes: Stroke[]; order: number };
export type NodeKind = 'card' | 'sticky' | 'title' | 'quote' | 'question' | 'image' | 'book' | 'claim' | 'evidence' | 'objection' | 'event';
export type BoardNode = { id: Id; kind: NodeKind; x: number; y: number; w: number; h?: number; text: string; color?: string; ref?: { type: 'quote' | 'book' | 'poem' | 'board'; id: Id }; date?: string; image?: string; r?: number; group?: string };
export type BoardEdge = { id: Id; a: Id; b: Id; label?: string; kind?: 'link' | 'supports' | 'opposes' | 'leads' };
export type Layout = 'free' | 'mind' | 'cluster' | 'graph' | 'timeline' | 'argument' | 'index' | 'scrapbook';
export type Board = Rec & { title: string; type: 'garden' | 'sketch' | 'project'; layout: Layout; paper: Paper; nodes: BoardNode[]; edges: BoardEdge[]; strokes: Stroke[]; books: Id[]; quotes: Id[]; view?: { x: number; y: number; k: number }; question?: string };
export type Poem = Rec & {
  title: string; poet: string; year?: string; lines: string[]; translator?: string; original?: { lang: string; lines: string[] }; also?: { by: string; lines: string[] }[];
  source: { kind: SourceKind | 'anthology'; name: string; url?: string }; lists: string[]; fav?: boolean; about?: string; recording?: string;
  /** line index, or line:from-to for words */
  marks: { line: number; from: number; to: number; style: RangeStyle; color: string }[]; responses: { id: Id; at: number; kind: 'reading' | 'response' | 'question'; text: string; /** the words it answers */ words?: string; line?: number }[]; last?: number; lang?: string; /** when it was last said without looking */ known?: number;
};

/* ---------- time, prompts, rewards ---------- */
export type Session = Rec & { book?: Id; poem?: Id; start: number; end: number; secs: number; pages: number; words: number; mode: 'read' | 'listen' | 'write'; planned?: number };
export type EventRec = Rec & { kind: 'mark' | 'note' | 'quote' | 'link' | 'question' | 'source' | 'finish' | 'poem' | 'sketch' | 'thought' | 'cite' | 'recall'; book?: Id; topic?: string };
export type Parked = Rec & { text: string; book?: Id; where?: string; done?: boolean };
export type Earned = Rec & { kind: 'card' | 'stamp' | 'unlock' | 'acorn'; key: string; n?: number };
export type Recommendation = Rec & { title: string; author: string; why?: string; from: string; status: 'new' | 'kept' | 'passed'; url?: string; quote?: string; demo?: boolean };
export type Appointment = Rec & { title: string; start: number; mins: number; book?: Id; pos?: Pos; where: 'here' | 'google'; ref?: string; kind: 'session' | 'deadline'; done?: boolean };
export type Turn = { who: 'me' | 'fig'; text: string; at: number; /** the words it was about */ passage?: string; sources?: { n: number; label: string; book?: Id; poem?: Id; quote?: Id; pos?: Pos; text: string }[]; map?: ArgumentMap; board?: Id; cut?: boolean };
export type Chat = Rec & { book?: Id; poem?: Id; turns: Turn[] };

export type Collections = {
  books: Book; marks: Mark; quotes: Quote; pages: NotePage; boards: Board; poems: Poem; sessions: Session; events: EventRec;
  parked: Parked; earned: Earned; recommendations: Recommendation; appointments: Appointment; chats: Chat;
};
export type CollName = keyof Collections;
export const COLLS: CollName[] = ['books', 'marks', 'quotes', 'pages', 'boards', 'poems', 'sessions', 'events', 'parked', 'earned', 'recommendations', 'appointments', 'chats'];
