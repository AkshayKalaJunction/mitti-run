/**
 * Mitti Run app: screens, sign-up flow, runs and results.
 *
 * Screens (sections with data-screen in index.html), shown one at a time by show(name):
 *   home -> signup -> verify (email code) -> pay -> follow -> story -> play -> result
 *   board (leaderboard; open /#leaderboard for the stall-screen version)
 *
 * The signed-in player is kept in localStorage ('mr_player') so a refresh doesn't lose progress.
 * route() decides where a player goes next from their state (won? runs left? seen the story?).
 * All server calls go through MR.api (api.js); the game itself is MR.createGame (game.js).
 */
(() => {
'use strict';
const C = window.MR_CONFIG, MR = window.MR, api = MR.api;
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const RUNS = C.RUNS_PER_TICKET, WIN = C.WIN_SCORE;

/* ---------- player kept on this device ---------- */
const KEY = 'mr_player';
let player = null;
try { player = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
if (player) player = { ...player, ...api.player(player.id) };
function savePlayer() { try { localStorage.setItem(KEY, JSON.stringify(player)); } catch (e) {} }
function forgetPlayer() { player = null; try { localStorage.removeItem(KEY); } catch (e) {} }
const runsLeft = () => player ? Math.max(0, player.tickets * RUNS - player.runsPlayed) : 0;
function claimCode() { const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = 'AK-'; crypto.getRandomValues(new Uint8Array(4)).forEach(x => { s += a[x % a.length]; }); return s; }

/* ---------- static text from config ---------- */
$$('[data-handle]').forEach(e => { e.textContent = C.INSTAGRAM_HANDLE; });
$$('[data-insta]').forEach(e => { e.href = C.INSTAGRAM_URL; });
$('#instaLink').href = C.INSTAGRAM_URL;
$$('[data-price]').forEach(e => { e.textContent = '₹' + C.PRICE; });
$$('[data-runs]').forEach(e => { e.textContent = RUNS; });
$('#startBtn').textContent = 'Play · ₹' + C.PRICE + ' for ' + RUNS + ' runs';
$('#upiId').textContent = C.UPI_ID;
$('#sampleTag').hidden = !C.DUMMY_QR;
$$('img[data-icon]').forEach(im => { im.src = MR.PU[im.dataset.icon].toDataURL(); });
$('#didiMini').getContext('2d').drawImage(MR.DD.a, 0, 0);

/* ---------- cast cards (home + story) ---------- */
document.querySelectorAll('[data-cast-slot]').forEach(slot => slot.appendChild(document.getElementById('castTpl').content.cloneNode(true)));
const casts = $$('canvas[data-cast]').map(c => ({ c, x: c.getContext('2d'), kind: c.dataset.cast }));
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let castRaf = 0, castT = 0, castLast = 0;
const castScreens = ['home', 'story'];
function visibleCasts() { return casts.filter(o => o.c.offsetParent !== null); }
function sizeCast() {
  const d = window.devicePixelRatio || 1;
  visibleCasts().forEach(o => { const r = o.c.getBoundingClientRect(); o.c.width = Math.max(1, Math.round(r.width * d)); o.c.height = Math.max(1, Math.round(r.height * d)); });
}
function castFrames(kind, t) {
  const f2 = Math.floor(t / 10) % 2;
  switch (kind) {
    case 'jhumki': return [[f2 ? MR.J.runA : MR.J.runB, 0, 0]];
    case 'jhumka': return [[Math.floor(t / 14) % 2 ? MR.TWIN.a : MR.TWIN.b, 0, 0]];
    case 'didi': return [[Math.floor(t / 50) % 5 === 0 ? MR.DD.blink : (Math.floor(t / 20) % 2 ? MR.DD.shine : MR.DD.a), 0, Math.round(Math.sin(t / 20))]];
    case 'asur': return [[Math.floor(t / 24) % 2 ? MR.AS.b : MR.AS.a, 0, Math.round(Math.sin(t / 18) * 1.5)]];
    case 'bottles': return [[f2 ? MR.BB.a : MR.BB.b, -10, 0], [f2 ? MR.BB.b : MR.BB.a, 0, 0], [f2 ? MR.BB.a : MR.BB.b, 10, 0]];
    case 'polly': return [[f2 ? MR.PL.a : MR.PL.b, 0, Math.round(Math.sin(t / 12) * 1.5)]];
    case 'tower': return [[MR.TW, 0, 0]];
    case 'wasp': return [[Math.floor(t / 4) % 2 ? MR.WS.a : MR.WS.b, 0, Math.round(Math.sin(t / 8) * 2)]];
    default: return [[MR.PU[kind], 0, Math.round(Math.sin(t / 14))]];
  }
}
function drawCast() {
  visibleCasts().forEach(({ c, x, kind }) => {
    x.imageSmoothingEnabled = false;
    x.clearRect(0, 0, c.width, c.height);
    const fr = castFrames(kind, castT), imgs = fr.map(f => f[0]);
    const gw = kind === 'bottles' ? 28 : Math.max(...imgs.map(i => i.width));
    const gh = Math.max(...imgs.map(i => i.height));
    const s = Math.max(2, Math.floor(Math.min(c.width * .6 / gw, c.height * .62 / Math.max(gh, 14))));
    const floor = Math.round(c.height * .86);
    x.fillStyle = '#535353'; x.fillRect(0, floor, c.width, Math.max(2, s / 2));
    fr.forEach(([img, ox, oy]) => { const w = img.width * s, h = img.height * s; x.drawImage(img, Math.round(c.width / 2 - w / 2 + ox * s), floor - h - 2 * s + oy * s, w, h); });
  });
}
function castLoop(now) {
  if (!castScreens.includes(current)) { castRaf = 0; return; }
  if (!reduceMotion) castT += Math.min(50, now - (castLast || now)) / (1000 / 60);
  castLast = now;
  drawCast();
  castRaf = requestAnimationFrame(castLoop);
}
function startCast() { sizeCast(); drawCast(); castLast = 0; if (!castRaf) castRaf = requestAnimationFrame(castLoop); }
window.addEventListener('resize', () => { if (castScreens.includes(current)) sizeCast(); });

/* ---------- screens ---------- */
let current = 'home', demo = null, game = null, boardTimer = 0;
function show(name) {
  current = name;
  $$('.screen').forEach(s => { s.hidden = s.dataset.screen !== name; });
  if (name === 'home') { renderHome(); if (!demo) demo = MR.createGame($('#demo'), {}, { auto: true }); }
  else if (demo) { demo.destroy(); demo = null; }
  if (name !== 'play' && game) { game.destroy(); game = null; }
  clearInterval(boardTimer);
  if (name === 'board') { loadBoard(); boardTimer = setInterval(loadBoard, 20000); }
  if (name === 'story') drawPanels();
  if (castScreens.includes(name)) startCast();
  window.scrollTo(0, 0);
  const h = document.querySelector('[data-screen="' + name + '"] h2');
  if (h && name !== 'play') h.focus({ preventScroll: true });
}
$$('[data-go]').forEach(b => b.addEventListener('click', () => show(b.dataset.go)));
$('#homeLink').addEventListener('click', e => { e.preventDefault(); show('home'); });

/* Decide where a signed-up player goes next. */
function route() {
  if (!player || (api.live() && (!player.token || api.syncStatus(player.id).error === 'not-verified'))) return show('signup');
  if (player.won) return showResult();
  if (runsLeft() > 0) return player.seenStory ? startPlay() : show('story');
  if (player.runsPlayed > 0 && player.tickets > 0) return showResult();
  show('pay');
}

/* ---------- home ---------- */
function renderHome() {
  const b = $('#continueBtn');
  if (player && player.won) { b.hidden = false; b.textContent = 'See your prize, ' + firstName(); }
  else if (player && runsLeft() > 0) { b.hidden = false; b.textContent = 'Continue as ' + firstName() + ' · ' + runsLeft() + ' left'; }
  else b.hidden = true;
}
const firstName = () => String(player.name).split(/\s+/)[0];
$('#startBtn').addEventListener('click', () => { if (player && !player.won && runsLeft() === 0) return show('pay'); route(); });
$('#continueBtn').addEventListener('click', route);
$('#startBtn2').addEventListener('click', () => $('#startBtn').click());
$('#homeBoardBtn').addEventListener('click', () => show('board'));

/* ---------- sign up + email code ---------- */
let pending = null;        // { name, email, consent } waiting for the code
let resendTimer = 0;
const ERR = {
  'network': "Couldn't connect to the sign-in service. Try again, or ask the stall team to check the server.",
  'timeout': 'The server took too long to reply. Please try again.',
  'backend-access': 'The sign-in service is not accessible. Please ask the AkshayKala stall team for help.',
  'backend-url': 'The sign-in service could not be found. Please ask the AkshayKala stall team for help.',
  'backend-response': 'The server did not return a valid reply. Please ask the AkshayKala stall team to check sign-in.',
  'not-verified': 'Your session was not accepted. Sign in again, then retry saving.',
  'no-runs-left': 'The server has no runs left on this ticket. Please ask at the stall before playing again.',
  'bad-score': 'The server could not accept this score. Please ask at the stall.',
  'storage': 'This device could not save your progress. Please keep this page open and ask at the stall.',
  'mail-quota': "We can't send emails right now. Please ask at the AkshayKala stall.",
  'bad-signup': 'Please check your name and email.',
  'wrong-code': "That code isn't right. Check the latest email and try again.",
  'code-expired': 'That code has expired. Tap "Resend code" for a new one.',
  'too-many-tries': 'Too many wrong tries. Tap "Resend code" for a new one.',
  'server': 'The server could not complete the request. Please try again or ask at the stall.'
};
function refreshSync() {
  if (player) {
    player = { ...player, ...api.player(player.id) }; savePlayer();
  }
  const state = api.syncStatus(player && player.id);
  $('#syncNotice').hidden = !player || (!state.pending && !state.error);
  $('#syncText').textContent = state.error
    ? 'Progress has not been confirmed by the server. ' + (ERR[state.error] || ERR.server)
    : 'Progress is saved on this device and is waiting to reach the server.';
  $('#signInAgainBtn').hidden = state.error !== 'not-verified';
  if (player && current === 'home') renderHome();
  if (player && current === 'result') showResult();
}
$('#retrySyncBtn').addEventListener('click', async () => {
  const b = $('#retrySyncBtn'); b.disabled = true;
  try { await api.flush(); } finally { b.disabled = false; refreshSync(); }
});
$('#signInAgainBtn').addEventListener('click', () => {
  if (player) { $('#name').value = player.name; $('#email').value = player.email; }
  show('signup');
});
function startResendTimer(sec) {
  clearInterval(resendTimer);
  const b = $('#resendCodeBtn'); let left = sec;
  const tick = () => { if (left <= 0) { clearInterval(resendTimer); b.disabled = false; b.textContent = 'Resend code'; return; } b.disabled = true; b.textContent = 'Resend in ' + left + 's'; left--; };
  tick(); resendTimer = setInterval(tick, 1000);
}
async function sendCode(errEl) {
  const res = await api.requestCode(pending);
  if (!res.ok) { errEl.textContent = ERR[res.error] || ERR.server; return false; }
  $('#verifyEmail').textContent = pending.email;
  $('#demoNote').hidden = !res.demo;
  $('#noMailNote').hidden = !res.noMail;
  startResendTimer(res.wait || 45);
  return true;
}
$('#signupForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#name').value.trim().replace(/\s+/g, ' ');
  const email = $('#email').value.trim().toLowerCase();
  const err = $('#signupErr');
  $('#name').setAttribute('aria-invalid', String(!name));
  const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
  $('#email').setAttribute('aria-invalid', String(!okEmail));
  if (!name) { err.textContent = 'Please enter your name.'; $('#name').focus(); return; }
  if (!okEmail) { err.textContent = 'Please enter a valid email, like you@example.com.'; $('#email').focus(); return; }
  err.textContent = '';
  const btn = $('#signupBtn'); btn.disabled = true; btn.textContent = 'Sending code…';
  try {
    pending = { name, email, consent: $('#consent').checked };
    if (await sendCode(err)) { $('#verifyForm').reset(); $('#verifyErr').textContent = ''; show('verify'); setTimeout(() => $('#otp').focus(), 50); }
  } finally { btn.disabled = false; btn.textContent = 'Email me a code'; }
});
$('#otp').addEventListener('input', e => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6); if (e.target.value.length === 6) $('#verifyForm').requestSubmit(); });
$('#verifyForm').addEventListener('submit', async e => {
  e.preventDefault();
  const code = $('#otp').value.trim(), err = $('#verifyErr');
  if (!/^\d{6}$/.test(code)) { err.textContent = 'Enter the 6-digit code from the email.'; $('#otp').focus(); return; }
  const btn = $('#verifyBtn'); if (btn.disabled) return;
  btn.disabled = true; btn.textContent = 'Checking…'; err.textContent = '';
  try {
    const res = await api.verifyCode({ email: pending.email, code });
    if (!res.ok) {
      err.textContent = (ERR[res.error] || ERR.server) + (res.error === 'wrong-code' && res.triesLeft != null ? ' ' + res.triesLeft + ' tries left.' : '');
      $('#otp').select(); return;
    }
    const keep = player && player.email === pending.email ? player : {};
    player = { ...res.player, token: res.token, seenStory: keep.seenStory || false, followed: keep.followed || false };
    savePlayer(); clearInterval(resendTimer); refreshSync();
    if (!player.won && runsLeft() === 0) show('pay'); else route();
  } finally { btn.disabled = false; btn.textContent = 'Verify'; }
});
$('#resendCodeBtn').addEventListener('click', async () => {
  const b = $('#resendCodeBtn'); if (b.disabled) return;
  b.disabled = true;
  const err = $('#verifyErr'); err.textContent = '';
  if (await sendCode(err)) { if ($('#noMailNote').hidden) err.textContent = 'New code sent.'; }
  else b.disabled = false;
});
$('#changeEmailBtn').addEventListener('click', () => { clearInterval(resendTimer); show('signup'); $('#email').focus(); });

/* ---------- pay & follow ---------- */
$('#copyUpi').addEventListener('click', async () => {
  const b = $('#copyUpi');
  try { await navigator.clipboard.writeText(C.UPI_ID); b.textContent = 'Copied'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('#upiId')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected'; }
  setTimeout(() => { b.textContent = 'Copy'; }, 1600);
});
$('#paidBtn').addEventListener('click', async () => {
  if (!player) return show('signup');
  const b = $('#paidBtn'); b.disabled = true; b.textContent = 'One moment…';
  try {
    const res = await api.addTicket(player.id, player.token);
    if (!player || !res.player || res.player.id !== player.id) return;
    player = { ...player, ...res.player }; savePlayer();
    if (res.error && !['network', 'timeout', 'server'].includes(res.error)) return;
    if (!player.followed) show('follow'); else route();
  } finally { b.disabled = false; b.textContent = "I've paid"; }
});
$('#followedBtn').addEventListener('click', () => { player.followed = true; savePlayer(); route(); });

/* ---------- story ---------- */
function panel(c, parts) {
  const r = c.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  c.width = Math.round(r.width * d); c.height = Math.round(r.height * d);
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const unitW = parts.reduce((m, p) => Math.max(m, p[1] + p[0].width), 0);
  const unitH = parts.reduce((m, p) => Math.max(m, p[2] + p[0].height), 0);
  const s = Math.max(2, Math.floor(Math.min(c.width * .8 / unitW, c.height * .8 / unitH)));
  const ox = Math.round((c.width - unitW * s) / 2), oy = Math.round((c.height - unitH * s) / 2);
  parts.forEach(([img, ax, ay]) => x.drawImage(img, ox + ax * s, oy + ay * s, img.width * s, img.height * s));
  return { x, s, ox, oy };
}
function cage(c, ox, oy, s, w, h) { c.fillStyle = '#9aa0b8'; for (let i = 0; i <= w; i += 4) c.fillRect(ox + i * s, oy, s, h * s); c.fillRect(ox, oy, w * s + s, s); c.fillRect(ox, oy + h * s, w * s + s, s); }
function drawPanels() {
  const [a, b, c] = $$('canvas[data-panel]');
  const p1 = panel(a, [[MR.AS.a, 0, 0], [MR.TWIN.a, 30, 4]]);
  cage(p1.x, p1.ox + 28 * p1.s, p1.oy + 2 * p1.s, p1.s, 20, 17);
  panel(b, [[MR.J.jump, 0, 0], [MR.BB.a, 20, 6], [MR.PU.bead, 34, 2]]);
  panel(c, [[MR.J.runA, 0, 0], [MR.TWIN.a, 18, 0]]);
}
$('#storyBtn').addEventListener('click', () => { player.seenStory = true; savePlayer(); startPlay(); });

/* ---------- play ---------- */
const hEl = { score: $('#hScore'), best: $('#hBest'), beads: $('#hBeads'), bar: $('#hBar'), barWrap: $('#hBarWrap'), left: $('#hLeft'), run: $('#hRun') };
const hearts = $$('#hLives img');
const cache = {};
function setText(k, el, v) { if (cache[k] !== v) { cache[k] = v; el.textContent = v; } }
function onHud(h) {
  setText('s', hEl.score, String(h.score).padStart(5, '0'));
  setText('b', hEl.best, String(Math.max(player ? player.best : 0, h.score)).padStart(5, '0'));
  setText('d', hEl.beads, String(h.beads));
  if (cache.l !== h.lives) { cache.l = h.lives; hearts.forEach((im, i) => { im.hidden = i >= h.lives; }); }
  const pct = Math.min(100, h.score / WIN * 100) | 0;
  if (cache.p !== pct) { cache.p = pct; hEl.bar.style.width = pct + '%'; hEl.barWrap.setAttribute('aria-valuenow', String(Math.min(h.score, WIN))); }
  setText('left', hEl.left, String(Math.max(0, WIN - h.score)));
}
const msg = $('#msgText');
function say(t) { msg.textContent = t; msg.classList.remove('flash'); void msg.offsetWidth; msg.classList.add('flash'); }

function runLabel() { const n = player.runsPlayed % RUNS + 1; return 'Run ' + n + '/' + RUNS; }
function startPlay() {
  show('play');
  $('#runPanel').hidden = true;
  hEl.run.textContent = runLabel();
  say('Kala Didi: Run, Jhumki, run! Jump over the plastic.');
  if (!game) game = MR.createGame($('#game'), { onHud, onMessage: say, onEnd }, { winScore: WIN, readyText: 'Tap or press Space to start ' + runLabel().toLowerCase() });
  else game.reset('Tap or press Space to start ' + runLabel().toLowerCase());
}
async function onEnd({ score, beads, won }) {
  const code = won ? claimCode() : '';
  // update locally first so the next screen never waits on the network
  player.runsPlayed += 1; player.best = Math.max(player.best, score);
  if (won && !player.won) { player.won = true; player.claimCode = code; }
  savePlayer();
  const runPlayer = { ...player };
  if (won) mailState = 'sending';
  const card = won ? await makeCard(runPlayer) : '';
  api.saveRun({ id: runPlayer.id, token: runPlayer.token, score, beads, won, claimCode: code, card }).then(res => {
    if (player && res.player && res.player.id === player.id) {
      player = { ...player, ...res.player }; savePlayer();
      if (won) mailState = !api.live() ? 'demo' : res.pending ? 'queued' : player.cardEmailed ? 'sent' : 'failed';
      if (current === 'result') showResult();
    }
  });
  if (won) { setTimeout(showResult, 2600); return; }
  const left = runsLeft();
  $('#runPanel').hidden = false;
  if (left > 0) {
    $('#runText').textContent = 'Score ' + score + '. ' + left + (left === 1 ? ' run' : ' runs') + ' left.';
    $('#nextRunBtn').textContent = 'Start run ' + (RUNS - left + 1);
    $('#nextRunBtn').onclick = () => {
      $('#runPanel').hidden = true; hEl.run.textContent = runLabel();
      say('Kala Didi: Run, Jhumki, run! Jump over the plastic.');
      game.reset('Tap or press Space to start ' + runLabel().toLowerCase());
    };
  } else {
    $('#runText').textContent = 'Score ' + score + '. That was your last run.';
    $('#nextRunBtn').textContent = 'See result';
    $('#nextRunBtn').onclick = showResult;
  }
  $('#nextRunBtn').focus({ preventScroll: true });
}

// Controls: Space / Up arrow anywhere on the play screen, or tap the game.
document.addEventListener('keydown', e => {
  if (current !== 'play' || !game || !['Space', 'ArrowUp'].includes(e.code)) return;
  if (game.status() === 'over' || game.status() === 'won') return;  // let Space press the focused button
  e.preventDefault();
  if (!e.repeat) game.press();
});
document.addEventListener('keyup', e => { if (game && (e.code === 'Space' || e.code === 'ArrowUp')) game.release(); });
const gameCanvas = $('#game');
gameCanvas.addEventListener('pointerdown', e => { if (!game) return; e.preventDefault(); game.press(); });
['pointerup', 'pointercancel', 'pointerleave'].forEach(t => gameCanvas.addEventListener(t, () => game && game.release()));
gameCanvas.addEventListener('contextmenu', e => e.preventDefault());

/* ---------- result ---------- */
let mailState = '';       // sending | sent | queued | failed | demo
function maskEmail(e) { const [u, d] = String(e).split('@'); return (u.length <= 2 ? u[0] + '*' : u.slice(0, 2) + '***') + '@' + d; }
function showResult() {
  show('result');
  $('#winBox').hidden = !player.won;
  $('#loseBox').hidden = player.won;
  if (player.won) {
    const to = '<b>' + maskEmail(player.email).replace(/[<>&]/g, '') + '</b>';
    const state = api.syncStatus(player.id);
    const st = !api.live() ? 'demo' : state.pending ? 'queued' : player.cardEmailed ? 'sent' : mailState || 'failed';
    $('#mailStatus').innerHTML = {
      sending: "We're emailing your claim card to " + to + '.',
      sent: "We've emailed your claim card to " + to + '.',
      queued: 'Your winning run is waiting for server confirmation. Keep this page open and retry saving, or ask at the stall. Your claim email has not been confirmed.',
      failed: "We couldn't email your claim card just now. Tap “send it again” below, or ask at the stall with this email: " + to + '.',
      demo: 'Demo mode: in the live game, your claim card is emailed to ' + to + '.'
    }[st];
    panel($('#reunion'), [[MR.J.runA, 0, 0], [MR.TWIN.a, 18, 0]]);
    $('#winBox h2').focus({ preventScroll: true });
  } else {
    $('#loseBest').textContent = player.best;
    $('#loseBox h2').focus({ preventScroll: true });
  }
}
$('#resendCardBtn').addEventListener('click', async () => {
  const b = $('#resendCardBtn'); b.disabled = true; b.textContent = 'sending…';
  const res = await api.resendCard({ id: player.id, token: player.token, card: await makeCard() });
  b.disabled = false; b.textContent = 'send it again';
  mailState = res.demo ? 'demo' : res.ok && res.mailed ? 'sent' : 'failed';
  showResult();
  if (res.error === 'wait') $('#mailStatus').insertAdjacentText('beforeend', ' Please wait two minutes before sending it again.');
});
$('#againBtn').addEventListener('click', () => show('pay'));
$('#resultBoardBtn').addEventListener('click', () => show('board'));
$('#nextPlayerBtn').addEventListener('click', () => { forgetPlayer(); pending = null; mailState = ''; $('#signupForm').reset(); $('#verifyForm').reset(); refreshSync(); show('home'); });

/* Claim card: a 1080 x 1350 image (Instagram post size). It is emailed to the winner, never downloaded here. */
const logoImg = new Image(); logoImg.src = 'assets/logo.png';
async function makeCard(subject = player) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  if (!logoImg.complete) await new Promise(r => { logoImg.onload = logoImg.onerror = r; });
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#535353'; x.lineWidth = 8; x.strokeRect(40, 40, W - 80, H - 80);
  if (logoImg.naturalWidth) { const lw = 520, lh = lw * logoImg.naturalHeight / logoImg.naturalWidth; x.drawImage(logoImg, (W - lw) / 2, 100, lw, lh); }
  x.textAlign = 'center'; x.fillStyle = '#202124';
  x.font = '700 64px "Courier New", Courier, monospace'; x.fillText('I FREED JHUMKA!', W / 2, 330);
  x.fillStyle = '#f7f7f7'; x.fillRect(140, 380, W - 280, 380);
  const s = 14; x.drawImage(MR.J.runA, W / 2 - 16 * s - 20, 420, 16 * s, 18 * s); x.drawImage(MR.TWIN.a, W / 2 + 20, 420, 16 * s, 15 * s);
  x.fillStyle = '#202124'; x.font = '700 48px "Courier New", Courier, monospace'; x.fillText(subject.name, W / 2, 840);
  x.fillStyle = '#535353'; x.font = '700 34px "Courier New", Courier, monospace'; x.fillText('Mitti Run · best score ' + subject.best, W / 2, 895);
  x.setLineDash([18, 12]); x.lineWidth = 5; x.strokeStyle = '#202124'; x.strokeRect(240, 950, W - 480, 140); x.setLineDash([]);
  x.fillStyle = '#202124'; x.font = '700 76px "Courier New", Courier, monospace'; x.fillText(subject.claimCode, W / 2, 1046);
  x.fillStyle = '#535353'; x.font = '700 28px "Courier New", Courier, monospace';
  x.fillText('Show this at the AkshayKala stall · Mood Indigo', W / 2, 1160);
  x.fillText(C.INSTAGRAM_HANDLE, W / 2, 1210);
  return c.toDataURL('image/png').split(',')[1];
}

/* ---------- leaderboard ---------- */
async function loadBoard() {
  const { rows, live, error } = await api.leaderboard(10);
  const list = $('#boardList'); list.textContent = '';
  if (!rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = error ? 'Live scores are unavailable right now.' : 'No scores yet. Be the first!'; list.appendChild(li); }
  rows.forEach(r => {
    const li = document.createElement('li');
    const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = r.name;
    if (r.won) { const st = document.createElement('span'); st.className = 'star'; st.textContent = 'Freed'; nm.appendChild(st); }
    const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = r.best;
    li.append(nm, sc); list.appendChild(li);
  });
  $('#boardNote').textContent = live ? 'Top 10 across all players. Updates every 20 seconds.'
    : error ? 'Live leaderboard unavailable. Showing saved scores from this device only. ' + (ERR[error] || ERR.server)
      : 'Demo mode: showing scores from this device only.';
}
$('#boardBack').addEventListener('click', () => show(location.hash === '#leaderboard' ? 'board' : 'home'));

/* ---------- start ---------- */
// Stall screen: open https://<site>/#leaderboard on a laptop or TV for a full-screen, auto-refreshing leaderboard.
function applyHash() {
  const kiosk = location.hash === '#leaderboard';
  document.body.classList.toggle('kiosk', kiosk);
  $('#boardBack').hidden = kiosk;
  show(kiosk ? 'board' : 'home');
}
window.addEventListener('hashchange', applyHash);
api.subscribe(refreshSync);
refreshSync();
applyHash();
})();
