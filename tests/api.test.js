/* Browser API regression tests. All fetches, storage and timers are isolated;
   these tests never contact Google or send email. Run with npm test. */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { webcrypto } = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname, '../js/api.js'), 'utf8');
const base = { id: 'qa', name: 'QA Player', email: 'qa@example.com', tickets: 1, runsPlayed: 0, best: 0, won: false, claimCode: '', cardEmailed: false };
const reply = (data, status = 200) => ({ status, ok: status >= 200 && status < 300, json: async () => data });
const pendingRun = (extra = {}) => ({ action: 'run', id: base.id, token: 'token', runId: 'run-1', score: 42, beads: 0, won: false, ...extra });
const copy = v => JSON.parse(JSON.stringify(v));
function fixture({ queued = [], players = [base], live = true, fetcher, rejectStorage = () => false } = {}) {
  const memory = new Map([
    ['mr_queue', JSON.stringify(queued)],
    ['mr_db', JSON.stringify({ players: Object.fromEntries(players.map(p => [p.email, p])) })]
  ]);
  const events = {}, documentEvents = {}, timeouts = [], intervals = [], calls = [];
  let fetchImpl = fetcher || (async () => reply({ ok: true }));
  const window = { MR_CONFIG: { SHEET_URL: live ? 'https://mock.invalid/exec' : '' }, MR: {}, addEventListener: (n, fn) => { events[n] = fn; } };
  const document = { hidden: false, addEventListener: (n, fn) => { documentEvents[n] = fn; } };
  vm.runInNewContext(source, {
    window, document, crypto: webcrypto, AbortController,
    localStorage: {
      getItem: k => memory.get(k) || null,
      setItem: (k, v) => { if (rejectStorage(k, v)) throw new Error('storage full'); memory.set(k, v); }
    },
    fetch: async (url, opts) => { calls.push({ url, ...opts }); return fetchImpl(url, opts); },
    setTimeout: (fn, ms) => { const timer = { fn, ms, cleared: false }; timeouts.push(timer); return timer; },
    clearTimeout: timer => { timer.cleared = true; },
    setInterval: (fn, ms) => { intervals.push({ fn, ms }); return intervals.length; }
  });
  return {
    api: window.MR.api, memory, calls, events, documentEvents, document, timeouts, intervals,
    queue: () => JSON.parse(memory.get('mr_queue')),
    useFetch: fn => { fetchImpl = fn; }
  };
}

test('successful sign-up keeps the simple POST contract and clears its timer', async () => {
  const f = fixture({ fetcher: async () => reply({ ok: true, wait: 45 }) });
  const res = await f.api.requestCode({ name: 'QA', email: base.email, consent: false });
  assert.equal(res.ok, true);
  assert.equal(res.wait, 45);
  assert.equal(f.calls[0].method, 'POST');
  assert.equal(JSON.parse(f.calls[0].body).action, 'signup');
  assert.equal(f.calls[0].headers, undefined); // no application/json preflight
  assert.ok(f.timeouts.every(t => t.cleared));
});

for (const [status, error] of [[401, 'backend-access'], [403, 'backend-access'], [404, 'backend-url'], [503, 'server']]) {
  test(`HTTP ${status} is reported as ${error}, without parsing an HTML error page`, async () => {
    const f = fixture({ fetcher: async () => ({ ...reply(null, status), json: async () => { throw new Error('must not parse'); } }) });
    assert.equal((await f.api.requestCode({ name: 'QA', email: base.email })).error, error);
    assert.ok(f.timeouts.every(t => t.cleared));
  });
}

test('HTTP 200 login HTML is a backend reply error, not a player connection error', async () => {
  const f = fixture({ fetcher: async () => ({ ...reply(null), json: async () => { throw new SyntaxError('HTML'); } }) });
  assert.equal((await f.api.requestCode({})).error, 'backend-response');
});

test('unexpected JSON is rejected instead of reporting a sent email', async () => {
  const f = fixture({ fetcher: async () => reply({ message: 'not the game API' }) });
  assert.equal((await f.api.requestCode({})).error, 'backend-response');
});

test('a CORS/fetch failure stays distinct from known access failures', async () => {
  const f = fixture({ fetcher: async () => { throw new TypeError('Failed to fetch'); } });
  assert.equal((await f.api.requestCode({})).error, 'network');
});

test('an aborted request is a timeout even when DOMException has a numeric code', async () => {
  const f = fixture({ fetcher: async (_, options) => new Promise((resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  }) });
  const result = f.api.requestCode({});
  f.timeouts[0].fn();
  assert.equal((await result).error, 'timeout');
  assert.ok(f.timeouts[0].cleared);
});

test('wrong OTP preserves its error and tries-left count', async () => {
  const f = fixture({ fetcher: async () => reply({ ok: false, error: 'wrong-code', triesLeft: 3 }) });
  assert.deepEqual(copy(await f.api.verifyCode({ email: base.email, code: '000000' })), { ok: false, error: 'wrong-code', triesLeft: 3 });
});

test('opening an already-online page retries persisted runs and reconciles the player', async () => {
  const f = fixture({ queued: [pendingRun()], players: [{ ...base, runsPlayed: 1, best: 42 }], fetcher: async () => reply({ ok: true, player: { ...base, runsPlayed: 1, best: 42 } }) });
  await f.api.flush();
  assert.equal(f.calls.length, 1);
  assert.equal(f.queue().length, 0);
  assert.equal(f.api.player(base.id).best, 42);
});

test('a server-rejected winning run stays queued and cannot report a successful save', async () => {
  const f = fixture({ fetcher: async () => reply({ ok: false, error: 'not-verified' }) });
  const res = await f.api.saveRun({ id: base.id, token: 'old', score: 300, beads: 0, won: true, claimCode: 'AK-TEST', card: '' });
  assert.equal(res.ok, false);
  assert.equal(res.error, 'not-verified');
  assert.equal(res.pending, 1);
  assert.equal(f.queue()[0].score, 300);
  assert.equal(f.api.player(base.id).cardEmailed, false);
});

test('a retry removes a run only after acknowledgement and preserves its request ID', async () => {
  const f = fixture({ queued: [pendingRun()], fetcher: async () => reply({ ok: false, error: 'bad-score' }) });
  await f.api.flush();
  assert.equal(f.queue().length, 1);
  f.useFetch(async () => reply({ ok: true, player: { ...base, runsPlayed: 1, best: 42 } }));
  await f.api.flush();
  assert.equal(f.queue().length, 0);
  assert.deepEqual(f.calls.map(c => JSON.parse(c.body).runId), ['run-1', 'run-1']);
  assert.equal(JSON.parse(f.calls[1].body)._error, undefined);
});

test('an invalid acknowledgement cannot discard a queued run', async () => {
  const f = fixture({ queued: [pendingRun()], fetcher: async () => reply({ ok: true }) });
  await f.api.flush();
  assert.equal(f.queue().length, 1);
  assert.equal(f.api.syncStatus(base.id).error, 'backend-response');
});

test('an older acknowledgement replays newer writes added during the fetch', async () => {
  let release;
  const f = fixture({ fetcher: async () => new Promise(resolve => { release = resolve; }) });
  const first = f.api.saveRun({ ...pendingRun(), score: 10 });
  const second = f.api.saveRun({ ...pendingRun(), score: 20 });
  const snapshots = [];
  f.api.subscribe(() => snapshots.push(f.api.player(base.id).runsPlayed));
  let count = 1;
  f.useFetch(async () => reply({ ok: true, player: { ...base, runsPlayed: ++count, best: 20 } }));
  release(reply({ ok: true, player: { ...base, runsPlayed: 1, best: 10 } }));
  await Promise.all([first, second]);
  assert.equal(f.queue().length, 0);
  assert.equal(f.api.player(base.id).runsPlayed, 2);
  assert.equal(f.api.player(base.id).best, 20);
  assert.ok(snapshots.every(n => n === 2));
});

test('a rejected player cannot block another player on a shared device', async () => {
  const other = { ...base, id: 'other', email: 'other@example.com' };
  const f = fixture({ players: [base, other], queued: [pendingRun(), pendingRun({ id: other.id, runId: 'other-run' })], fetcher: async (_, opts) => {
    const d = JSON.parse(opts.body);
    return d.id === base.id ? reply({ ok: false, error: 'not-verified' }) : reply({ ok: true, player: { ...other, best: 42, runsPlayed: 1 } });
  } });
  await f.api.flush();
  assert.equal(f.queue().length, 1);
  assert.equal(f.queue()[0].id, base.id);
  assert.equal(f.api.player(other.id).best, 42);
});

test('re-authentication replaces queued tokens and clears the stale session error', async () => {
  const f = fixture({ queued: [pendingRun({ token: 'expired' })], fetcher: async () => reply({ ok: false, error: 'not-verified' }) });
  await f.api.flush();
  f.useFetch(async (_, opts) => {
    const d = JSON.parse(opts.body);
    if (d.action === 'verify') return reply({ ok: true, player: base, token: 'renewed' });
    assert.equal(d.token, 'renewed');
    return reply({ ok: true, player: { ...base, runsPlayed: 1, best: 42 } });
  });
  const result = await f.api.verifyCode({ email: base.email, code: '123456' });
  assert.equal(result.ok, true);
  assert.notEqual(f.api.syncStatus(base.id).error, 'not-verified');
  await f.api.flush();
  assert.equal(f.queue().length, 0);
  assert.equal(f.api.player(base.id).runsPlayed, 1);
});

test('re-authentication while a write is in flight retries with the renewed token', async () => {
  let release;
  const f = fixture({ queued: [pendingRun({ token: 'expired' })], fetcher: async () => new Promise(resolve => { release = resolve; }) });
  f.useFetch(async (_, opts) => {
    const d = JSON.parse(opts.body);
    if (d.action === 'verify') return reply({ ok: true, player: base, token: 'renewed' });
    assert.equal(d.token, 'renewed');
    return reply({ ok: true, player: { ...base, runsPlayed: 1, best: 42 } });
  });
  await f.api.verifyCode({ email: base.email, code: '123456' });
  release(reply({ ok: false, error: 'not-verified' }));
  await f.api.flush();
  assert.equal(f.queue().length, 0);
});

test('storage failure is surfaced and does not send an unpersisted write', async () => {
  const f = fixture({ rejectStorage: k => k === 'mr_queue' });
  const res = await f.api.saveRun(pendingRun());
  assert.equal(res.ok, false);
  assert.equal(res.error, 'storage');
  assert.equal(f.calls.length, 0);
  assert.equal(f.api.player(base.id).runsPlayed, 0);
});

test('a full image can be dropped to preserve the winning run when storage is tight', async () => {
  const f = fixture({ rejectStorage: (k, v) => k === 'mr_queue' && v.includes('large-image'), fetcher: async () => { throw new TypeError('offline'); } });
  await f.api.saveRun({ ...pendingRun(), won: true, card: 'large-image' });
  assert.equal(f.queue().length, 1);
  assert.equal(f.queue()[0].card, '');
});

test('retrying an unacknowledged ticket reuses its ID instead of granting another', async () => {
  const f = fixture({ fetcher: async () => reply({ ok: false, error: 'not-verified' }) });
  await f.api.addTicket(base.id, 'token');
  const ticket = f.queue()[0].ticketId;
  await f.api.addTicket(base.id, 'token');
  assert.equal(f.queue().length, 1);
  assert.equal(f.queue()[0].ticketId, ticket);
  assert.equal(f.api.player(base.id).tickets, 2);
});

test('focus, visibility, online and periodic retries are registered without idle fetches', async () => {
  const f = fixture();
  await f.api.flush();
  await f.events.focus(); await f.events.online();
  f.documentEvents.visibilitychange(); f.intervals[0].fn();
  assert.equal(f.calls.length, 0);
  assert.equal(f.intervals[0].ms, 30000);
});

test('a focus retry can recover a transient network failure', async () => {
  const f = fixture({ queued: [pendingRun()], fetcher: async () => { throw new TypeError('offline'); } });
  await f.api.flush();
  f.useFetch(async () => reply({ ok: true, player: { ...base, best: 42, runsPlayed: 1 } }));
  await f.events.focus();
  assert.equal(f.queue().length, 0);
});

test('a live leaderboard failure is distinguished from intentionally configured demo mode', async () => {
  const f = fixture({ fetcher: async () => reply(null, 403) });
  const res = await f.api.leaderboard();
  assert.equal(res.live, false);
  assert.equal(res.error, 'backend-access');
  assert.equal(f.api.live(), true);
  assert.ok(f.timeouts.every(t => t.cleared));
  const demo = fixture({ live: false });
  assert.equal((await demo.api.leaderboard()).error, undefined);
  assert.equal(demo.calls.length, 0);
});

test('demo sign-up, OTP, ticket and score behavior stays local', async () => {
  const f = fixture({ live: false, players: [] });
  await f.api.requestCode({ name: base.name, email: base.email });
  assert.equal((await f.api.verifyCode({ email: base.email, code: '000000' })).ok, false);
  const auth = await f.api.verifyCode({ email: base.email, code: '123456' });
  assert.equal(auth.ok, true);
  const ticket = await f.api.addTicket(auth.player.id, auth.token);
  assert.equal(ticket.player.tickets, 1);
  const run = await f.api.saveRun({ id: auth.player.id, score: 24, won: false });
  assert.equal(run.player.runsPlayed, 1);
  assert.equal(run.player.best, 24);
  assert.equal(f.calls.length, 0);
});
