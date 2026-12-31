'use client';
import { useMemo } from 'react';
import type { Layout } from '../../lib/types';

/** Small drawings of how each kind of board lies on the table. */
const box = (x: number, y: number, w: number, h: number, c = 'var(--lift)', r = 0) => `<g transform="rotate(${r} ${x + w / 2} ${y + h / 2})"><path d="M${x} ${y + 1}L${x + w} ${y - 0.6}L${x + w - 0.7} ${y + h}L${x + 0.6} ${y + h + 0.7}Z" fill="${c}"/></g>`;
const DRAW: Record<Layout | 'sketch' | 'project', string> = {
  mind: `<path d="M40 32C30 32 28 14 19 13M40 32C30 32 29 32 18 32M40 32C30 33 28 50 19 52M58 32C68 32 70 17 80 16M58 32C68 32 70 47 80 48" />${box(36, 25, 27, 14, 'var(--lamp)')}${box(4, 8, 17, 10)}${box(3, 27, 17, 10)}${box(4, 47, 17, 10)}${box(78, 11, 18, 10)}${box(78, 43, 18, 10)}`,
  cluster: `<path d="M26 6C42 3 50 14 47 26C44 39 24 41 13 34C2 27 8 9 26 6ZM71 24C88 22 97 33 94 45C91 58 72 62 60 55C48 47 54 27 71 24Z" stroke-dasharray="3 3.4"/>${box(14, 12, 13, 9, 'var(--lamp)')}${box(30, 15, 11, 8)}${box(20, 25, 13, 8)}${box(62, 31, 13, 9, 'var(--blush)')}${box(78, 35, 11, 8)}${box(67, 45, 13, 8)}`,
  graph: '<path d="M20 16L48 30L80 14M48 30L34 54L74 50L48 30M20 16L34 54M80 14L74 50"/><circle cx="20" cy="16" r="6" fill="var(--lift)"/><circle cx="48" cy="30" r="8.5" fill="var(--lamp)"/><circle cx="80" cy="14" r="5.5" fill="var(--lift)"/><circle cx="34" cy="54" r="5.5" fill="var(--blush)"/><circle cx="74" cy="50" r="6.5" fill="var(--lift)"/>',
  timeline: `<path d="M4 33Q30 30 50 33T96 32M18 32V21M40 33V45M62 33V21M84 32V45"/>${box(8, 9, 20, 12)}${box(30, 45, 20, 12, 'var(--lamp)')}${box(52, 9, 20, 12)}${box(74, 45, 20, 12)}`,
  argument: `<path d="M50 20V28M50 28H22V37M50 28H78V37"/>${box(33, 6, 34, 14, 'var(--lamp)')}${box(6, 38, 32, 15)}${box(62, 38, 32, 15, 'var(--blush)')}`,
  index: `${box(6, 8, 25, 19)}${box(38, 7, 25, 19, 'var(--lamp)')}${box(69, 8, 25, 19)}${box(6, 37, 25, 19)}${box(38, 37, 25, 19)}${box(69, 36, 25, 19)}<path d="M10 14H27M42 13H59M73 14H90M10 43H27M42 43H59M73 42H90"/>`,
  scrapbook: `${box(9, 9, 34, 26, 'var(--lift)', -6)}${box(52, 8, 25, 33, 'var(--lamp)', 5)}${box(27, 36, 31, 21, 'var(--blush)', 3)}<path d="M14 30L23 19L30 26L35 21L41 28" /><circle cx="33" cy="15.5" r="2.4"/>`,
  free: `${box(12, 12, 22, 14, 'var(--lift)', -3)}${box(60, 34, 25, 15, 'var(--lamp)', 2)}<path d="M36 22C48 20 50 40 59 41M66 12C72 8 82 11 79 17C76 23 66 20 69 15"/>`,
  sketch: '<path d="M14 50C22 20 34 12 40 24C46 38 28 46 34 52C42 58 52 26 62 22C74 18 70 40 60 42C54 43 58 54 70 50C78 47 84 38 88 30" stroke-width="2.6"/><path d="M80 12L90 20L72 38L63 41L65 31Z" fill="var(--lamp)"/>',
  project: `${box(10, 8, 36, 48)}<path d="M16 18H40M16 25H38M16 32H40M16 39H31"/>${box(55, 10, 34, 18, 'var(--lamp)', 2)}${box(55, 36, 34, 18, 'var(--lift)', -2)}<path d="M46 21L55 19M46 40L55 45"/>`,
};
export function Diagram({ v, size = 90 }: { v: Layout | 'sketch' | 'project'; size?: number }) { const html = useMemo(() => DRAW[v], [v]); return <svg className="diagram" viewBox="0 0 100 64" width={size} height={size * 0.64} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />; }
