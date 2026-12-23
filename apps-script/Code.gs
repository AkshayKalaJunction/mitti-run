/**
 * Mitti Run backend: Google Apps Script bound to a Google Sheet.
 * Setup steps are in README.md. Creates two tabs on first use:
 *   Players : one row per player (staff tick "Prize given" when the earrings are handed over)
 *   Log     : one row per sign-up, verification, ticket, run and email
 *   Settings: the admin code (see adminCode below)
 *
 * Emails (sign-in codes and claim cards) are sent with MailApp from the Google account
 * that deployed this script. Daily limit: about 100 emails on a free Gmail account,
 * about 1,500 on Google Workspace.
 */
const RUNS_PER_TICKET = 3;
const WIN_SCORE = 500;
const MAX_SCORE = 20000;          // anything above this is treated as a bad request
const CODE_MINUTES = 10;          // how long an email code stays valid
const RESEND_SECONDS = 45;        // minimum gap between code emails to one address
const MAX_CODE_TRIES = 5;
const SENDER_NAME = 'AkshayKala · Mitti Run';
const INSTAGRAM = 'https://www.instagram.com/akshaykala_/';

const PLAYER_HEADERS = ['Player ID', 'Name', 'Email', 'Updates OK', 'Signed up', 'Tickets', 'Runs played', 'Best score', 'Won', 'Claim code', 'Prize given', 'Last played', 'Email verified', 'Token', 'Card emailed'];
const LOG_HEADERS = ['Time', 'Type', 'Log ID', 'Player ID', 'Name', 'Score', 'Beads', 'Won', 'Claim code'];
const COL = { id: 1, name: 2, email: 3, consent: 4, signed: 5, tickets: 6, runs: 7, best: 8, won: 9, code: 10, given: 11, last: 12, verified: 13, token: 14, mailed: 15 };

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (d.action) {
      case 'signup': return json(signup(d));
      case 'verify': return json(verify(d));
      case 'ticket': return json(ticket(d));
      case 'run': return json(run(d));
      case 'resend': return json(resendCard(d));
      default: return json({ ok: false, error: 'unknown-action' });
    }
  } catch (err) {
    return json({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Run this once from the Apps Script editor (select "setup" and click Run).
 * It creates the Players and Log tabs and asks you to allow the permissions the game needs:
 * this spreadsheet, and sending email as you.
 */
function setup() {
  sheet('Players', PLAYER_HEADERS);
  sheet('Log', LOG_HEADERS);
  adminCode();
  return 'Ready. Emails left today: ' + MailApp.getRemainingDailyQuota();
}

function doGet(e) {
  const action = (e && e.parameter && e.parameter.action) || '';
  if (action === 'leaderboard') return json(leaderboard(Math.min(50, Number(e.parameter.limit) || 10)));
  adminCode();   // makes sure the Settings tab exists; the code itself is never sent out
  return json({ ok: true, service: 'Mitti Run', emailsLeftToday: MailApp.getRemainingDailyQuota() });
}

/* ---------- sign-up and email code ---------- */
function signup(d) {
  const email = String(d.email || '').trim().toLowerCase();
  const name = clean(d.name, 40);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || !name) return { ok: false, error: 'bad-signup' };
  const cache = CacheService.getScriptCache();
  const wait = cache.get('otpt:' + email);
  if (wait) return { ok: true, sent: false, wait: Math.max(1, Math.ceil((Number(wait) - Date.now()) / 1000)) };

  const sh = sheet('Players', PLAYER_HEADERS);
  let row = findRow(sh, COL.email, email);
  if (!row) {
    let id = clean(d.id, 16).replace(/[^a-z0-9]/gi, '') || Utilities.getUuid().slice(0, 8);
    if (findRow(sh, COL.id, id)) id = Utilities.getUuid().slice(0, 8);
    sh.appendRow([id, name, email, d.consent ? 'Yes' : 'No', new Date(), 0, 0, 0, 'No', '', false, '', 'No', '', 'No']);
    row = sh.getLastRow();
    sh.getRange(row, COL.given).insertCheckboxes();
    log('signup', '', id, name, '', '', '', '');
  } else if (d.consent) {
    sh.getRange(row, COL.consent).setValue('Yes');
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('otp:' + email, code, CODE_MINUTES * 60);
  cache.remove('otpn:' + email);
  cache.put('otpt:' + email, String(Date.now() + RESEND_SECONDS * 1000), RESEND_SECONDS);
  // No email possible (daily quota used up, or Gmail refused): the player still reaches the code
  // screen, and the stall team can type the admin code there.
  if (MailApp.getRemainingDailyQuota() < 1) { log('code-not-sent', '', '', name, '', '', '', 'mail-quota'); return { ok: true, sent: false, noMail: true, wait: RESEND_SECONDS }; }
  const firstName = String(sh.getRange(row, COL.name).getValue()).replace(/^'/, '').split(/\s+/)[0];
  try {
  MailApp.sendEmail({
    to: email,
    name: SENDER_NAME,
    subject: 'Your Mitti Run code: ' + code,
    body: 'Hi ' + firstName + ',\n\nYour Mitti Run code is ' + code + '. It works for ' + CODE_MINUTES + ' minutes.\n\nIf you did not sign up at the AkshayKala stall, you can ignore this email.\n\nAkshayKala',
    htmlBody: mailFrame(
      '<p style="margin:0 0 12px">Hi ' + esc(firstName) + ',</p>' +
      '<p style="margin:0 0 8px">Your Mitti Run code is</p>' +
      '<p style="margin:0 0 16px;font-size:34px;font-weight:700;letter-spacing:8px;color:#202124">' + code + '</p>' +
      '<p style="margin:0 0 8px">It works for ' + CODE_MINUTES + ' minutes.</p>' +
      '<p style="margin:0;color:#8a8a8a;font-size:13px">If you did not sign up at the AkshayKala stall, you can ignore this email.</p>')
  });
  } catch (err) {
    log('code-not-sent', '', '', name, '', '', '', String(err).slice(0, 80));
    return { ok: true, sent: false, noMail: true, wait: RESEND_SECONDS };
  }
  return { ok: true, sent: true, wait: RESEND_SECONDS };
}

function verify(d) {
  const email = String(d.email || '').trim().toLowerCase();
  const code = String(d.code || '').replace(/\D/g, '');
  const cache = CacheService.getScriptCache();
  const tries = Number(cache.get('otpn:' + email) || 0);
  if (tries >= MAX_CODE_TRIES) return { ok: false, error: 'too-many-tries' };
  const expected = cache.get('otp:' + email);
  const admin = code.length === 6 && code === adminCode() && !(expected && code === expected);
  if (!expected && !admin) return { ok: false, error: 'code-expired' };
  if (code !== expected && !admin) { cache.put('otpn:' + email, String(tries + 1), CODE_MINUTES * 60); return { ok: false, error: 'wrong-code', triesLeft: MAX_CODE_TRIES - tries - 1 }; }
  cache.remove('otp:' + email); cache.remove('otpn:' + email);

  const sh = sheet('Players', PLAYER_HEADERS);
  const row = findRow(sh, COL.email, email);
  if (!row) return { ok: false, error: 'no-player' };
  // 'Admin' = let in by the stall team with the admin code, so the email address itself was not proven.
  if (admin) { if (sh.getRange(row, COL.verified).getValue() !== 'Yes') sh.getRange(row, COL.verified).setValue('Admin'); }
  else sh.getRange(row, COL.verified).setValue('Yes');
  let token = String(sh.getRange(row, COL.token).getValue() || '');
  if (!token) { token = Utilities.getUuid().replace(/-/g, ''); sh.getRange(row, COL.token).setValue(token); }
  const p = readPlayer(sh, row);
  log(admin ? 'verified-admin' : 'verified', '', p.id, p.name, '', '', '', '');
  return { ok: true, player: p, token: token };
}

/**
 * The admin code: a fixed 6-digit code the stall team can type in place of the emailed code,
 * for players whose email does not arrive. It lives in the Settings tab of the Sheet (cell B2),
 * never in the website or on GitHub. A random one is made the first time; change it in the
 * Sheet whenever you like (6 digits). Clear the cell to switch the admin code off.
 * Wrong guesses count toward the same 5-try limit as normal codes.
 */
function adminCode() {
  const sh = sheet('Settings', ['Setting', 'Value', 'Note']);
  if (sh.getLastRow() < 2) {
    sh.appendRow(['Admin code', String(Math.floor(100000 + Math.random() * 900000)),
      'Stall team: type this in the code box if a player gets no email. 6 digits. Clear it to turn it off.']);
  }
  const v = String(sh.getRange(2, 2).getValue() || '').replace(/\D/g, '');
  return v ? v.padStart(6, '0').slice(-6) : '';
}

/* ---------- play ---------- */
function ticket(d) {
  const sh = sheet('Players', PLAYER_HEADERS);
  const row = authorised(sh, d);
  if (!row) return { ok: false, error: 'not-verified' };
  if (alreadyLogged(d.ticketId)) return { ok: true, player: readPlayer(sh, row) };
  const cell = sh.getRange(row, COL.tickets);
  cell.setValue(Number(cell.getValue() || 0) + 1);
  log('ticket', d.ticketId, d.id, sh.getRange(row, COL.name).getValue(), '', '', '', '');
  return { ok: true, player: readPlayer(sh, row) };
}

function run(d) {
  const sh = sheet('Players', PLAYER_HEADERS);
  const row = authorised(sh, d);
  if (!row) return { ok: false, error: 'not-verified' };
  if (alreadyLogged(d.runId)) return { ok: true, player: readPlayer(sh, row) };
  const p = readPlayer(sh, row);
  if (p.runsPlayed >= p.tickets * RUNS_PER_TICKET) return { ok: false, error: 'no-runs-left', player: p };
  const score = Math.floor(Number(d.score));
  if (!(score >= 0 && score <= MAX_SCORE)) return { ok: false, error: 'bad-score', player: p };
  const won = score >= WIN_SCORE;
  sh.getRange(row, COL.runs).setValue(p.runsPlayed + 1);
  sh.getRange(row, COL.best).setValue(Math.max(p.best, score));
  sh.getRange(row, COL.last).setValue(new Date());
  let code = '';
  if (won && !p.won) {
    code = clean(d.claimCode, 12).replace(/[^A-Z0-9-]/gi, '').toUpperCase() || ('AK-' + Utilities.getUuid().slice(0, 4).toUpperCase());
    sh.getRange(row, COL.won).setValue('Yes');
    sh.getRange(row, COL.code).setValue(code);
  }
  log('run', d.runId, d.id, p.name, score, Number(d.beads) || 0, won ? 'Yes' : 'No', code);
  const out = { ok: true, player: readPlayer(sh, row) };
  if (code) out.mailed = sendClaim(sh, row, d.card);
  return out;
}

function resendCard(d) {
  const sh = sheet('Players', PLAYER_HEADERS);
  const row = authorised(sh, d);
  if (!row) return { ok: false, error: 'not-verified' };
  const p = readPlayer(sh, row);
  if (!p.won) return { ok: false, error: 'not-a-winner' };
  const cache = CacheService.getScriptCache();
  if (cache.get('rs:' + p.id)) return { ok: false, error: 'wait' };
  cache.put('rs:' + p.id, '1', 120);
  return { ok: true, mailed: sendClaim(sh, row, d.card) };
}

/* Emails the claim card. Returns true if the email went out. */
function sendClaim(sh, row, cardBase64) {
  if (MailApp.getRemainingDailyQuota() < 1) return false;
  const p = readPlayer(sh, row);
  const first = p.name.split(/\s+/)[0];
  const opts = {
    to: p.email,
    name: SENDER_NAME,
    subject: 'You freed Jhumka! Your AkshayKala claim card (' + p.claimCode + ')',
    body: 'Hi ' + first + ',\n\nYou reached ' + p.best + ' in Mitti Run and freed Jhumka!\n\nYour claim code: ' + p.claimCode +
      '\n\nShow this email at the AkshayKala stall at Mood Indigo to collect your Mystery Earrings.\n\nAkshayKala\n' + INSTAGRAM
  };
  let card = '';
  if (cardBase64 && String(cardBase64).length < 3000000) {
    try {
      const blob = Utilities.newBlob(Utilities.base64Decode(String(cardBase64)), 'image/png', 'mitti-run-claim-' + p.claimCode + '.png');
      opts.inlineImages = { card: blob };
      opts.attachments = [blob];
      card = '<p style="margin:0 0 16px"><img src="cid:card" alt="Mitti Run claim card" width="360" style="max-width:100%;border:2px solid #535353"></p>';
    } catch (e) { card = ''; }
  }
  opts.htmlBody = mailFrame(
    '<p style="margin:0 0 12px">Hi ' + esc(first) + ',</p>' +
    '<p style="margin:0 0 16px">You reached <b>' + p.best + '</b> in Mitti Run and freed Jhumka!</p>' + card +
    '<p style="margin:0 0 6px">Your claim code</p>' +
    '<p style="margin:0 0 16px;display:inline-block;font-size:30px;font-weight:700;letter-spacing:4px;color:#202124;border:2px dashed #535353;padding:8px 14px">' + esc(p.claimCode) + '</p>' +
    '<p style="margin:0 0 8px">Show this email at the <b>AkshayKala stall at Mood Indigo</b> to collect your Mystery Earrings.</p>' +
    '<p style="margin:0"><a href="' + INSTAGRAM + '" style="color:#202124">Follow @akshaykala_ on Instagram</a></p>');
  MailApp.sendEmail(opts);
  sh.getRange(row, COL.mailed).setValue('Yes');
  log('claim-email', '', p.id, p.name, p.best, '', 'Yes', p.claimCode);
  return true;
}

function leaderboard(limit) {
  const sh = sheet('Players', PLAYER_HEADERS);
  const n = sh.getLastRow() - 1;
  if (n < 1) return { ok: true, rows: [] };
  const rows = sh.getRange(2, 1, n, PLAYER_HEADERS.length).getValues()
    .filter(r => Number(r[COL.best - 1]) > 0)
    .sort((a, b) => Number(b[COL.best - 1]) - Number(a[COL.best - 1]))
    .slice(0, limit)
    .map(r => ({ name: shortName(r[COL.name - 1]), best: Number(r[COL.best - 1]), won: r[COL.won - 1] === 'Yes' }));
  return { ok: true, rows: rows };
}

/* ---------- helpers ---------- */
function authorised(sh, d) {
  const row = findRow(sh, COL.id, String(d.id || ''));
  if (!row) return 0;
  const token = String(sh.getRange(row, COL.token).getValue() || '');
  return token && token === String(d.token || '') ? row : 0;
}
function sheet(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function findRow(sh, col, value) {
  if (!value || sh.getLastRow() < 2) return 0;
  const hit = sh.getRange(2, col, sh.getLastRow() - 1, 1).createTextFinder(String(value)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}
function readPlayer(sh, row) {
  const r = sh.getRange(row, 1, 1, PLAYER_HEADERS.length).getValues()[0];
  return {
    id: String(r[COL.id - 1]), name: String(r[COL.name - 1]).replace(/^'/, ''), email: String(r[COL.email - 1]),
    tickets: Number(r[COL.tickets - 1]) || 0, runsPlayed: Number(r[COL.runs - 1]) || 0, best: Number(r[COL.best - 1]) || 0,
    won: r[COL.won - 1] === 'Yes', claimCode: String(r[COL.code - 1] || ''), cardEmailed: r[COL.mailed - 1] === 'Yes'
  };
}
function alreadyLogged(logId) {
  if (!logId) return false;
  return !!findRow(sheet('Log', LOG_HEADERS), 3, String(logId));
}
function log(type, logId, playerId, name, score, beads, won, code) {
  sheet('Log', LOG_HEADERS).appendRow([new Date(), type, String(logId || ''), String(playerId || ''), name, score, beads, won, code]);
}
function clean(v, max) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);
  if (/^[=+\-@]/.test(s)) s = "'" + s;   // stop the sheet treating input as a formula
  return s;
}
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); }
function mailFrame(inner) {
  return '<div style="font-family:\'Courier New\',Courier,monospace;color:#535353;font-size:15px;line-height:1.55;max-width:520px;margin:0 auto;padding:24px;border:2px solid #535353">' +
    '<p style="margin:0 0 16px;font-size:12px;letter-spacing:3px;text-transform:uppercase;color:#8a8a8a">AkshayKala · Mitti Run</p>' + inner +
    '<p style="margin:20px 0 0;padding-top:12px;border-top:1px solid #dadada;font-size:12px;color:#8a8a8a">AkshayKala · Connecting artforms to you</p></div>';
}
function shortName(n) {
  const parts = String(n).replace(/^'/, '').trim().split(/\s+/);
  return parts[0] + (parts[1] ? ' ' + parts[1][0].toUpperCase() + '.' : '');
}
function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
