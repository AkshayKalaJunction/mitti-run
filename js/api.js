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
function failure(code) { const e = new Error(code); e.code = code; return e; }
async function request(url, options = {}, ms = 12000) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { ...options, signal: ctl.signal });
    if (r.status === 401 || r.status === 403) throw failure('backend-access');
    if (r.status === 404) throw failure('backend-url');
    if (!r.ok) throw failure('server');
    let result;
    try { result = await r.json(); } catch (e) { throw failure('backend-response'); }
    // Google can redirect a private deployment to a sign-in page with HTTP 200.
    if (!result || typeof result.ok !== 'boolean') throw failure('backend-response');
    return result;
  } catch (e) {
    // CORS can hide the HTTP status; don't claim that the player's connection is at fault.
    throw typeof e.code === 'string' ? e : failure(e.name === 'AbortError' ? 'timeout' : 'network');
  } finally { clearTimeout(t); }
}
function post(data, ms = 12000) {
  // A string body uses text/plain and avoids an Apps Script CORS preflight.
  const { _error, ...payload } = data;
  return request(C.SHEET_URL, { method: 'POST', body: JSON.stringify(payload) }, ms);
}

/* Keep unacknowledged writes, including server rejections, until a retry succeeds.
   Acknowledgements replace the local snapshot, then replay newer pending writes so
   an older response cannot erase a run completed while that request was in flight. */
const listeners = new Set();
let storageError = false;
function queue() { return load(QUEUE, []); }
function writeId(d) { return d.ticketId || d.runId; }
function status(id) {
  const q = queue().filter(d => !id || d.id === id);
  return { pending: q.length, error: storageError ? 'storage' : (q.find(d => d._error) || {})._error || '' };
}
function notify() { listeners.forEach(fn => fn()); }
function reconcile(p) {
  const next = { ...p };
  queue().filter(d => d.id === p.id).forEach(d => {
    if (d.action === 'ticket') next.tickets += 1;
    if (d.action === 'run') {
      next.runsPlayed += 1; next.best = Math.max(next.best, d.score);
      if (d.won && !next.won) { next.won = true; next.claimCode = d.claimCode; }
    }
  });
  local.upsert(next);
}
let flushing = null;
async function flush() {
  if (!C.SHEET_URL) return;
  if (flushing) return flushing;
  flushing = (async () => {
    const attempted = new Set(), blocked = new Set();
    while (true) {
      const item = queue().find(d => !attempted.has(writeId(d)) && !blocked.has(d.id));
      if (!item) break;
      attempted.add(writeId(item));
      let res;
      try { res = await post(item, 20000); }
      catch (e) {
        store(QUEUE, queue().map(d => writeId(d) === writeId(item) ? { ...d, _error: e.code } : d));
        notify(); break;
      }
      // A sign-in completed while this request was in flight; retry with its new token.
      if (queue().some(d => writeId(d) === writeId(item) && d.token !== item.token)) {
        attempted.delete(writeId(item)); continue;
      }
      if (!res.ok || !res.player || res.player.id !== item.id) {
        const error = res.error || 'backend-response';
        store(QUEUE, queue().map(d => writeId(d) === writeId(item) ? { ...d, _error: error } : d));
        blocked.add(item.id); notify(); continue;
      }
      // Reload after the await: other runs may have been appended in the meantime.
      if (!store(QUEUE, queue().filter(d => writeId(d) !== writeId(item)))) {
        storageError = true; notify(); break;
      }
      reconcile(res.player);
      notify();
    }
  })();
  try { await flushing; } finally { flushing = null; }
}
function enqueue(data) {
  const q = queue(); q.push(data);
  let saved = store(QUEUE, q);
  if (!saved && data.card) {
    q[q.length - 1] = { ...data, card: '' }; saved = store(QUEUE, q);
  }
  storageError = !saved;
  return saved;
}
async function send(data, update) {
  if (!C.SHEET_URL) return { ok: true, player: update(), demo: true };
  if (!enqueue(data)) { notify(); return { ok: false, error: 'storage' }; }
  update(); notify();
  await flush();
  const state = status(data.id);
  return { ok: !state.error, player: local.byId(local.db(), data.id), ...state };
}
function retry() { if (queue().length) return flush(); }
window.addEventListener('online', retry);
window.addEventListener('focus', retry);
document.addEventListener('visibilitychange', () => { if (!document.hidden) retry(); });

/* ---------- public API ---------- */
window.MR.api = {
  live: () => !!C.SHEET_URL,
  demoCode: DEMO_CODE,
  flush,
  syncStatus: status,
  player: id => local.byId(local.db(), id),
  subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

  /* Step 1: send a 6-digit code to the email. Resolves { ok, wait } or { ok:false, error }. */
  async requestCode({ name, email, consent }) {
    if (!C.SHEET_URL) { local.signup({ name, email, consent }); return { ok: true, wait: 30, demo: true }; }
    try {
      const res = await post({ action: 'signup', id: uid(8), name, email, consent });
      return res && res.ok ? { ok: true, wait: res.wait || 45, noMail: !!res.noMail } : { ok: false, error: (res && res.error) || 'server' };
    } catch (e) { return { ok: false, error: e.code }; }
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
      if (res.ok && res.player && res.token) {
        // Re-authentication repairs queued requests from this player's older session.
        store(QUEUE, queue().map(d => {
          if (d.id !== res.player.id) return d;
          const { _error, ...pending } = d;
          return { ...pending, token: res.token };
        }));
        reconcile({ runsPlayed: 0, tickets: 0, best: 0, won: false, claimCode: '', ...res.player });
        retry();
        return { ok: true, player: local.byId(local.db(), res.player.id), token: res.token };
      }
      return { ok: false, error: (res && res.error) || 'server', triesLeft: res && res.triesLeft };
    } catch (e) { return { ok: false, error: e.code }; }
  },

  /* Writes resolve { ok, player, pending, error }; pending is never a server confirmation. */
  async addTicket(id, token) {
    // Retrying after a failed acknowledgement must not create another ticket.
    if (C.SHEET_URL && queue().some(d => d.id === id && d.action === 'ticket')) {
      await flush();
      const state = status(id);
      return { ok: !state.error, player: local.byId(local.db(), id), ...state };
    }
    return send({ action: 'ticket', id, token, ticketId: uid() }, () => local.ticket(id));
  },

  /* card: base64 PNG of the claim card, sent only for a winning run so the Sheet can email it. */
  async saveRun({ id, token, score, beads, won, claimCode, card }) {
    return send({ action: 'run', id, token, runId: uid(), score, beads, won, claimCode, card: won ? card : '' },
      () => local.run({ id, score, won, claimCode }));
  },

  async resendCard({ id, token, card }) {
    if (!C.SHEET_URL) return { ok: true, demo: true };
    try { return await post({ action: 'resend', id, token, card }, 20000); }
    catch (e) { return { ok: false, error: e.code }; }
  },

  async leaderboard(limit = 10) {
    if (!C.SHEET_URL) return { rows: local.board(limit), live: false };
    try {
      const j = await request(C.SHEET_URL + '?action=leaderboard&limit=' + limit, {}, 9000);
      if (j.ok && Array.isArray(j.rows)) return { rows: j.rows, live: true };
      return { rows: local.board(limit), live: false, error: j.error || 'backend-response' };
    } catch (e) { return { rows: local.board(limit), live: false, error: e.code }; }
  },
  shortName
};
// An already-online page does not get an 'online' event when it opens.
retry();
setInterval(retry, 30000);
})();
