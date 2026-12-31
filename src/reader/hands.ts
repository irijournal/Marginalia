'use client';
import { useEffect, useMemo, useRef, type PointerEvent as PE, type RefObject } from 'react';
import type { Two } from '../ink/InkLayer';
import type { Desk } from './desk';

export type Hands = ReturnType<typeof useHands>;
/** A page that can be brought closer and moved about. Which ways it can move depends on how close it is. */
export type Cam = { free: () => { x: boolean; y: boolean }; start: () => void; move: (dx: number, dy: number, scale: number, x: number, y: number) => void; end: (vx: number, vy: number) => void };
/** Two fingers on a long page mean pinching, so the browser is asked not to scroll with them. */
export function useTwoFingers(long: RefObject<HTMLElement | null>, on: boolean) { useEffect(() => { const r = long.current; if (!on || !r) return; const f = (e: TouchEvent) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }; r.addEventListener('touchmove', f, { passive: false }); return () => r.removeEventListener('touchmove', f); }, [long, on]); }
type From = { id: number; x: number; y: number; t: number; kind: string; busy: boolean; axis: '' | 'x' | 'y'; dx: number };
/**
 * What fingers, a mouse or a stylus do to the paper when they are not writing on it:
 * swipe or tap the edges to turn, tap the middle for the bars, pinch to change the type size.
 */
export function useHands(o: { d: Desk; geo: { phone: boolean; xs: number[]; colW: number; cols: number }; stage: RefObject<HTMLDivElement | null>; paper: RefObject<HTMLDivElement | null>; turn: (d: 1 | -1) => void; resize?: (k: number) => void; hit?: (x: number, y: number) => boolean; cam?: Cam; /** the long page, when the book scrolls */ long?: RefObject<HTMLDivElement | null> }) {
  const now = useRef(o); now.current = o; const onBar = useRef(false);
  return useMemo(() => {
    const fingers = new Map<number, [number, number]>(); let from: From | null = null, pinch: { d: number; k: number; x: number; y: number } | null = null, pan = 0, moving = false, trail: [number, number, number][] = [];
    const mid = (): [number, number] => { const [a, b] = [...fingers.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }, onStage = (x: number, y: number): [number, number] => { const s = now.current.stage.current?.getBoundingClientRect(); return [x - (s?.left ?? 0), y - (s?.top ?? 0)]; };
    const el = () => now.current.paper.current; const rest = () => { const p = el(); if (!p) return; p.classList.add('settling'); p.style.translate = ''; p.style.scale = ''; setTimeout(() => p.classList.remove('settling'), 220); };
    /* On one long page, up and down belong to scrolling and sideways to the margins. */
    const aside = (dx: number) => { const { d, geo } = now.current; rest(); if (!geo.phone) return; const next = dx > 0 ? { l: null, c: 'l', r: 'c' }[d.slide] : { r: null, c: 'r', l: 'c' }[d.slide]; if (next) d.setSlide(next as 'l' | 'c' | 'r'); };
    let roll: { top: number; y: number; t: number; v: number } | null = null, coast = 0;
    const drag = (dy: number, y: number, t: number) => { const r = now.current.long?.current; if (!r) return; cancelAnimationFrame(coast); roll ??= { top: r.scrollTop, y, t, v: 0 }; r.scrollTop = roll.top - dy; if (t > roll.t) { roll.v = roll.v * 0.6 + ((roll.y - y) / (t - roll.t)) * 0.4; roll.y = y; roll.t = t; } };
    const release = () => { const r = now.current.long?.current; let v = roll?.v ?? 0, was = performance.now(); roll = null; if (!r || Math.abs(v) < 0.08) return; const step = (t: number) => { const dt = Math.min(40, t - was); was = t; r.scrollTop += v * dt; v *= Math.pow(0.9965, dt); if (Math.abs(v) > 0.03) coast = requestAnimationFrame(step); }; coast = requestAnimationFrame(step); };
    const swipe = (dx: number) => { if (now.current.long) { aside(dx); return; } const { d, geo, turn } = now.current; if (geo.phone && ((d.slide === 'l' && dx < 0) || (d.slide === 'r' && dx > 0))) { d.setSlide('c'); rest(); return; } turn(dx < 0 ? 1 : -1); setTimeout(() => { if (el()?.style.translate) rest(); }, 160); };
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    const tap = (e: PE, was: From) => {
      const { d, geo, stage, turn, hit } = now.current, p = el()?.getBoundingClientRect(), s = stage.current?.getBoundingClientRect(); if (!p || !s) return; const x = e.clientX - p.left, y = e.clientY - p.top;
      if (hit?.(x, y)) return; if (was.busy) { d.pick(null); return; } if (geo.phone && d.slide !== 'c' && !d.writing) { d.setSlide('c'); return; }
      if (now.current.long) { if (was.kind !== 'mouse' && !d.writing) d.setBars(!d.bars); return; }
      const at = (e.clientX - s.left) / s.width; if (was.kind === 'mouse') { const L = geo.xs[0] - 10, R = geo.xs[geo.cols - 1] + geo.colW + 10; if (x < L) turn(-1); else if (x > R) turn(1); d.setBars(false); return; }
      if (at < 0.24) { d.setBars(false); turn(-1); } else if (at > 0.76) { d.setBars(false); turn(1); } else if (!d.writing) d.setBars(!d.bars);
    };
    return {
      onBar,
      /** a turn that began at the very edge, where the phone took the finger away */
      swipe(dir: 1 | -1) { if (now.current.long) return; const f = now.current.cam?.free(); if (!f?.x) swipe(-dir); },
      onPointerDown(e: PE) {
        onBar.current = !!(e.target as Element).closest('.bar,.tray,.pick,.sheet,.menu,.listen,[data-live]'); if (onBar.current || (e.pointerType === 'mouse' && e.button !== 0)) { from = null; return; }
        if (e.pointerType === 'touch') { fingers.set(e.pointerId, [e.clientX, e.clientY]); if (fingers.size === 2) { from = null; moving = false; const [x, y] = mid(); pinch = { d: spread(), k: 1, x, y }; now.current.cam?.start(); return; } }
        cancelAnimationFrame(coast); const s = getSelection(); from = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, kind: e.pointerType, busy: (!!s && !s.isCollapsed) || !!now.current.d.picked, axis: '', dx: 0 };
      },
      onPointerMove(e: PE) {
        if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
        if (pinch && fingers.size === 2) { pinch.k = spread() / pinch.d; const cam = now.current.cam; if (cam) { const [x, y] = mid(); cam.move(x - pinch.x, y - pinch.y, pinch.k, ...onStage(pinch.x, pinch.y)); return; } const p = el(); if (p && now.current.resize) p.style.scale = String(1 + (Math.max(0.6, Math.min(1.7, pinch.k)) - 1) * 0.3); return; }
        if (!from || e.pointerId !== from.id || (from.kind === 'mouse' && !(now.current.cam && now.current.d.writing))) return; const dx = e.clientX - from.x, dy = e.clientY - from.y, cam = now.current.cam;
        if (moving) { trail.push([e.timeStamp, e.clientX, e.clientY]); if (trail.length > 6) trail.shift(); cam?.move(dx, dy, 1, 0, 0); return; }
        if (from.kind === 'pen' && !now.current.d.writing && Math.hypot(dx, dy) > 8) { const s = getSelection(); if (!s || s.isCollapsed) { from = null; now.current.d.setView('writing'); return; } }
        if (!from.axis) { const s = getSelection(); if (s && !s.isCollapsed) { from = null; return; } if (Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(dy) * 1.25) from.axis = 'x'; else if (Math.abs(dy) > 12) from.axis = 'y'; if (from.axis && cam) { const f = cam.free(); if (from.axis === 'x' ? f.x : f.y) { moving = true; trail = [[e.timeStamp, e.clientX, e.clientY]]; cam.start(); return; } } }
        if (from.axis === 'y' && now.current.long && now.current.d.writing) { drag(dy, e.clientY, e.timeStamp); return; }
        if (from.axis === 'x') { from.dx = dx; const p = el(); if (p) p.style.translate = `${dx * (now.current.long ? (now.current.geo.phone ? 0.4 : 0) : 0.62)}px 0`; }
      },
      onPointerUp(e: PE) {
        const had = fingers.delete(e.pointerId); if (moving) { moving = false; from = null; const a = trail[0], b = trail[trail.length - 1], dt = b && a ? b[0] - a[0] : 0; now.current.cam?.end(dt > 8 && e.timeStamp - b[0] < 60 ? (b[1] - a[1]) / dt : 0, dt > 8 && e.timeStamp - b[0] < 60 ? (b[2] - a[2]) / dt : 0); return; }
        if (pinch && had) { if (fingers.size < 2) { const k = pinch.k; pinch = null; if (now.current.cam) { now.current.cam.end(0, 0); return; } rest(); if (Math.abs(k - 1) > 0.12) now.current.resize?.(k); } return; }
        const f = from; from = null; if (roll) release(); if (!f || e.pointerId !== f.id) return; const dx = e.clientX - f.x, dy = e.clientY - f.y, dt = e.timeStamp - f.t;
        if (f.axis === 'x') { if (Math.abs(dx) > 46 || (Math.abs(dx) > 20 && Math.abs(dx) / dt > 0.35)) swipe(dx); else rest(); return; }
        if (Math.hypot(dx, dy) < 9 && dt < 450 && !(e.target as Element).closest('a,button,input,textarea,select')) tap(e, f);
      },
      onPointerCancel(e: PE) { fingers.delete(e.pointerId); if ((moving || pinch) && now.current.cam) now.current.cam.end(0, 0); moving = false; if (fingers.size < 2) pinch = null; from = null; rest(); },
      /** Two fingers while the pencil is out: slide the paper to a margin, or on past it to the next page. */
      two(t: Two) {
        const p = el(), { d, geo, turn, cam } = now.current; if (cam) { if (t.phase === 'start') { from = null; pinch = null; moving = false; fingers.clear(); cam.start(); } else if (t.phase === 'move') cam.move(t.dx, t.dy, t.scale, ...onStage(t.x, t.y)); else cam.end(0, 0); return; }
        if (t.phase === 'start') { pan = 0; from = null; pinch = null; fingers.clear(); roll = null; cancelAnimationFrame(coast); return; }
        if (now.current.long) { if (t.phase === 'move') { if (!roll && Math.abs(t.dx) > 24 && Math.abs(t.dx) > Math.abs(t.dy) * 1.6) pan = t.dx; if (!pan) { if (roll || Math.abs(t.dy) > 6) drag(t.dy, t.y + t.dy, performance.now()); } else pan = t.dx; return; } const x = pan; pan = 0; if (x) aside(x); else release(); return; }
        if (t.phase === 'move') { pan = Math.abs(t.dx) > Math.abs(t.dy) ? t.dx : pan; if (p) p.style.translate = `${pan * 0.8}px 0`; return; }
        const x = pan; pan = 0; if (Math.abs(x) < 38) { rest(); return; } if (!geo.phone) { swipe(x); return; }
        const next = x > 0 ? { l: null, c: 'l', r: 'c' }[d.slide] : { r: null, c: 'r', l: 'c' }[d.slide]; if (next) { d.setSlide(next as 'l' | 'c' | 'r'); rest(); } else { turn(x > 0 ? -1 : 1); setTimeout(rest, 60); }
      },
    };
  }, []);
}
