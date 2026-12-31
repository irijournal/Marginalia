'use client';
import { Component, type ErrorInfo, type ReactNode } from 'react';

/** If a room falls over, the books and marks are still safe on the device. This says so and offers the way back in. */
export class Guard extends Component<{ children: ReactNode; small?: boolean; onReset?: () => void }, { bad?: Error }> {
  state: { bad?: Error } = {};
  static getDerivedStateFromError(bad: Error) { return { bad }; }
  componentDidCatch(e: Error, i: ErrorInfo) { console.error(e, i.componentStack); }
  render() {
    const { bad } = this.state; if (!bad) return this.props.children;
    const lost = /dynamically imported module|Importing a module|Failed to fetch|Load failed|preload/i.test(bad.message);
    return <div role="alert" style={{ display: 'grid', placeContent: 'center', justifyItems: 'center', gap: '.7rem', minHeight: this.props.small ? '50vh' : '100dvh', padding: '1.5rem', textAlign: 'center' }}>
      <h1 style={{ fontSize: '1.7rem' }}>{lost ? 'This page did not finish loading' : 'This room could not be opened'}</h1>
      <p style={{ maxWidth: '34ch', lineHeight: 1.45 }}>{lost ? 'The connection dropped or the app was just updated. Your books and marks are safe on this device.' : 'Your books and marks are safe on this device. Load the page again, or go back to the town.'}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.6rem', justifyContent: 'center' }}><button type="button" className="btn btn-solid" onClick={() => location.reload()}>Load it again</button><button type="button" className="btn btn-line" onClick={() => { this.setState({ bad: undefined }); this.props.onReset?.(); }}>Go to the town</button></div>
      {!lost && <details style={{ maxWidth: '46ch', fontSize: '.92rem' }}><summary>What went wrong</summary><p style={{ overflowWrap: 'anywhere' }}>{bad.message}</p></details>}
    </div>;
  }
}
