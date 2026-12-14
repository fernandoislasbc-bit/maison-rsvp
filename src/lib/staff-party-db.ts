/* ─────────────────────────────────────────────────────────────
   Per Se Group — Blanc de Blancs staff party RSVPs.
   A file-backed store on the server. It lives OUTSIDE the app folder
   (~/.staff-party-data/rsvps.json, or STAFF_PARTY_DATA_DIR if set),
   because Hostinger replaces the app folder on every deploy. Server-only.
   ───────────────────────────────────────────────────────────── */

import os from 'os';
import path from 'path';
import { randomBytes, timingSafeEqual } from 'crypto';
import { mkdir, readFile, writeFile, rename, copyFile, access } from 'fs/promises';

const DATA_DIR = process.env.STAFF_PARTY_DATA_DIR || path.join(os.homedir(), '.staff-party-data');
const LEGACY_PATH = path.join(process.cwd(), '.staff-party-data', 'rsvps.json');
const DB_PATH = path.join(DATA_DIR, 'rsvps.json');

export const STAFF_STORES = ['Acquafarina', 'Ciclo', 'Social Corner Coal Harbour', 'Social Corner Yaletown'] as const;

export const STAFF_MENU = {
  main: ['Hamburger', 'Cheeseburger', 'Bacon cheeseburger', 'Vegetarian burger', 'Plain dog', 'Red Truck dog', 'Smoked brisket sandwich', 'Smoked chicken sandwich'],
} as const;

export type StaffRsvp = {
  name: string;
  team: string;
  att: 'yes' | 'no';
  main: string;
  side?: string;  // older replies only; no longer asked
  drink?: string; // older replies only; no longer asked
  song?: string;  // older replies only; no longer asked
  msg: string;
  at: number;
};
type Db = Record<string, StaffRsvp>;

const MAX_RSVPS = 3000;
export const ID_RE = /^[a-f0-9]{32}$/;

/* One-time move: replies saved by the old version inside the app folder are copied out on first use. */
let migrated: Promise<void> | null = null;
function migrate(): Promise<void> {
  migrated ??= (async () => {
    try { await access(DB_PATH); return; } catch {}
    try { await access(LEGACY_PATH); await mkdir(DATA_DIR, { recursive: true }); await copyFile(LEGACY_PATH, DB_PATH); } catch {}
  })();
  return migrated;
}

async function read(): Promise<Db> {
  await migrate();
  try {
    const d = JSON.parse(await readFile(DB_PATH, 'utf8'));
    return d && typeof d === 'object' ? (d as Db) : {};
  } catch {
    return {};
  }
}

/* Serialise writes so two replies arriving together never overwrite each other. */
let queue: Promise<unknown> = Promise.resolve();
function write<T>(fn: (db: Db) => T): Promise<T> {
  const run = queue.then(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    const db = await read();
    const out = fn(db);
    const tmp = DB_PATH + '.tmp';
    await writeFile(tmp, JSON.stringify(db, null, 2));
    await rename(tmp, DB_PATH);
    return out;
  });
  queue = run.catch(() => undefined);
  return run;
}

export async function getRsvp(id: string): Promise<StaffRsvp | null> {
  if (!ID_RE.test(id)) return null;
  return (await read())[id] ?? null;
}

export async function listRsvps(): Promise<StaffRsvp[]> {
  return Object.values(await read()).sort((a, b) => a.name.localeCompare(b.name));
}

/** Saves a reply. Reuses the guest's id when it exists, else issues a new one. Returns null when full. */
export function saveRsvp(id: string | null, r: StaffRsvp): Promise<string | null> {
  return write(db => {
    let key = id && ID_RE.test(id) && db[id] ? id : null;
    if (!key) {
      // Same person replying again from a device whose id is no longer known: update their reply, don't duplicate it.
      const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ');
      key = Object.keys(db).find(k => norm(db[k].name) === norm(r.name) && db[k].team === r.team) ?? null;
    }
    if (!key) {
      if (Object.keys(db).length >= MAX_RSVPS) return null;
      key = randomBytes(16).toString('hex');
    }
    db[key] = r;
    return key;
  });
}

/** Organiser password, set in Hostinger as the STAFF_PARTY_ADMIN_PASSWORD environment variable. */
export function adminOk(given: string | null): boolean {
  const pw = process.env.STAFF_PARTY_ADMIN_PASSWORD || '';
  if (!pw || !given) return false;
  const a = Buffer.from(given), b = Buffer.from(pw);
  return a.length === b.length && timingSafeEqual(a, b);
}
