'use client';
import { Button, Empty, Page } from '../ui/kit';
import { go } from '../lib/router';
export default function Read() { return <Page title="Reading room"><Empty motif="lamp" title="Still being painted" act={<Button look="solid" icon="town" onClick={() => go('town')}>Back to the town</Button>}>This room is next on the list. The town, the library and every cover already work.</Empty></Page>; }
