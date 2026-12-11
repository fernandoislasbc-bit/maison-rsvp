import { NextResponse } from 'next/server';
import { adminOk, listRsvps } from '@/lib/staff-party-db';

/* GET with header x-admin-password → every reply (JSON), or ?format=csv for a spreadsheet. */

const fails = new Map<string, { n: number; t: number }>();
function blocked(ip: string): boolean {
  const f = fails.get(ip);
  return !!f && Date.now() - f.t < 15 * 60 * 1000 && f.n >= 10;
}
function failed(ip: string) {
  const now = Date.now();
  const f = fails.get(ip);
  if (!f || now - f.t > 15 * 60 * 1000) fails.set(ip, { n: 1, t: now });
  else f.n += 1;
}

const csvCell = (v: unknown) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};

export async function GET(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (!process.env.STAFF_PARTY_ADMIN_PASSWORD) {
    return NextResponse.json({ ok: false, error: 'not_configured' }, { status: 503 });
  }
  if (blocked(ip)) return NextResponse.json({ ok: false, error: 'Too many attempts — try again in 15 minutes.' }, { status: 429 });
  if (!adminOk(req.headers.get('x-admin-password'))) {
    failed(ip);
    await new Promise(r => setTimeout(r, 800));
    return NextResponse.json({ ok: false, error: 'That password is not right.' }, { status: 401 });
  }

  const rows = await listRsvps();
  if (new URL(req.url).searchParams.get('format') === 'csv') {
    const head = ['Name', 'Store', 'Reply', 'Main', 'Side', 'Drink', 'Song', 'Note', 'Replied'];
    const lines = [head.map(csvCell).join(',')].concat(rows.map(r => [
      r.name, r.team, r.att === 'yes' ? 'Attending' : 'Declined', r.main, r.side, r.drink, r.song, r.msg,
      new Date(r.at).toLocaleString('en-CA', { timeZone: 'America/Vancouver' }),
    ].map(csvCell).join(',')));
    return new NextResponse('﻿' + lines.join('\r\n'), {
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="staff-party-rsvps.csv"',
        'Cache-Control': 'no-store',
      },
    });
  }
  return NextResponse.json({ ok: true, rows }, { headers: { 'Cache-Control': 'no-store' } });
}
