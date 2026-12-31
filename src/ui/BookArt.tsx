'use client';
import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Book } from '../lib/types';
import { useCover, useLook, useSpine } from '../lib/design';
import { loadBlob } from '../lib/store';
import { cx, useTheme } from './kit';
import { COVER_H, COVER_W } from '../art/cover';

/** Draws only once it is near the screen. */
export function useNear<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const r = useRef<T>(null), [on, set] = useState(false);
  useEffect(() => { if (on || !r.current) return; if (typeof IntersectionObserver === 'undefined') { set(true); return; } const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) { set(true); io.disconnect(); } }, { rootMargin: '500px' }); io.observe(r.current); return () => io.disconnect(); }, [on]);
  return [r, on];
}
function useOwnCover(b: Book): string | undefined { const [u, set] = useState<string>(); useEffect(() => { if (!b.coverImage) { set(undefined); return; } if (/^(data:|https?:)/.test(b.coverImage)) { set(b.coverImage); return; } let off = false; void loadBlob<string>(b.coverImage).then((v) => { if (!off && typeof v === 'string') set(v); }); return () => { off = true; }; }, [b.coverImage]); return u; }

export const Front = memo(function Front({ b, className, style, eager }: { b: Book; className?: string; style?: CSSProperties; eager?: boolean }) {
  const t = useTheme(), look = useLook(b, t), [r, near] = useNear<HTMLSpanElement>(), own = useOwnCover(b), svg = useCover(look, t, (near || !!eager) && !own);
  return <span ref={r} className={cx('front', className)} style={{ '--w': look.cover.wall.base, ...style } as CSSProperties} aria-hidden>{own ? <img src={own} alt="" /> : svg && <svg viewBox={`0 0 ${COVER_W} ${COVER_H}`} preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: svg }} />}</span>;
});
export const Spine = memo(function Spine({ b, h, className, style, eager }: { b: Book; h: number; className?: string; style?: CSSProperties; eager?: boolean }) {
  const t = useTheme(), look = useLook(b, t), [r, near] = useNear<HTMLSpanElement>(), svg = useSpine(look, t, near || !!eager);
  return <span ref={r} className={cx('spine', className)} style={{ width: (look.spine * h) / COVER_H, height: h, '--w': look.cover.wall.base, ...style } as CSSProperties} aria-hidden>{svg && <svg viewBox={`0 0 ${look.spine} ${COVER_H}`} preserveAspectRatio="none" dangerouslySetInnerHTML={{ __html: svg }} />}</span>;
});
/** The whole object: spine and front together, turned by hand. */
export function SolidBook({ b, w = 210 }: { b: Book; w?: number }) {
  const t = useTheme(), look = useLook(b, t), h = (w * COVER_H) / COVER_W, sp = Math.max(15, (look.spine * w) / COVER_W), [a, setA] = useState(27), from = useRef<{ x: number; a: number } | null>(null);
  return <div className="solid touch-pan-y" style={{ width: w + sp * 0.9, height: h + 6 }} role="img" aria-label={`${b.title}, front cover and spine. Drag to turn it.`} onPointerDown={(e) => { from.current = { x: e.clientX, a }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (from.current) setA(Math.max(-8, Math.min(82, from.current.a + (e.clientX - from.current.x) * 0.45))); }} onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}>
    <div className="solid-in" style={{ width: w, height: h, marginLeft: sp * 0.8, transform: `rotateY(${a}deg)`, transition: from.current ? 'none' : undefined }}>
      <span className="edge" style={{ width: w - 4, height: h - 8, top: 4, left: 2, transform: `translateZ(${-sp / 2}px)` }} />
      <Spine b={b} h={h} eager style={{ width: sp, left: -sp, transformOrigin: '100% 50%', transform: `translateZ(${sp / 2}px) rotateY(-90deg)` }} />
      <Front b={b} eager style={{ width: w, left: 0, transform: `translateZ(${sp / 2}px)` }} />
    </div>
  </div>;
}
