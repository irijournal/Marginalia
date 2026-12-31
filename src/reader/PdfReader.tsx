'use client';
import type { Book } from '../lib/types';
import { go } from '../lib/router';
import { Button, Empty } from '../ui/kit';

export function PdfReader({ book }: { book: Book; jump?: string }) {
  return <div className="grid min-h-dvh place-items-center bg-paper p-6"><Empty motif="lamp" title={`${book.title} is safe on your shelf`} act={<Button look="solid" icon="town" onClick={() => go('town')}>Back to the town</Button>}>PDF pages open in the next update. Everything else on the shelf can be read and written on now.</Empty></div>;
}
