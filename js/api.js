/* Talks to the Google Sheet (through the Apps Script in apps-script/Code.gs).
   Requests (all JSON, POST to MR_CONFIG.SHEET_URL unless noted):
     signup  { name, email, consent }       -> emails a 6-digit code
     verify  { email, code }                -> { player, token }   token is required for everything below
     ticket  { id, token, ticketId }        -> +1 ticket (3 runs)
     run     { id, token, runId, score, beads, won, claimCode, card } -> saves a run; emails the card on a win
     resend  { id, token, card }            -> emails the claim card again
     GET ?action=leaderboard&limit=10       -> top scores (first name + last initial)
   ticketId / runId make retries safe: the Sheet ignores an id it has already seen.
   Sign-up and email verification need a connection. Tickets and runs are also kept in this browser,
   so the game keeps working on patchy fest Wi-Fi: failed writes wait in a queue and are sent later. */
(() => {
'use strict';
const C = window.MR_CONFIG;
const DB = 'mr_db', QUEUE = 'mr_queue';
const DEMO_CODE = '123456';

function load(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }
function store(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
function uid(n = 10) { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; let s = ''; crypto.getRandomValues(new Uint8Array(n)).forEach(x => { s += a[x % a.length]; }); return s; }

/* ---------- local copy ---------- */
const local = {
  db() { return load(DB, { players: {} }); },
  save(db) { store(DB, db); },
  byId(db, id) { return Object.values(db.players).find(p => p.id === id); },
  upsert(p) { const db = this.db(); db.players[p.email] = { ...(db.players[p.email] || {}), ...p }; this.save(db); return { ...db.players[p.email] }; },
  signup(d) {
    const db = this.db();
    if (!db.players[d.email]) db.players[d.email] = { id: uid(8), name: d.name, email: d.email, consent: d.consent, tickets: 0, runsPlayed: 0, best: 0, won: false, claimCode: '' };
    this.save(db); return { ...db.players[d.email] };
  },
  ticket(id) { const db = this.db(), p = this.byId(db, id); if (p) { p.tickets += 1; this.save(db); } return p && { ...p }; },
  run(d) {
    const db = this.db(), p = this.byId(db, d.id); if (!p) return null;
    p.runsPlayed += 1; p.best = Math.max(p.best, d.score);
    if (d.won && !p.won) { p.won = true; p.claimCode = d.claimCode; }
    this.save(db); return { ...p };
  },
  board(limit) {
    return Object.values(this.db().players).filter(p => p.best > 0).sort((a, b) => b.best - a.best).slice(0, limit)
      .map(p => ({ name: shortName(p.name), best: p.best, won: p.won }));
  }
};
function shortName(n) { const parts = String(n).trim().split(/\s+/); return parts[0] + (parts[1] ? ' ' + parts[1][0].toUpperCase() + '.' : ''); }

/* ---------- network ---------- */
async function post(data, ms = 12000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    // text/plain body keeps this a "simple" request, which Apps Script accepts without a CORS preflight.
    const r = await fetch(C.SHEET_URL, { method: 'POST', body: JSON.stringify(data), signal: ctl.signal });
    return await r.json();
  } finally { clearTimeout(t); }
}
let flushing = null;
async function flush() {
  if (!C.SHEET_URL) return;
  if (flushing) return flushing;
  flushing = (async () => {
    const q = load(QUEUE, []);
    while (q.length) {
      try { await post(q[0], 20000); } catch (e) { break; }
      q.shift(); store(QUEUE, q);
    }
  })();
  try { await flushing; } finally { flushing = null; }
}
function enqueue(data) {
  const q = load(QUEUE, []); q.push(data);
  if (!store(QUEUE, q) && data.card) { q[q.length - 1] = { ...data, card: '' }; store(QUEUE, q); }  // storage full: keep the run, drop the picture
}
async function send(data) {
  if (!C.SHEET_URL) return null;
  await flush();
  if (load(QUEUE, []).length) { enqueue(data); return null; }
  try { return await post(data, 20000); }
  catch (e) { enqueue(data); return null; }
}
window.addEventListener('online', () => { flush(); });

/* ---------- public API ---------- */
window.MR.api = {
  live: () => !!C.SHEET_URL,
  demoCode: DEMO_CODE,

  /* Step 1: send a 6-digit code to the email. Resolves { ok, wait } or { ok:false, error }. */
  async requestCode({ name, email, consent }) {
    if (!C.SHEET_URL) { local.signup({ name, email, consent }); return { ok: true, wait: 30, demo: true }; }
    try {
      const res = await post({ action: 'signup', id: uid(8), name, email, consent });
      return res && res.ok ? { ok: true, wait: res.wait || 45 } : { ok: false, error: (res && res.error) || 'server' };
    } catch (e) { return { ok: false, error: 'network' }; }
  },

  /* Step 2: check the code. Resolves { ok, player, token } or { ok:false, error, triesLeft }. */
  async verifyCode({ email, code }) {
    if (!C.SHEET_URL) {
      if (code !== DEMO_CODE) return { ok: false, error: 'wrong-code' };
      const p = local.db().players[email];
      return p ? { ok: true, player: { ...p }, token: 'demo' } : { ok: false, error: 'code-expired' };
    }
    try {
      const res = await post({ action: 'verify', email, code });
      if (res && res.ok) { const p = local.upsert({ runsPlayed: 0, tickets: 0, best: 0, won: false, claimCode: '', ...res.player }); return { ok: true, player: p, token: res.token }; }
      return { ok: false, error: (res && res.error) || 'server', triesLeft: res && res.triesLeft };
    } catch (e) { return { ok: false, error: 'network' }; }
  },

  async addTicket(id, token) {
    const mine = local.ticket(id);
    const res = await send({ action: 'ticket', id, token, ticketId: uid() });
    return (res && res.ok && res.player) ? local.upsert(res.player) : mine;
  },

  /* card: base64 PNG of the claim card, sent only for a winning run so the Sheet can email it. */
  async saveRun({ id, token, score, beads, won, claimCode, card }) {
    const mine = local.run({ id, score, won, claimCode });
    const res = await send({ action: 'run', id, token, runId: uid(), score, beads, won, claimCode, card: won ? card : '' });
    if (res && res.ok && res.player) return { ...local.upsert(res.player), mailed: res.mailed };
    return mine;
  },

  async resendCard({ id, token, card }) {
    if (!C.SHEET_URL) return { ok: true, demo: true };
    try { return await post({ action: 'resend', id, token, card }, 20000); }
    catch (e) { return { ok: false, error: 'network' }; }
  },

  async leaderboard(limit = 10) {
    if (!C.SHEET_URL) return { rows: local.board(limit), live: false };
    try {
      const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
      const r = await fetch(C.SHEET_URL + '?action=leaderboard&limit=' + limit, { signal: ctl.signal });
      clearTimeout(t);
      const j = await r.json();
      if (j && j.ok) return { rows: j.rows, live: true };
    } catch (e) {}
    return { rows: local.board(limit), live: false };
  },
  shortName
};
})();
