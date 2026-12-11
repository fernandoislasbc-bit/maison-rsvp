import { NextResponse } from 'next/server';
import { STAFF_MENU, STAFF_STORES, getRsvp, saveRsvp, type StaffRsvp } from '@/lib/staff-party-db';

/* GET ?id=…  → the guest's own reply (the id is an unguessable token kept on their device)
   POST {id?, name, team (one of the four stores), att, main, side, msg} → saves the reply, returns {ok, id} */

const hits = new Map<string, { n: number; t: number }>();
// Generous on purpose: whole stores may reply from one shared Wi-Fi (one IP).
function limited(ip: string, max = 400, windowMs = 60 * 60 * 1000): boolean {
  const now = Date.now();
  const h = hits.get(ip);
  if (!h || now - h.t > windowMs) { hits.set(ip, { n: 1, t: now }); return false; }
  h.n += 1;
  return h.n > max;
}

const clean = (v: unknown, n: number) =>
  String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);

const noStore = { 'Cache-Control': 'no-store' };

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get('id') ?? '';
  const r = await getRsvp(id);
  if (!r) return NextResponse.json({ ok: false }, { status: 404, headers: noStore });
  return NextResponse.json({ ok: true, rsvp: r }, { headers: noStore });
}

export async function POST(req: Request) {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  if (limited(ip)) return NextResponse.json({ ok: false, error: 'Too many replies — please try again later.' }, { status: 429 });

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'Invalid request.' }, { status: 400 }); }

  const att = b.att === 'yes' || b.att === 'no' ? b.att : null;
  const r: StaffRsvp = {
    name: clean(b.name, 80),
    team: (STAFF_STORES as readonly string[]).includes(String(b.team ?? '')) ? String(b.team) : '',
    att: att ?? 'no',
    main: '', side: '',
    msg: clean(b.msg, 400),
    at: Date.now(),
  };
  if (!r.name) return NextResponse.json({ ok: false, error: 'Please enter your name.' }, { status: 422 });
  if (!r.team) return NextResponse.json({ ok: false, error: 'Please choose your store.' }, { status: 422 });
  if (!att) return NextResponse.json({ ok: false, error: 'Please choose accept or decline.' }, { status: 422 });
  if (att === 'yes') {
    for (const g of ['main', 'side'] as const) {
      const v = String(b[g] ?? '');
      if (!(STAFF_MENU[g] as readonly string[]).includes(v)) {
        return NextResponse.json({ ok: false, error: `Please choose a ${g}.` }, { status: 422 });
      }
      r[g] = v;
    }
  }

  try {
    const id = await saveRsvp(typeof b.id === 'string' ? b.id : null, r);
    if (!id) return NextResponse.json({ ok: false, error: 'The RSVP list is full.' }, { status: 503 });
    return NextResponse.json({ ok: true, id }, { headers: noStore });
  } catch {
    return NextResponse.json({ ok: false, error: 'Your RSVP could not be saved. Please try again.' }, { status: 500 });
  }
}
