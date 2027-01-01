import { NextResponse } from 'next/server';

export const noStore = { 'Cache-Control': 'no-store, max-age=0' };

export function jsonError(error: string, status = 400, code = 'BAD_REQUEST') {
  return NextResponse.json({ error, code }, { status, headers: noStore });
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function finiteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}
