[stdout cut: the last 4000 of 8301 bytes]
uote = Rec & {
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