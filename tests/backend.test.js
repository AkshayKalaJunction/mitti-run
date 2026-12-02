#!/usr/bin/env node
/**
 * Tests for apps-script/Code.gs, run in Node against fake Google services. No dependencies.
 *
 *   npm test
 *
 * Code.gs normally runs inside Google Apps Script, where SpreadsheetApp, CacheService, MailApp, etc. exist.
 * Here we load it into a sandbox with small in-memory stand-ins for those services, then drive it through
 * doPost / doGet exactly as the website does. Run this after any change to Code.gs.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const src = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');

/* ---------- fake Google services ---------- */
function fakeSheet() {
  const rows = [];
  return {
    rows,
    appendRow(r) { rows.push(r.slice()); },
    getLastRow() { return rows.length; },
    setFrozenRows() {},
    getRange(r, c, nr = 1, nc = 1) {
      return {
        setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { rows[r - 1 + i] = rows[r - 1 + i] || []; rows[r - 1 + i][c - 1 + j] = x; })); return this; },
        setFontWeight() { return this; },
        insertCheckboxes() { return this; },
        setValue(v) { rows[r - 1][c - 1] = v; },
        getValue() { return rows[r - 1][c - 1]; },
        getValues() { const o = []; for (let i = 0; i < nr; i++) { o.push([]); for (let j = 0; j < nc; j++) o[i].push(rows[r - 1 + i][c - 1 + j] ?? ''); } return o; },
        createTextFinder(v) {
          return { matchEntireCell() { return this; }, findNext() { for (let i = 0; i < nr; i++) if (String(rows[r - 1 + i][c - 1]) === v) return { getRow: () => r + i }; return null; } };
        }
      };
    }
  };
}
const sheets = {};
const cache = {};
const mails = [];
let quota = 100;
const sandbox = {
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = fakeSheet()) }) },
  CacheService: { getScriptCache: () => ({ get: k => cache[k] ?? null, put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
  MailApp: { sendEmail: o => { mails.push(o); quota--; }, getRemainingDailyQuota: () => quota },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: { getUuid: () => crypto.randomUUID(), base64Decode: b => Buffer.from(b, 'base64'), newBlob: (b, t, n) => ({ bytes: b, type: t, name: n }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType() { return t; } }) },
  Date, Math, JSON, String, Number
};
vm.createContext(sandbox);
vm.runInContext(src, sandbox);

const post = d => JSON.parse(sandbox.doPost({ postData: { contents: JSON.stringify(d) } }));
const get = q => JSON.parse(sandbox.doGet({ parameter: q }));
let failed = 0;
function check(cond, name) { console.log((cond ? '  ok   ' : '  FAIL ') + name); if (!cond) failed++; }

/* ---------- the player journey ---------- */
console.log('Mitti Run backend tests');

let r = post({ action: 'signup', id: 'abc12345', name: 'Asha Rao', email: 'Asha@Example.com', consent: true });
check(r.ok && r.sent && mails.length === 1 && /Your Mitti Run code: \d{6}/.test(mails[0].subject), 'sign-up emails a 6-digit code (email is lower-cased)');
const code = cache['otp:asha@example.com'];
check(post({ action: 'signup', name: 'Asha Rao', email: 'asha@example.com' }).sent === false && mails.length === 1, 'a second code request within 45 s is throttled');
check(post({ action: 'verify', email: 'asha@example.com', code: '000000' }).error === 'wrong-code', 'wrong code is rejected');
check(post({ action: 'ticket', id: 'abc12345', token: '', ticketId: 't1' }).error === 'not-verified', 'tickets are refused before the email is verified');

r = post({ action: 'verify', email: 'asha@example.com', code });
const token = r.token;
check(r.ok && token && r.player.id === 'abc12345', 'correct code verifies and returns a device token');
check(post({ action: 'verify', email: 'asha@example.com', code }).error === 'code-expired', 'a code works only once');
check(post({ action: 'ticket', id: 'abc12345', token: 'forged', ticketId: 't1' }).error === 'not-verified', 'a forged token is refused');

r = post({ action: 'ticket', id: 'abc12345', token, ticketId: 't1' });
check(r.player.tickets === 1, 'a ticket adds 3 runs');
r = post({ action: 'ticket', id: 'abc12345', token, ticketId: 't1' });
check(r.player.tickets === 1, 'the same ticket sent twice (offline retry) counts once');

post({ action: 'run', id: 'abc12345', token, runId: 'r1', score: 120, beads: 3 });
post({ action: 'run', id: 'abc12345', token, runId: 'r1', score: 120, beads: 3 });
r = post({ action: 'run', id: 'abc12345', token, runId: 'r2', score: 310, beads: 5, claimCode: 'AK-7Q2M', card: Buffer.from('png').toString('base64') });
check(r.player.runsPlayed === 2 && r.player.won && r.player.claimCode === 'AK-7Q2M' && r.player.best === 310, 'a winning run is recorded; a retried run counts once');

const claim = mails[mails.length - 1];
check(r.mailed === true && claim.to === 'asha@example.com' && /AK-7Q2M/.test(claim.subject) && claim.attachments && claim.inlineImages.card, 'the claim card is emailed to the verified address, with the image');

post({ action: 'run', id: 'abc12345', token, runId: 'r3', score: 50 });
check(post({ action: 'run', id: 'abc12345', token, runId: 'r4', score: 50 }).error === 'no-runs-left', 'a 4th run on one ticket is refused');
check(post({ action: 'run', id: 'abc12345', token, runId: 'r5', score: 999999 }).error !== undefined, 'impossible scores are refused');
check(post({ action: 'resend', id: 'abc12345', token, card: '' }).mailed === true, 'a winner can ask for the claim email again');
check(post({ action: 'resend', id: 'abc12345', token, card: '' }).error === 'wait', 'claim email resends are rate limited');

quota = 0;
check(post({ action: 'signup', name: 'Bo', email: 'bo@example.com' }).error === 'mail-quota', 'running out of daily email quota is reported');

const lb = get({ action: 'leaderboard' });
check(lb.rows[0].name === 'Asha R.' && lb.rows[0].best === 310 && lb.rows[0].won, 'leaderboard shows first name + last initial only');
check(sheets.Players.rows[1][12] === 'Yes' && sheets.Players.rows[1][14] === 'Yes', 'the sheet records "Email verified" and "Card emailed"');
check(sandbox.clean('=HYPERLINK("x")', 40) === '\'=HYPERLINK("x")' && sandbox.clean('Asha', 40) === 'Asha', 'names that look like formulas are stored as plain text');

console.log(failed ? `\n${failed} test(s) failed` : '\nAll tests passed');
process.exitCode = failed ? 1 : 0;
