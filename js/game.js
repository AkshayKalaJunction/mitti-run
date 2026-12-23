/**
 * Mitti Run game engine.
 * Same physics model as Chrome's offline Dino game (60 fps frame units, gravity, jump velocity,
 * speed that creeps up over time) but at a calmer pace, and jump is the only control.
 *
 * Usage (see app.js):
 *   const game = MR.createGame(canvas, { onHud, onMessage, onEnd }, { winScore: 500 });
 *   game.press();    // tap / Space: start the run, or jump
 *   game.release();  // let go: a short tap gives a lower jump
 *   game.reset();    // ready for the next run
 *   game.destroy();  // stop the loop and listeners
 * Pass { auto: true } for the home-page demo: it plays itself and never ends.
 *
 * Statuses: ready -> running -> over (crashed) or cutscene -> won (victory animation finished).
 * Scoring: 0.025 points per pixel travelled + 10 per bead. Zones change at 150 / 300 / 450.
 */
(() => {
'use strict';
const { J, TWIN, AS, BB, PL, TW, WS, PU, ZONES, AW, AH } = window.MR;

const H = 150, GROUND = 130, S = 2;   // logical pixels; one art pixel = 2 logical pixels
const PX = 50, PW = 16 * S;
// Tuning. Dino uses SPEED 6, MAX_SPEED 12, ACCEL .001; ours is slower so more players reach the win score.
//   GRAVITY / JUMP_V  pull and lift per frame        DROP_V    speed cap when jump is released early
//   MIN_JUMP          pixels before a jump can be cut short
//   SPEED / MAX_SPEED / ACCEL  pixels per frame, start, cap and increase per frame
//   GAP               spacing between obstacles (higher = more room)   SCORE  points per pixel run
const CFG = { GRAVITY: .6, JUMP_V: -10, DROP_V: -5, MIN_JUMP: 30, SPEED: 4.5, MAX_SPEED: 9.5, ACCEL: .0005, GAP: .6, SCORE: .025 };
const LINES = ['Shabaash, Jhumki!', 'Keep going!', 'Mind the bags in the sky!', 'Jhumka is getting closer!', 'Clay beats plastic!', 'Almost there!'];
const FONT = '"Courier New", Courier, monospace';

// Victory scene timeline in milliseconds
const CS = { stop: 1200, run: 1800, jump: 2400, bounce: 3000, fall: 3400, pop: 3800, open: 4500, meet: 5500, end: 5700 };
const clamp01 = k => Math.max(0, Math.min(1, k));
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const ease = k => k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
const lerp = (a, b, k) => a + (b - a) * k;

function hits(a, b) { return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y; }
function pick(list) { const tot = list.reduce((a, b) => a + b[1], 0); let r = Math.random() * tot; for (const [k, w] of list) { if ((r -= w) <= 0) return k; } return list[0][0]; }

function createGame(canvas, hooks = {}, opts = {}) {
  const auto = !!opts.auto;
  const winScore = opts.winScore || 500;
  const cx = canvas.getContext('2d');
  // Phones see a shorter stretch of track (400 instead of 600), so everything draws bigger. Speed is unchanged.
  const W = (canvas.getBoundingClientRect().width || 900) < 700 ? 400 : 600;
  canvas.style.aspectRatio = W + ' / ' + H;
  let K = 1, st, alive = true, last = performance.now(), raf = 0;
  let readyText = opts.readyText || 'Tap or press Space to start';

  function fit() {
    const css = canvas.getBoundingClientRect().width || 900;
    K = Math.max(1, Math.round(css * (window.devicePixelRatio || 1) / W));
    canvas.width = W * K; canvas.height = H * K;
  }
  fit();
  const onResize = () => fit();
  window.addEventListener('resize', onResize);

  function reset() {
    st = {
      status: auto ? 'running' : 'ready', paused: false,
      zone: 0, prevZone: 0, fade: 0,
      speed: CFG.SPEED, dist: 0, beads: 0, t: 0, scroll: 0,
      p: { y: GROUND, vy: 0, jumping: false, reachedMin: false, shield: 0, lives: 1 },
      obs: [], items: [], parts: [], nextGap: 260, lastMile: 0, ended: false, cs: null
    };
    hud();
  }
  const score = () => Math.floor(st.dist * CFG.SCORE) + st.beads * 10;
  const say = t => hooks.onMessage && hooks.onMessage(t);
  const hud = () => hooks.onHud && hooks.onHud({ score: score(), beads: st.beads, lives: st.p.lives });

  function pBox() { return { x: PX + 4, y: st.p.y - 18 * S + 2, w: PW - 8, h: 18 * S - 4 }; }

  function spawn() {
    const list = [['bottle', 1]];
    if (st.zone >= 1) list.push(['polly', .5], ['tower', .4]);
    if (st.zone >= 2) list.push(['wasp', .4]);
    const kind = pick(list);
    const o = { kind, x: W + 10, f: 0 };
    if (kind === 'bottle') { o.n = 1 + Math.floor(Math.random() * Math.min(3, 1 + st.speed / 4)); o.w = o.n * 8 * S + (o.n - 1) * 2; o.h = 16 * S; o.y = GROUND - o.h; }
    if (kind === 'tower') { o.w = 12 * S; o.h = 24 * S; o.y = GROUND - o.h; }
    if (kind === 'polly') { o.w = 16 * S; o.h = 12 * S; o.base = 30 + Math.random() * 8; o.y = o.base; }
    if (kind === 'wasp') { o.w = 10 * S; o.h = 8 * S; o.base = 34 + Math.random() * 10; o.y = o.base; }
    st.obs.push(o);
    const minGap = Math.round(o.w * st.speed + 120 * CFG.GAP);
    st.nextGap = minGap + Math.random() * minGap * 1.5 + (kind === 'wasp' || kind === 'polly' ? 160 : 0);
    if (Math.random() < .55) {
      const r = Math.random();
      const type = r < .06 ? 'sunflower' : r < .1 ? 'nazar' : r < .13 ? 'heart' : 'bead';
      st.items.push({ type, x: W + 10 + o.w + st.nextGap / 2, y: Math.random() < .5 ? GROUND - 70 : GROUND - 22,
        w: type === 'bead' ? 12 : type === 'heart' ? 18 : 20, h: type === 'bead' ? 12 : 20, t: Math.random() * 6 });
    }
  }

  function doJump() { const p = st.p; if (!p.jumping) { p.jumping = true; p.vy = CFG.JUMP_V; p.reachedMin = false; } }
  function burst(x, y, col, n) { for (let i = 0; i < n; i++) st.parts.push({ x, y, vx: (Math.random() - .5) * 4, vy: -Math.random() * 3 - .5, life: 30 + Math.random() * 20, col }); }

  function end(won) {
    if (st.ended) return;
    st.ended = true; st.status = won ? 'won' : 'over';
    try { if (!won && navigator.vibrate) navigator.vibrate(60); } catch (e) {}
    hud();
    hooks.onEnd && hooks.onEnd({ score: score(), beads: st.beads, won });
  }

  function startCutscene() {
    st.status = 'cutscene';
    st.obs.forEach(o => { if (o.x < W) burst(o.x + o.w / 2, o.y + o.h / 2, '#e6edf3', 8); });
    st.obs = []; st.items = [];
    st.p.jumping = false; st.p.y = GROUND; st.p.shield = 0;
    st.cs = { t: 0, sx: W - 130, sy: 6 + Math.sin(st.t / 25) * 3, bx: W - 170, by: 24, done: {} };
    say('Captain Plastic is cornered! Get him, Jhumki!');
  }

  // Where everything is at time t of the victory scene.
  function scene() {
    const c = st.cs, t = c.t;
    const k0 = ease(seg(t, 0, CS.stop));
    let bossX = lerp(c.sx, c.bx, k0), bossY = lerp(c.sy, c.by, k0), bossS = 1, shake = 0;
    if (t >= CS.jump && t < CS.bounce) shake = Math.sin(t / 18) * 3 * (1 - seg(t, CS.jump, CS.bounce));
    if (t >= CS.bounce) { const k = seg(t, CS.bounce, CS.pop); shake = Math.sin(t / 14) * 4 * (1 - k); bossS = 1 - ease(k); bossY = c.by - 30 * k; }
    const cageH = 36, hangY = bossY + 48;
    let cageX = bossX + 8, cageY = hangY;
    if (t >= CS.bounce) { const k = seg(t, CS.bounce, CS.fall); cageX = c.bx + 8; cageY = lerp(c.by + 48, GROUND - cageH - 2, k * k); }
    const open = ease(seg(t, CS.pop, CS.open));
    const landX = c.bx - 70;
    const twinHome = cageX + 8;
    const mx = (landX + twinHome + PW) / 2;
    let jx = PX, jy = GROUND, jPose = 'run', tx = twinHome, ty = cageY + 4;
    if (t < CS.stop) { jx = PX; }
    else if (t < CS.run) { jx = lerp(PX, landX, ease(seg(t, CS.stop, CS.run))); }
    else if (t < CS.jump) { const k = seg(t, CS.run, CS.jump); jx = lerp(landX, c.bx + 8, k); jy = lerp(GROUND, c.by + 2, k) - Math.sin(k * Math.PI) * 40; jPose = 'jump'; }
    else if (t < CS.bounce) { const k = seg(t, CS.jump, CS.bounce); jx = lerp(c.bx + 8, landX, k); jy = lerp(c.by + 2, GROUND, k) - Math.sin(k * Math.PI) * 12; jPose = 'jump'; }
    else if (t < CS.open) { jx = landX; jPose = 'stand'; }
    else {
      const k = ease(seg(t, CS.open, CS.meet));
      const hop = Math.abs(Math.sin(seg(t, CS.open, CS.meet + 1200) * Math.PI * 4)) * 10;
      jx = lerp(landX, mx - PW + 2, k); jy = GROUND - hop; jPose = k < 1 ? 'run' : 'stand';
      tx = lerp(twinHome, mx - 2, k); ty = lerp(cageY + 4, GROUND - 30, k) - hop;
    }
    return { bossX, bossY, bossS, shake, cageX, cageY, open, jx, jy, jPose, tx, ty, showBoss: bossS > .02, onString: t < CS.bounce };
  }

  function updateScene(frames, dtms) {
    const c = st.cs;
    c.t += dtms;
    st.scroll += st.speed * (1 - seg(c.t, 0, CS.stop)) * frames;
    const once = (key, at, fn) => { if (c.t >= at && !c.done[key]) { c.done[key] = true; fn(); } };
    once('stomp', CS.jump, () => { burst(c.bx + 24, c.by + 4, '#e6edf3', 18); burst(c.bx + 24, c.by + 4, '#ffd66b', 10); say('Bonk!'); try { navigator.vibrate && navigator.vibrate(40); } catch (e) {} });
    once('pop', CS.pop - 250, () => { burst(c.bx + 24, c.by, '#e6edf3', 40); burst(c.bx + 24, c.by, '#b5c3d1', 20); say('Pop! Captain Plastic is gone.'); });
    once('land', CS.fall, () => burst(c.bx + 32, GROUND - 2, '#c9a27a', 14));
    once('open', CS.open - 300, () => say('The cage is open!'));
    once('meet', CS.meet, () => {
      const m = scene(); const hx = (m.jx + m.tx + PW) / 2;
      burst(hx, GROUND - 40, '#ec5f8e', 26); burst(hx, GROUND - 40, '#ffd66b', 30);
      say('Together again! Jhumki and Jhumka are a pair once more.');
    });
    once('end', CS.end, () => end(true));
  }

  function update(frames, dtms) {
    st.t += frames;
    if (st.status === 'cutscene') {
      updateScene(frames, dtms);
      st.parts.forEach(q => { q.x += q.vx * frames; q.y += q.vy * frames; q.vy += .15 * frames; q.life -= frames; });
      st.parts = st.parts.filter(q => q.life > 0);
      return;
    }
    if (st.status !== 'running' || st.paused) { st.parts.forEach(q => { q.x += q.vx * frames; q.y += q.vy * frames; q.vy += .15 * frames; q.life -= frames; }); st.parts = st.parts.filter(q => q.life > 0); return; }
    const p = st.p;
    if (st.speed < CFG.MAX_SPEED) st.speed += CFG.ACCEL * frames;
    const dx = st.speed * frames;
    st.dist += dx; st.scroll += dx;

    let sc = score();
    if (auto && sc > 360) { st.dist = 0; st.beads = 0; st.speed = CFG.SPEED; st.lastMile = 0; sc = 0; }
    let z = 0; ZONES.forEach((zz, i) => { if (sc >= zz.start) z = i; });
    if (z !== st.zone) { st.prevZone = st.zone; st.zone = z; st.fade = 1; }
    if (st.fade > 0) st.fade = Math.max(0, st.fade - dtms / 900);

    if (!auto && sc >= winScore) { startCutscene(); return; }
    const mile = Math.floor(sc / 50);
    if (mile > st.lastMile) { st.lastMile = mile; if (!auto) say('Kala Didi: ' + LINES[(mile - 1) % LINES.length] + '  (' + mile * 50 + ')'); }

    if (auto) {
      const ahead = st.obs.find(o => o.x + o.w > PX);
      if (ahead && (ahead.kind === 'bottle' || ahead.kind === 'tower')) {
        const gap = ahead.x - (PX + PW);
        if (gap < st.speed * 9 + (ahead.kind === 'tower' ? 8 : 0) && gap > -4) doJump();
      }
    }

    if (p.jumping) {
      p.y += Math.round(p.vy * frames);
      p.vy += CFG.GRAVITY * frames;
      if (p.y < GROUND - CFG.MIN_JUMP) p.reachedMin = true;
      if (p.y >= GROUND) { p.y = GROUND; p.jumping = false; p.vy = 0; }
    }
    if (p.shield > 0) p.shield -= dtms;

    st.obs.forEach(o => {
      o.x -= dx; o.f += frames;
      if (o.kind === 'wasp') o.y = o.base + Math.sin(o.f / 8) * 6;
      if (o.kind === 'polly') o.y = o.base + Math.sin(o.f / 10) * 3;
    });
    st.obs = st.obs.filter(o => o.x + o.w > -20);
    const lastO = st.obs[st.obs.length - 1];
    if (!lastO || lastO.x + lastO.w + st.nextGap < W) spawn();

    st.items.forEach(it => { it.x -= dx; it.t += frames / 12; });
    const box = pBox();
    st.items = st.items.filter(it => {
      if (it.x + it.w < -10) return false;
      const ib = { x: it.x, y: it.y + Math.sin(it.t) * 3, w: it.w, h: it.h };
      if (!hits(box, ib)) return true;
      if (it.type === 'bead') { st.beads++; burst(it.x + 6, ib.y + 6, '#ea9563', 8); }
      if (it.type === 'sunflower') { p.shield = 5000; burst(it.x + 10, ib.y + 10, '#ffd66b', 16); if (!auto) say('Sunflower Shield! 5 seconds of safety.'); }
      if (it.type === 'nazar') { st.obs.forEach(o => { if (o.x < W) burst(o.x + o.w / 2, o.y + o.h / 2, '#5fb0ff', 14); }); st.obs = st.obs.filter(o => o.x >= W); if (!auto) say('Evil Eye! The path is cleared.'); }
      if (it.type === 'heart') { p.lives = Math.min(3, p.lives + 1); burst(it.x + 9, ib.y + 9, '#ec5f8e', 12); if (!auto) say('Daisy Heart! You can take one more hit.'); }
      return false;
    });

    if (!auto && p.shield <= 0) {
      for (const o of st.obs) {
        if (!hits(box, { x: o.x + 3, y: o.y + 3, w: o.w - 6, h: o.h - 6 })) continue;
        burst(o.x + o.w / 2, o.y + o.h / 2, '#e6edf3', 12);
        st.obs = st.obs.filter(q => q !== o);
        if (--p.lives <= 0) { say('Captain Plastic got you at ' + score() + '.'); end(false); }
        else { p.shield = 1200; say('Ouch! You lost a heart.'); }
        break;
      }
    }

    st.parts.forEach(q => { q.x += q.vx * frames; q.y += q.vy * frames; q.vy += .15 * frames; q.life -= frames; });
    st.parts = st.parts.filter(q => q.life > 0);
    hud();
  }

  function spr(img, x, y, s) { cx.drawImage(img, Math.round(x), Math.round(y), img.width * (s || S), img.height * (s || S)); }
  function tiled(img, mul, alpha) {
    const w = AW * S, off = -((st.scroll * mul) % w);
    cx.globalAlpha = alpha; cx.drawImage(img, off, 0, w, AH * S); cx.drawImage(img, off + w, 0, w, AH * S); cx.globalAlpha = 1;
  }
  function zone(z, alpha) {
    cx.globalAlpha = alpha; cx.drawImage(z.skyC, 0, 0, AW * S, AH * S); cx.globalAlpha = 1;
    tiled(z.farC, .15, alpha); tiled(z.midC, .45, alpha); tiled(z.gndC, 1, alpha);
  }
  function drawCage(x, y, open) {
    if (open >= 1) return;
    const lift = open * 40;
    cx.fillStyle = '#9aa0b8';
    cx.globalAlpha = 1 - open;
    cx.fillRect(x, y - lift, 48, 2);
    for (let i = 0; i <= 48; i += 8) cx.fillRect(x + Math.min(i, 46), y - lift, 2, 36);
    cx.fillRect(x, y + 34, 48, 2);
    cx.globalAlpha = 1;
  }
  function drawScene() {
    const m = scene();
    if (m.showBoss) {
      const w = 48 * m.bossS, h = 40 * m.bossS;
      const bx = m.bossX + 24 - w / 2 + m.shake, by = m.bossY + 20 - h / 2;
      cx.drawImage(Math.floor(st.t / 8) % 2 ? AS.b : AS.a, Math.round(bx), Math.round(by), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
    }
    if (m.onString) { cx.fillStyle = '#2b1610'; cx.fillRect(m.bossX + 23 + m.shake, m.bossY + 40, 2, 8); }
    if (st.cs.t < CS.open + 400) drawCage(m.cageX, m.cageY, m.open);
    spr(Math.floor(st.t / 10) % 2 ? TWIN.a : TWIN.b, m.tx, m.ty);
    if (st.cs.t >= CS.open + 400) drawCage(m.cageX, m.cageY, 1);
    const img = m.jPose === 'jump' ? J.jump : m.jPose === 'stand' ? J.runA : (Math.floor(st.t / 5) % 2 ? J.runA : J.runB);
    spr(img, m.jx, m.jy - img.height * S);
  }
  function strip(txt) {
    cx.fillStyle = 'rgba(255,255,255,.85)'; cx.fillRect(0, 8, W, 36);
    cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#535353';
    cx.font = '700 18px ' + FONT; cx.fillText(txt, W / 2, 27);
    cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
  }

  function banner(lines) {
    cx.fillStyle = 'rgba(255,255,255,.8)'; cx.fillRect(0, 0, W, H);
    cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillStyle = '#535353';
    lines.forEach(([txt, size, y]) => { cx.font = '700 ' + size + 'px ' + FONT; cx.fillText(txt, W / 2, y); });
    cx.textAlign = 'left'; cx.textBaseline = 'alphabetic';
  }

  function draw() {
    cx.setTransform(K, 0, 0, K, 0, 0);
    cx.imageSmoothingEnabled = false;
    zone(ZONES[st.zone], 1);
    if (st.fade > 0) zone(ZONES[st.prevZone], st.fade);

    if (st.cs) {
      drawScene();
      st.parts.forEach(q => { cx.fillStyle = q.col; cx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2); });
      if (st.status === 'won') strip('Y O U   W I N !');
      return;
    }
    const bob = Math.sin(st.t / 25) * 3, ax = W - 130, ay = 6 + bob;
    cx.globalAlpha = .92;
    spr(Math.floor(st.t / 30) % 2 ? AS.b : AS.a, ax, ay);
    cx.fillStyle = '#2b1610'; cx.fillRect(ax + 23, ay + 40, 2, 8);
    const gx = ax + 8, gy = ay + 48;
    spr(Math.floor(st.t / 12) % 2 ? TWIN.a : TWIN.b, gx + 8, gy + 2);
    drawCage(gx, gy, 0);
    cx.globalAlpha = 1;

    st.items.forEach(it => spr(PU[it.type], it.x, it.y + Math.sin(it.t) * 3));
    st.obs.forEach(o => {
      const fr = Math.floor(o.f / 10) % 2;
      if (o.kind === 'bottle') for (let i = 0; i < o.n; i++) spr(fr ^ (i % 2) ? BB.a : BB.b, o.x + i * (8 * S + 2), o.y);
      if (o.kind === 'tower') spr(TW, o.x, o.y);
      if (o.kind === 'polly') spr(fr ? PL.a : PL.b, o.x, o.y);
      if (o.kind === 'wasp') spr(Math.floor(o.f / 5) % 2 ? WS.a : WS.b, o.x, o.y);
    });

    const p = st.p;
    const img = st.status === 'over' ? J.hit : p.jumping ? J.jump : st.status === 'ready' ? J.runA : (Math.floor(st.t / 6) % 2 ? J.runA : J.runB);
    if (p.shield > 0) { cx.globalAlpha = .35 + .15 * Math.sin(st.t / 4); cx.fillStyle = '#ffd66b'; cx.fillRect(PX - 6, p.y - img.height * S - 6, PW + 12, img.height * S + 8); cx.globalAlpha = 1; }
    if (!(p.shield > 0 && p.shield < 1300 && Math.floor(st.t / 4) % 2)) spr(img, PX, p.y - img.height * S);
    st.parts.forEach(q => { cx.fillStyle = q.col; cx.fillRect(Math.round(q.x), Math.round(q.y), 2, 2); });

    if (st.status === 'ready') banner([[readyText, 15, 70]]);
    else if (st.status === 'over') banner([['G A M E   O V E R', 18, 56], ['Score ' + score(), 12, 82]]);
    else if (st.paused) banner([['Paused · tap to carry on', 15, 70]]);
  }

  function loop(now) {
    if (!alive) return;
    const dt = Math.min(50, now - last); last = now;
    update(dt / (1000 / 60), dt);
    draw();
    raf = requestAnimationFrame(loop);
  }
  const onVis = () => { if (document.hidden && st.status === 'running' && !auto) st.paused = true; };
  document.addEventListener('visibilitychange', onVis);

  reset();
  raf = requestAnimationFrame(loop);

  return {
    press() {
      if (st.paused) { st.paused = false; return true; }
      if (st.status === 'ready') { st.status = 'running'; doJump(); return true; }
      if (st.status === 'running') { doJump(); return true; }
      if (st.status === 'cutscene') { if (st.cs.t < CS.open) st.cs.t = CS.open; return true; }
      return false;
    },
    release() { const p = st.p; if (p.jumping && p.reachedMin && p.vy < CFG.DROP_V) p.vy = CFG.DROP_V; },
    reset(text) { if (text) readyText = text; reset(); },
    status: () => st.status,
    destroy() { alive = false; cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); document.removeEventListener('visibilitychange', onVis); }
  };
}

window.MR.createGame = createGame;
})();
