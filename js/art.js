/**
 * Mitti Run pixel art: every character, obstacle, power-up and zone background.
 * There are no image files. Each sprite is a list of text rows, one character per pixel:
 *
 *     '......kkkk......'     '.'  = transparent
 *     '.....kg..gk.....'     'k'  = outline, 'g' = gold, 't' = terracotta ... (see PAL below)
 *
 * sprite(rows, overrides) turns the rows into a small canvas. Every row must be the same width
 * (a warning is printed in the browser console if not). Pass a colour map as the second argument
 * to recolour a sprite: Jhumka is Jhumki's bell redrawn with the BLUE palette.
 *
 * To add or change a sprite: edit its rows, keep the widths equal, and reload the page.
 * The game draws each art pixel as 2x2 game pixels (see S in game.js).
 *
 * Zone backgrounds (village, bazaar, Mumbai, Mood Indigo) are drawn with rectangles into
 * 300 x 75 layers (sky, far, mid, ground) that scroll at different speeds for depth.
 *
 * Exposes window.MR = { PAL, BLUE, sprite, J, TWIN, DD, AS, BB, PL, TW, WS, PU, ZONES, AW, AH, AG }.
 */
(() => {
'use strict';
/* ---------- palette: one letter per colour, used in the sprite grids ---------- */
const PAL = {
  k:'#2b1610', t:'#c4643e', T:'#ea9563', d:'#8a3d22', g:'#e8b64c', y:'#ffd66b',
  w:'#fff8ee', b:'#1a0f0c', p:'#f2899a',
  h:'#2a1a14', s:'#c98a5e', r:'#d6283c', v:'#b4306a',
  P:'#e6edf3', Q:'#b5c3d1', R:'#7d8da1', c:'#e23d3d',
  n:'#2f6fd6', L:'#a8e0ec', M:'#5aa9c2',
  F:'#e0479e', G:'#a52f72',
  Y:'#f2c230', O:'#e0662a', D:'#5a3418',
  N:'#1d3fa8', e:'#5fb0ff', K:'#0d0d14', H:'#ec5f8e'
};
const BLUE = { t:'#3d6fc0', T:'#7fb0ea', d:'#26508f' };

function sprite(rows, over) {
  const w = rows[0].length, h = rows.length;
  rows.forEach((r, i) => { if (r.length !== w) console.warn('sprite row width', i, r); });
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const ch = rows[j][i]; if (ch === '.') continue;
    x.fillStyle = (over && over[ch]) || PAL[ch] || '#f0f'; x.fillRect(i, j, 1, 1);
  }
  return cv;
}

/* ---------- Jhumki ---------- */
const BELL = [
  '......kkkk......',
  '.....kg..gk.....',
  '.....kg..gk.....',
  '......kggk......',
  '.......kk.......',
  '......kddk......',
  '.....kTttdk.....',
  '....kTTtttdk....',
  '...kTTttttddk...',
  '..kTtttwwtwwdk..',
  '..kTtttwbtwbdk..',
  '.kTtttpttkttpdk.',
  '.kTtttttttttddk.',
  'kggggggggggggggk'
];
const FR_A = '..y.y.y.y.y.y...', FR_B = '.y.y.y.y.y.y.y..';
const LEGS = {
  a: ['......k..k......', '.....k....k.....', '....kk....kk....'],
  b: ['......k..k......', '......k..k......', '.....kk..kk.....'],
  j: ['.....kk..kk.....', '................', '................']
};
function jhumkiRows(legs, fr, duck, hit) {
  let bell = BELL.slice();
  if (hit) { bell[9] = '..kTtttbwtbwdk..'; bell[10] = '..kTtttwbtwbdk..'; bell[11] = '.kTtttpkkkttpdk.'; }
  if (duck) bell = ['kgk.............'.slice(0,16)].concat(bell.slice(6));
  return bell.concat([fr], LEGS[legs]);
}
const J = {
  runA: sprite(jhumkiRows('a', FR_A)),
  runB: sprite(jhumkiRows('b', FR_B)),
  jump: sprite(jhumkiRows('j', FR_A)),
  duckA: sprite(jhumkiRows('a', FR_A, true)),
  duckB: sprite(jhumkiRows('b', FR_B, true)),
  hit: sprite(jhumkiRows('j', FR_B, false, true))
};
const TWIN = {
  a: sprite(BELL.concat([FR_A]), BLUE),
  b: sprite(BELL.concat([FR_B]), BLUE)
};

/* ---------- Kala Didi ---------- */
const DIDI = [
  '.......kk.......',
  '......khhk......',
  '.....khhhhk.....',
  '....khhhhhhk....',
  '...khhhhhhhhk...',
  '...khsssrsshk...',
  '...khsbssbshk...',
  '...khsskksshk...',
  '....khsssshk....',
  '....gksssskg....',
  '....vvvssvvv....',
  '...vvvvvvvvvv...',
  '..svkkkkkkkkvs..',
  '..svkTTttttkvs..',
  '..vkTTtttttdkv..',
  '..vktTttttddkv..',
  '..vvkttttddkvv..',
  '..vvvkkkkkkvvv..',
  '..vvvvvvvvvvvv..',
  '..vvvvvvvvvvvv..',
  '.vvvvvvvvvvvvvv.',
  '.gggggggggggggg.',
  '...kk......kk...'
];
const didiBlink = DIDI.slice(); didiBlink[6] = '...khsssssshk...';
const didiShine = DIDI.slice(); didiShine[9] = DIDI[9].replace(/g/g, 'y');
const DD = { a: sprite(DIDI), blink: sprite(didiBlink), shine: sprite(didiShine) };

/* ---------- Captain Plastic ---------- */
const ASUR = [
  '...kk..............kk...',
  '..k..k............k..k..',
  '..k..k............k..k..',
  '..kPPk............kPPk..',
  '..kPPPkkkkkkkkkkkkPPPk..',
  '.kPPPPPPPPPPPPPPPPPPPPk.',
  '.kPQQPPPPPPPPPPPPPPQQPk.',
  '.kPPkkkPPPPPPPPPPkkkPPk.',
  '.kPkccckPPPPPPPPkccckPk.',
  '.kPkcwckPPPPPPPPkcwckPk.',
  '.kPPkkkPPPPPPPPPPkkkPPk.',
  '.kQPPPPPPPPPPPPPPPPPPQk.',
  '.kQPPkkkkkkkkkkkkkkPPQk.',
  '.kQPPkwkwkwkwkwkwkkPPQk.',
  '.kQQPPkkkkkkkkkkkkPPQQk.',
  '.kRQQPPPPPPPPPPPPPPQQRk.',
  '..kRQQPPPPPPPPPPPPPQQRk..'.slice(0,24),
  '..kRRQQPPPPPPPPPPQQRRk..',
  '...kRkRRkRRkRRkRRkRRk...',
  '....k..k..k..k..k..k....'
];
ASUR[16] = '..kRQQPPPPPPPPPPPPQQRk..';
const asurB = ASUR.slice();
asurB[12] = '.kQPPkwkwkwkwkwkwkkPPQk.';
asurB[13] = '.kQPPkkkkkkkkkkkkkkPPQk.';
const AS = { a: sprite(ASUR), b: sprite(asurB) };

/* ---------- Bottle Bros ---------- */
const BOT = [
  '..kkkk..',
  '..knnk..',
  '..kkkk..',
  '..kLLk..',
  '.kLLLLk.',
  'kLkLLkMk',
  'kLbLLbMk',
  'kLLkkLMk',
  'kcccccck',
  'kcwwwwck',
  'kcccccck',
  'kLLLLLMk',
  'kLwLLLMk',
  'kLLLLLMk',
  '.kkkkkk.'
];
const BB = { a: sprite(BOT.concat(['..k..k..'])), b: sprite(BOT.concat(['.k....k.'])) };

/* ---------- Polly Polythene ---------- */
const POL = [
  '..kk........kk..',
  '.k..k......k..k.',
  '.k..k......k..k.',
  '.kPPkkkkkkkkPPk.',
  'kPPPPPPPPPPPPPPk',
  'kPPkkPPPPPkkPPPk',
  'kPPbbPPPPPbbPPPk',
  'kPQPPkPPPPkPPQPk',
  'kPQPPPkkkkPPPQPk',
  'kQQPPPPPPPPPPQQk',
  '.kRQPPPPPPPPQRk.',
  '..kkRk.kkk.kRkk.'
];
const polB = POL.slice();
polB[0] = '................'; polB[1] = '.kk..........kk.'; polB[2] = 'k..k........k..k';
polB[11] = '.kkRk.kkk.kRkk..';
const PL = { a: sprite(POL), b: sprite(polB) };

/* ---------- Fast-Fashion Tower ---------- */
function bag(face) {
  return [
    '....kkkk....',
    '...k....k...',
    'kkkkkkkkkkkk',
    face ? 'kFwbFFFFbFGk' : 'kFwFFFFFFFGk',
    face ? 'kFwFkkkkFFGk' : 'kFwFFggFFFGk',
    'kFFFFggFFFGk',
    'kFFFFFFFFFGk',
    'kkkkkkkkkkkk'
  ];
}
function towerSprite() {
  const top = sprite(bag(true), { F:'#e0479e', G:'#a52f72' });
  const mid = sprite(bag(false), { F:'#3a3a4e', G:'#24242f', g:'#e8b64c' });
  const bot = sprite(bag(false), { F:'#9bd34a', G:'#5f9a26' });
  const cv = document.createElement('canvas'); cv.width = 12; cv.height = 24;
  const x = cv.getContext('2d');
  x.drawImage(top, 0, 0); x.drawImage(mid, 0, 8); x.drawImage(bot, 0, 16);
  return cv;
}
const TW = towerSprite();

/* ---------- Wrapper Wasp ---------- */
const WSP = [
  '..ww..ww..',
  'kYkYkYkYkY',
  'kYYYYYYYYk',
  'kYbYYYYbYk',
  'kOOOOOOOOk',
  'kYYkkkkYYk',
  'kYYYYYYYYk',
  'kYkYkYkYkY'
];
const wspB = WSP.slice(); wspB[0] = '.ww....ww.';
const WS = { a: sprite(WSP), b: sprite(wspB) };

/* ---------- Power-ups ---------- */
const PU = {
  bead: sprite([
    '.kkkk.',
    'kTTtdk',
    'kTkkdk',
    'kTkkdk',
    'ktttdk',
    '.kkkk.'
  ]),
  sunflower: sprite([
    '....yy....',
    '..y.yy.y..',
    '...yyyy...',
    '.yyDDDDyy.',
    'yyyDDDDyyy',
    'yyyDDDDyyy',
    '.yyDDDDyy.',
    '...yyyy...',
    '..y.yy.y..',
    '....yy....'
  ]),
  nazar: sprite([
    '...kkkk...',
    '.kkNNNNkk.',
    '.kNwwwwNk.',
    'kNwLLLLwNk',
    'kNwLKKLwNk',
    'kNwLKKLwNk',
    'kNwLLLLwNk',
    '.kNwwwwNk.',
    '.kkNNNNkk.',
    '...kkkk...'
  ], { L:'#5fb0ff' }),
  heart: sprite([
    '.kk...kk.',
    'kHHk.kHHk',
    'kHHHkHHHk',
    'kHHHwHHHk',
    'kHHwywHHk',
    '.kHHwHHk.',
    '..kHHHk..',
    '...kHk...',
    '....k....'
  ])
};

/* ---------- seeded random ---------- */
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/* ---------- zone backgrounds (art-pixel space 300 x 75; ground at 65) ---------- */
const AW = 300, AH = 75, AG = 65;
function layer(fn) { const c = document.createElement('canvas'); c.width = AW; c.height = AH; const x = c.getContext('2d'); fn(x); return c; }
function rect(x, c, a, b, w, h) { x.fillStyle = c; x.fillRect(a, b, w, h); }

function skyGrad(x, stops) {
  const band = Math.ceil(AG / stops.length);
  stops.forEach((c, i) => rect(x, c, 0, i * band, AW, band + 1));
}

const ZONES = [
  { name: 'Village', start: 0,
    sky: x => { skyGrad(x, ['#fbe6bf','#f9dcb0','#f7cfa0','#f4c190','#f1b384']); rect(x,'#fff1c8',236,10,10,10); rect(x,'#fff1c8',234,12,14,6); },
    far: x => { const r = rng(3);
      for (let i = 0; i < AW; i += 1) { const hgt = 10 + Math.round(5 * Math.sin(i / 23) + 3 * Math.sin(i / 9)); rect(x,'#d9a173',i,AG-hgt,1,hgt); }
      for (let i = 6; i < AW; i += 22 + Math.floor(r()*14)) { rect(x,'#5d4128',i+3,AG-26,2,14); rect(x,'#7c8f4a',i,AG-34,8,6); rect(x,'#7c8f4a',i+1,AG-37,6,3); rect(x,'#91a556',i+1,AG-33,3,2); }
    },
    mid: x => { const r = rng(9);
      for (let i = 10; i < AW; i += 60 + Math.floor(r()*30)) {
        const w = 26, top = AG - 18;
        rect(x,'#c47a43',i,top,w,18); rect(x,'#a9632f',i,top,w,2);
        rect(x,'#5a3418',i+11,top+8,5,10);
        for (let k = 0; k < 12; k++) rect(x,'#8a5a2b',i-3+k,top-1-k,w+6-2*k,1);
        rect(x,'#6d4520',i+2,top-4,w-4,1);
        for (let z = 0; z < 7; z++) { rect(x,'#f3e6cf',i+2+z*1.5|0,top+4+(z%2),1,1); rect(x,'#f3e6cf',i+18+z,top+5+(z%2),1,1); }
        rect(x,'#f3e6cf',i+3,top+12,4,1); rect(x,'#f3e6cf',i+20,top+12,4,1);
      }
    },
    ground: { top:'#7a4423', fill:'#b8713f', dot:'#9a5a31' } },
  { name: 'Haat Bazaar', start: 100,
    sky: x => skyGrad(x, ['#6b3a7a','#9a4a7c','#c4567a','#e5726f','#ffa979']),
    far: x => { const r = rng(5);
      for (let i = 0; i < AW; i += 18 + Math.floor(r()*10)) { const hgt = 18 + Math.floor(r()*18); rect(x,'#7a3e6e',i,AG-hgt,16,hgt); rect(x,'#8f4f80',i+5,AG-hgt+4,6,6); rect(x,'#ffc46b',i+7,AG-hgt+6,2,3); }
    },
    mid: x => { const r = rng(11);
      const cols = [['#e63946','#fff1e0'],['#ffb703','#2a9d8f'],['#8338ec','#ffbe0b'],['#2a9d8f','#fff1e0']];
      for (let i = 4; i < AW; i += 48 + Math.floor(r()*16)) {
        const cc = cols[Math.floor(r()*cols.length)];
        rect(x,'#4a2a1a',i,AG-26,2,26); rect(x,'#4a2a1a',i+32,AG-26,2,26);
        for (let s = 0; s < 34; s += 4) { rect(x,cc[0],i+s,AG-30,2,6); rect(x,cc[1],i+s+2,AG-30,2,6); }
        for (let s = 0; s < 34; s += 4) rect(x,cc[0],i+s,AG-24,2,1);
        rect(x,'#8a5a3c',i,AG-10,34,10); rect(x,'#6a4028',i,AG-10,34,1);
        for (let s = 3; s < 32; s += 4) rect(x, ['#ffd66b','#e0824f','#7fd36b','#ec5f8e'][s%4], i+s, AG-12, 2, 2);
      }
      for (let i = 0; i < AW; i += 1) { const yy = 6 + Math.round(3 * Math.sin(i / 15)); rect(x,'#3d2030',i,yy,1,1); if (i % 25 === 12) { rect(x,'#ffd66b',i-1,yy+1,3,4); rect(x,'#ff9f43',i,yy+2,1,2); } }
    },
    ground: { top:'#5e3a28', fill:'#8c5a3c', dot:'#7a4a30' } },
  { name: 'Mumbai Night', start: 200,
    sky: x => { skyGrad(x, ['#0f1236','#141640','#1b1d50','#24215e','#2b2466']); const r = rng(21);
      for (let i = 0; i < 40; i++) rect(x,'#f4ecdc',Math.floor(r()*AW),Math.floor(r()*40),1,1);
      rect(x,'#fff3cf',40,8,8,8); rect(x,'#0f1236',44,7,6,7);
    },
    far: x => { const r = rng(7);
      for (let i = 0; i < AW; i += 9 + Math.floor(r()*8)) { const hgt = 16 + Math.floor(r()*30); const w = 8 + Math.floor(r()*6);
        rect(x,'#232457',i,AG-hgt,w,hgt);
        for (let wy = AG-hgt+3; wy < AG-4; wy += 4) for (let wx = i+2; wx < i+w-1; wx += 3) if (r() < .35) rect(x,'#ffd66b',wx,wy,1,2);
      }
    },
    mid: x => {
      rect(x,'#1d2a5e',0,AG-6,AW,6);
      for (let i = 0; i < AW; i += 7) rect(x,'#3a4f9a',i,AG-4,3,1);
      [60, 210].forEach(px => {
        rect(x,'#7a80c8',px,AG-42,3,36); rect(x,'#7a80c8',px-1,AG-44,5,2);
        for (let k = 1; k <= 8; k++) { for (let t = 0; t < k*4; t++) { rect(x,'#5a5fa0',px+1+t,AG-42+t/(k*4)*(26+k)|0,1,1); rect(x,'#5a5fa0',px+1-t,AG-42+t/(k*4)*(26+k)|0,1,1); } }
      });
      rect(x,'#9aa0e0',0,AG-14,AW,2);
    },
    ground: { top:'#1e1838', fill:'#3a2f5a', dot:'#4a3f6a', diyas: true } },
  { name: 'Mood Indigo', start: 300,
    sky: x => { skyGrad(x, ['#120c33','#1a1140','#231651','#2e1a63','#3b1d73']);
      x.globalAlpha = .13; x.fillStyle = '#fff3cf';
      [[50,'#ffffff'],[150,'#fff3cf'],[250,'#ffffff']].forEach(([px]) => { x.beginPath(); x.moveTo(px,4); x.lineTo(px-26,AG); x.lineTo(px+26,AG); x.closePath(); x.fill(); });
      x.globalAlpha = 1;
      rect(x,'#8f86c9',0,4,AW,2); for (let i = 0; i < AW; i += 6) { rect(x,'#8f86c9',i,6,1,4); rect(x,'#8f86c9',i+3,8,1,2); } rect(x,'#8f86c9',0,10,AW,1);
      [50,150,250].forEach(px => { rect(x,'#2b1f4a',px-3,11,6,4); rect(x,'#fff3cf',px-2,14,4,1); });
    },
    far: x => { const r = rng(13);
      for (let i = 0; i < AW; i += 4) { const hy = AG - 10 - Math.floor(r()*4); rect(x,'#2a1a5c',i,hy,4,AG-hy); rect(x,'#2a1a5c',i+1,hy-3,2,3); }
    },
    mid: x => { const r = rng(17);
      for (let i = 0; i < AW; i += 6) { const hy = AG - 5 - Math.floor(r()*3);
        rect(x,'#120b2e',i,hy,6,AG-hy); rect(x,'#120b2e',i+1,hy-4,4,4);
        if (r() < .3) { rect(x,'#120b2e',i+4,hy-9,1,6); if (r() < .6) rect(x,'#bfe8ff',i+4,hy-11,1,2); }
      }
      const cols = ['#ffd66b','#ec5f8e','#5fb0ff','#7fd36b'];
      for (let i = 0; i < 60; i++) rect(x,cols[i%4],Math.floor(r()*AW),12+Math.floor(r()*30),1,1);
    },
    ground: { top:'#4b3a86', fill:'#2c2050', dot:'#3a2d66' } }
];
ZONES.forEach(z => {
  z.skyC = layer(z.sky); z.farC = layer(z.far); z.midC = layer(z.mid);
  z.gndC = layer(x => {
    const g = z.ground, r = rng(31);
    rect(x,g.fill,0,AG,AW,AH-AG); rect(x,g.top,0,AG,AW,1);
    for (let i = 0; i < 90; i++) rect(x,g.dot,Math.floor(r()*AW),AG+2+Math.floor(r()*8),1+Math.floor(r()*2),1);
    if (g.diyas) for (let i = 8; i < AW; i += 37) { rect(x,'#c4643e',i,AG+1,4,2); rect(x,'#8a3d22',i+1,AG+3,2,1); rect(x,'#ffb84d',i+1,AG-1,2,2); rect(x,'#fff1b0',i+1,AG-2,1,1); }
  });
});

window.MR = Object.assign(window.MR || {}, { PAL, BLUE, sprite, J, TWIN, DD, AS, BB, PL, TW, WS, PU, ZONES, AW, AH, AG });
})();
