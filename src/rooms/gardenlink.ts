import { plant } from '../lib/garden';
import { note } from '../lib/life';
import { go } from '../lib/router';
import { say } from '../ui/kit';

/** Plants something and offers the way there. */
export function gardenPlant(...a: Parameters<typeof plant>) { const b = plant(...a); note('link', a[1]?.book); say(`Planted in ${b.title}.`, { act: { t: 'See it', go: () => go({ room: 'ideas', id: b.id }) } }); }
