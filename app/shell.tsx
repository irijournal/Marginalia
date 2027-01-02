'use client';

import { AuthGate } from '../src/ui/AuthGate';

/** Keep the entry gate in the initial bundle so it cannot hang behind a lazy chunk. */
export default function Shell() {
  return <AuthGate />;
}
