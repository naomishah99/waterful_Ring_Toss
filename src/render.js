// The game's look (Step 9). Moodboard: underwater light shining down through
// the water, a grey 90s bevelled window frame, and liquid-glass pixel buttons.
// The sea is a flat, cartoony seabed with drifting sea flowers whose colours
// follow the real time of day (timeOfDay.js).
//
// Everything is drawn in world units (see view.js), back to front.
import Matter from 'matter-js';
import { WORLD, TANK, CONTROLS_AREA, RING, PEGS } from './config.js';
import { currentHour, paletteAt } from './timeOfDay.js';

export const FONT = "'VT323', ui-monospace, monospace";

const C = {
  frame: '#c3c7cb', // 90s window grey
  light: '#ffffff',
  shadow: '#86898d',
  darkShadow: '#1d1f22',
};

const FLOOR = TANK.y + TANK.height;

// ---------- small helpers ----------

// 90s bevel: light on top/left and dark on bottom/right (raised), or the
// other way round (sunken)
function bevel(ctx, x, y, w, h, raised = true, depth = 2) {
  const tl = raised ? C.light : C.shadow;
  const br = raised ? C.darkShadow : C.light;
  const tl2 = raised ? '#e4e6e8' : C.darkShadow;
  const br2 = raised ? C.shadow : '#e4e6e8';
  ctx.lineWidth = 1;
  const edge = (a, b, i) => {
    ctx.strokeStyle = a;
    ctx.beginPath();
    ctx.moveTo(x + i + 0.5, y + h - i - 0.5);
    ctx.lineTo(x + i + 0.5, y + i + 0.5);
    ctx.lineTo(x + w - i - 0.5, y + i + 0.5);
    ctx.stroke();
    ctx.strokeStyle = b;
    ctx.beginPath();
    ctx.moveTo(x + w - i - 0.5, y + i + 0.5);
    ctx.lineTo(x + w - i - 0.5, y + h - i - 0.5);
    ctx.lineTo(x + i + 0.5, y + h - i - 0.5);
    ctx.stroke();
  };
  edge(tl, br, 0);
  if (depth > 1) edge(tl2, br2, 1);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Mix a hex colour toward black (amount < 0) or white (amount > 0)
const shadeCache = new Map();
function shade(hex, amount) {
  const key = hex + amount;
  if (shadeCache.has(key)) return shadeCache.get(key);
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const mix = (c) => Math.round(c + (target - c) * t);
  const out = `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
  shadeCache.set(key, out);
  return out;
}

// ---------- the scene ----------

function drawFrame(ctx) {
  ctx.fillStyle = C.frame;
  ctx.fillRect(0, 0, WORLD.width, WORLD.height);
  bevel(ctx, 0, 0, WORLD.width, WORLD.height, true);
  // tank sits in a sunken well
  bevel(ctx, TANK.x - 3, TANK.y - 3, TANK.width + 6, TANK.height + 6, false);
}

// Tiny seeded random, so the scenery is laid out the same every time
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cartoon sea scenery, laid out once
const SCENERY = (() => {
  const rand = seeded(7);
  const FLOWER_COLORS = ['#ff8fc8', '#ffd25e', '#8fe8ff', '#c7a2ff', '#a8f07c', '#ffa07a'];
  const flowers = Array.from({ length: 14 }, (_, i) => ({
    x: TANK.x + rand() * TANK.width,
    y: TANK.y + 30 + rand() * 330,
    r: 9 + rand() * 19,
    petals: rand() < 0.5 ? 5 : 6,
    color: FLOWER_COLORS[i % FLOWER_COLORS.length],
    centre: FLOWER_COLORS[(i + 3) % FLOWER_COLORS.length],
    drift: 2 + rand() * 5, // units per second
    spin: (rand() - 0.5) * 0.3,
    phase: rand() * Math.PI * 2,
  }));
  // Rocky towers and coral humps far in the back
  const towers = [
    { x: 40, w: 30, h: 120 },
    { x: 78, w: 22, h: 70 },
    { x: 205, w: 26, h: 95 },
    { x: 300, w: 34, h: 140 },
  ];
  const kelp = Array.from({ length: 7 }, () => ({
    x: TANK.x + 8 + rand() * (TANK.width - 16),
    h: 50 + rand() * 90,
    phase: rand() * Math.PI * 2,
  }));
  const specks = Array.from({ length: 45 }, () => ({
    x: TANK.x + rand() * TANK.width,
    y: FLOOR - 2 - rand() * 18,
    r: 0.6 + rand() * 1.1,
  }));
  const plankton = Array.from({ length: 40 }, () => ({
    x: TANK.x + rand() * TANK.width,
    y: TANK.y + rand() * (TANK.height - 40),
    phase: rand() * Math.PI * 2,
  }));
  return { flowers, towers, kelp, specks, plankton };
})();

const SAND_TOP = FLOOR - 20;
const sandY = (x) => SAND_TOP + Math.sin(x * 0.045) * 3 + Math.sin(x * 0.13 + 1) * 1.5;

function rgba(hexColor, a) {
  const n = parseInt(hexColor.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

function drawFlower(ctx, f, x, y, angle, pal) {
  const alpha = 0.42 + 0.3 * pal.glow;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // petals
  ctx.fillStyle = rgba(f.color, alpha);
  ctx.beginPath();
  for (let i = 0; i < f.petals; i++) {
    const a = (i / f.petals) * Math.PI * 2;
    ctx.moveTo(Math.cos(a) * f.r * 0.55 + f.r * 0.48, Math.sin(a) * f.r * 0.55);
    ctx.arc(Math.cos(a) * f.r * 0.55, Math.sin(a) * f.r * 0.55, f.r * 0.48, 0, Math.PI * 2);
  }
  ctx.fill();
  // light outline (stronger at night, like the flowers glow)
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + 0.45 * pal.glow})`;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // centre
  ctx.fillStyle = rgba(f.centre, alpha + 0.15);
  ctx.beginPath();
  ctx.arc(0, 0, f.r * 0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSea(ctx, t, pal) {
  // Water: colours follow the time of day
  const g = ctx.createLinearGradient(0, TANK.y, 0, FLOOR);
  g.addColorStop(0, pal.top);
  g.addColorStop(0.4, pal.mid);
  g.addColorStop(1, pal.deep);
  ctx.fillStyle = g;
  ctx.fillRect(TANK.x, TANK.y, TANK.width, TANK.height);

  ctx.save();
  ctx.beginPath();
  ctx.rect(TANK.x, TANK.y, TANK.width, TANK.height);
  ctx.clip();

  // Sun or moon glowing through the surface
  const sx = pal.moon ? TANK.x + 80 : TANK.x + TANK.width - 80;
  const glow = ctx.createRadialGradient(sx, TANK.y - 10, 4, sx, TANK.y - 10, 170);
  glow.addColorStop(0, rgba(pal.sun, pal.moon ? 0.45 : 0.55));
  glow.addColorStop(1, rgba(pal.sun, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(TANK.x, TANK.y, TANK.width, 200);

  // Light rays fanning down from the surface
  if (pal.rays > 0.005) {
    for (let i = 0; i < 6; i++) {
      const sway = Math.sin(t * 0.25 + i * 1.7) * 14;
      const x0 = TANK.x + 20 + i * 58 + sway;
      const w0 = 14 + (i % 3) * 8;
      const len = 300 + (i % 2) * 120;
      const rg = ctx.createLinearGradient(0, TANK.y, 0, TANK.y + len);
      rg.addColorStop(0, rgba(pal.ray, pal.rays * (0.8 + 0.3 * Math.sin(t * 0.6 + i * 2.3))));
      rg.addColorStop(1, rgba(pal.ray, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(x0, TANK.y);
      ctx.lineTo(x0 + w0, TANK.y);
      ctx.lineTo(x0 + w0 + 30 + len * 0.12, TANK.y + len);
      ctx.lineTo(x0 - 10 + len * 0.12, TANK.y + len);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Far-off rock towers and kelp, as flat cartoon shapes
  ctx.fillStyle = rgba(pal.far, 0.55);
  for (const tw of SCENERY.towers) {
    const x = TANK.x + tw.x;
    ctx.beginPath();
    ctx.roundRect(x - tw.w / 2, SAND_TOP - tw.h, tw.w, tw.h + 10, [tw.w / 2, tw.w / 2, 0, 0]);
    ctx.roundRect(x - tw.w * 0.8, SAND_TOP - tw.h * 0.45, tw.w * 1.6, tw.h * 0.45 + 10, [tw.w * 0.5, tw.w * 0.5, 0, 0]);
    ctx.fill();
    // holes, like porous rock
    ctx.fillStyle = rgba(pal.deep, 0.35);
    ctx.beginPath();
    ctx.ellipse(x - tw.w * 0.15, SAND_TOP - tw.h * 0.7, tw.w * 0.14, tw.w * 0.2, 0, 0, Math.PI * 2);
    ctx.ellipse(x + tw.w * 0.2, SAND_TOP - tw.h * 0.35, tw.w * 0.1, tw.w * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rgba(pal.far, 0.55);
  }
  ctx.strokeStyle = rgba(pal.far, 0.7);
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  for (const k of SCENERY.kelp) {
    const sway = Math.sin(t * 0.8 + k.phase) * 10;
    ctx.beginPath();
    ctx.moveTo(k.x, SAND_TOP + 4);
    ctx.quadraticCurveTo(k.x - sway, SAND_TOP - k.h * 0.5, k.x + sway, SAND_TOP - k.h);
    ctx.stroke();
  }

  // Sea flowers drifting by (they glow at night)
  for (const f of SCENERY.flowers) {
    const span = TANK.width + f.r * 4;
    const x = TANK.x - f.r * 2 + ((((f.x - TANK.x + f.r * 2 + t * f.drift) % span) + span) % span);
    const y = f.y + Math.sin(t * 0.5 + f.phase) * 4;
    drawFlower(ctx, f, x, y, f.phase + t * f.spin, pal);
  }

  // Glowing plankton at night
  if (pal.glow > 0.05) {
    for (const p of SCENERY.plankton) {
      const a = pal.glow * (0.35 + 0.35 * Math.sin(t * 1.5 + p.phase));
      ctx.fillStyle = `rgba(190, 255, 240, ${a})`;
      ctx.fillRect(p.x + Math.sin(t * 0.3 + p.phase) * 3, p.y, 1.6, 1.6);
    }
  }

  // Shimmering surface
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = TANK.x; x <= TANK.x + TANK.width; x += 6) {
    const y = TANK.y + 5 + Math.sin(x * 0.08 + t * 1.6) * 1.5;
    if (x === TANK.x) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Sandy floor with a wavy top, speckles and light ripples
  ctx.fillStyle = pal.sand;
  ctx.beginPath();
  ctx.moveTo(TANK.x, FLOOR);
  for (let x = TANK.x; x <= TANK.x + TANK.width; x += 4) ctx.lineTo(x, sandY(x));
  ctx.lineTo(TANK.x + TANK.width, FLOOR);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let x = TANK.x; x <= TANK.x + TANK.width; x += 4) {
    if (x === TANK.x) ctx.moveTo(x, sandY(x) + 1);
    else ctx.lineTo(x, sandY(x) + 1);
  }
  ctx.stroke();
  ctx.fillStyle = 'rgba(80, 50, 20, 0.22)';
  for (const s of SCENERY.specks) {
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
  if (pal.rays > 0.005) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${pal.rays * 1.3})`;
    ctx.lineWidth = 1;
    for (let row = 0; row < 2; row++) {
      ctx.beginPath();
      for (let x = TANK.x; x <= TANK.x + TANK.width; x += 5) {
        const y = FLOOR - 5 - row * 7 + Math.sin(x * 0.07 + t * 1.1 + row * 1.9) * 2 + Math.sin(x * 0.19 - t * 0.8 + row) * 1;
        if (x === TANK.x) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  // Night: everything a little darker
  if (pal.glow > 0) {
    ctx.fillStyle = `rgba(5, 10, 40, ${pal.glow * 0.12})`;
    ctx.fillRect(TANK.x, TANK.y, TANK.width, TANK.height);
  }
  ctx.restore();
}

function drawNozzles(ctx, jets) {
  for (const jet of jets) {
    const x = jet.x - 12;
    const y = FLOOR - 7;
    ctx.fillStyle = C.frame;
    ctx.fillRect(x, y, 24, 7);
    bevel(ctx, x, y, 24, 7, true, 1);
    ctx.fillStyle = C.darkShadow;
    for (let i = 0; i < 3; i++) ctx.fillRect(x + 5 + i * 6, y + 2, 3, 3);
  }
}

function drawBubbles(ctx, bubbles) {
  ctx.lineWidth = 0.7;
  for (const b of bubbles) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (b.r > 1.5) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Glossy plastic peg (pearly white) with its stopper
function drawPeg(ctx, peg) {
  const x = peg.x;
  const top = PEGS.tipY;
  const h = PEGS.baseY - PEGS.tipY;
  const w = PEGS.width;
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, '#b9d3df');
  g.addColorStop(0.35, '#ffffff');
  g.addColorStop(1, '#8fb1c2');
  ctx.fillStyle = g;
  roundRect(ctx, x - w / 2, top, w, h + 1, [w / 2, w / 2, 0, 0]);
  ctx.fill();

  const sw = PEGS.stopperWidth;
  const sg = ctx.createLinearGradient(0, PEGS.baseY, 0, PEGS.baseY + PEGS.stopperHeight);
  sg.addColorStop(0, '#ffffff');
  sg.addColorStop(1, '#8fb1c2');
  ctx.fillStyle = sg;
  roundRect(ctx, x - sw / 2, PEGS.baseY, sw, PEGS.stopperHeight, 2);
  ctx.fill();
}

// Ring band seen almost edge-on, drawn in two halves so a peg can go between
function drawRing(ctx, ring, half, t) {
  const color = ring.render.fillStyle;
  const rx = RING.outerRadius - RING.rimRadius;
  const ry = 5;
  const back = half === 'back';
  const a0 = back ? Math.PI : 0;
  const a1 = back ? Math.PI * 2 : Math.PI;

  ctx.save();
  ctx.translate(ring.position.x, ring.position.y);
  ctx.rotate(ring.angle);
  ctx.lineCap = 'round';

  // Scored rings glow softly
  const scored = !!ring.plugin.scoring?.onPeg;
  if (scored && !back) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 + 0.15 * Math.sin(t * 4)})`;
    ctx.lineWidth = RING.rimRadius * 2.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // dark edge, body colour, then a shiny highlight (front half only)
  ctx.strokeStyle = shade(color, -0.45);
  ctx.lineWidth = RING.rimRadius * 1.7;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
  ctx.stroke();

  ctx.strokeStyle = back ? shade(color, -0.2) : color;
  ctx.lineWidth = RING.rimRadius * 1.25;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, a0, a1);
  ctx.stroke();

  if (!back) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -1.4, rx - 1, ry - 0.5, 0, Math.PI * 0.15, Math.PI * 0.6);
    ctx.stroke();
  }
  ctx.restore();
}

// Ring counts above each peg, in the VHS-style font
function drawPegScores(ctx, pegs) {
  ctx.font = `20px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const peg of pegs) {
    const text = String(peg.rings.size);
    ctx.fillStyle = 'rgba(0, 40, 90, 0.35)';
    ctx.fillText(text, peg.x + 1, PEGS.tipY - 9);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, peg.x, PEGS.tipY - 10);
  }
}

// Liquid-glass reflections on the front of the tank
function drawGlass(ctx) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(TANK.x, TANK.y, TANK.width, TANK.height);
  ctx.clip();
  const g = ctx.createLinearGradient(TANK.x, TANK.y, TANK.x + 200, TANK.y + 260);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  g.addColorStop(0.5, 'rgba(255, 255, 255, 0.04)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(TANK.x, TANK.y);
  ctx.lineTo(TANK.x + 150, TANK.y);
  ctx.lineTo(TANK.x, TANK.y + 220);
  ctx.closePath();
  ctx.fill();
  // thin vertical glints near the edges
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  roundRect(ctx, TANK.x + 6, TANK.y + 30, 3, TANK.height - 80, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  roundRect(ctx, TANK.x + TANK.width - 10, TANK.y + 60, 2, TANK.height - 160, 1);
  ctx.fill();
  ctx.restore();
}

// ---------- controls ----------

const INK = '#0b2a5a'; // pixel outline colour, shared with the HTML buttons

// Rectangle with stepped "pixel" corners (two steps of `s`)
function steppedRect(ctx, x, y, w, h, s) {
  ctx.beginPath();
  ctx.moveTo(x + 2 * s, y);
  ctx.lineTo(x + w - 2 * s, y);
  ctx.lineTo(x + w - 2 * s, y + s);
  ctx.lineTo(x + w - s, y + s);
  ctx.lineTo(x + w - s, y + 2 * s);
  ctx.lineTo(x + w, y + 2 * s);
  ctx.lineTo(x + w, y + h - 2 * s);
  ctx.lineTo(x + w - s, y + h - 2 * s);
  ctx.lineTo(x + w - s, y + h - s);
  ctx.lineTo(x + w - 2 * s, y + h - s);
  ctx.lineTo(x + w - 2 * s, y + h);
  ctx.lineTo(x + 2 * s, y + h);
  ctx.lineTo(x + 2 * s, y + h - s);
  ctx.lineTo(x + s, y + h - s);
  ctx.lineTo(x + s, y + h - 2 * s);
  ctx.lineTo(x, y + h - 2 * s);
  ctx.lineTo(x, y + 2 * s);
  ctx.lineTo(x + s, y + 2 * s);
  ctx.lineTo(x + s, y + s);
  ctx.lineTo(x + 2 * s, y + s);
  ctx.closePath();
}

// Jet button: liquid glass in a retro pixel outline, same style as the HTML
// buttons. The water inside shows how full the pump is.
const BTN_W = 78;
const BTN_H = 64;
const STEP = 3;
function drawButton(ctx, b, jet, t) {
  const held = !!jet?.held;
  const x = b.x - BTN_W / 2;
  const y = b.y - BTN_H / 2 + (held ? STEP : 0);
  const ix = x + STEP;
  const iy = y + STEP;
  const iw = BTN_W - STEP * 2;
  const ih = BTN_H - STEP * 2;

  if (!held) {
    ctx.fillStyle = 'rgba(11, 42, 90, 0.35)';
    steppedRect(ctx, x, y + STEP, BTN_W, BTN_H, STEP);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  steppedRect(ctx, x, y, BTN_W, BTN_H, STEP);
  ctx.fill();

  ctx.save();
  steppedRect(ctx, ix, iy, iw, ih, STEP);
  ctx.clip();
  // glass body
  const body = ctx.createLinearGradient(0, iy, 0, iy + ih);
  body.addColorStop(0, held ? 'rgba(150, 225, 248, 1)' : 'rgba(195, 243, 253, 1)');
  body.addColorStop(1, held ? 'rgba(30, 130, 200, 1)' : 'rgba(60, 170, 228, 1)');
  ctx.fillStyle = body;
  ctx.fillRect(ix, iy, iw, ih);
  // water level = pump charge, with a blocky pixel wave on top
  const charge = jet ? jet.charge : 1;
  const level = iy + ih - charge * ih * 0.85;
  ctx.fillStyle = 'rgba(15, 105, 200, 0.75)';
  for (let cx = ix; cx < ix + iw; cx += STEP) {
    const wave = Math.round(Math.sin(cx * 0.2 + t * 5) * 1.5) * STEP * 0.5;
    ctx.fillRect(cx, level + wave, STEP, iy + ih - level - wave);
  }
  // hard-edged pixel gloss over the top half
  ctx.fillStyle = held ? 'rgba(255, 255, 255, 0.3)' : 'rgba(255, 255, 255, 0.5)';
  ctx.fillRect(ix, iy, iw, ih * 0.46);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
  ctx.fillRect(ix, iy + ih * 0.46, iw, STEP);
  // darker bottom row
  ctx.fillStyle = 'rgba(11, 42, 90, 0.3)';
  ctx.fillRect(ix, iy + ih - STEP, iw, STEP);
  ctx.restore();

  // white pixel glints in the top-left corner
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(ix + STEP * 2, iy + STEP, STEP * 3, STEP);
  ctx.fillRect(ix + STEP, iy + STEP * 2, STEP, STEP * 2);

  // pixel up-arrow: this button pushes water up
  ctx.fillStyle = INK;
  const ax = b.x;
  const ay = y + BTN_H / 2 - 9;
  const P = 3;
  for (let row = 0; row < 4; row++) ctx.fillRect(ax - P / 2 - row * P, ay + row * P, P * (row * 2 + 1), P);
  ctx.fillRect(ax - P * 1.5, ay + 4 * P, P * 3, P * 3);
}

// Spirit level between the buttons: the bubble drifts to the high side
function drawLevel(ctx, down) {
  const w = 76;
  const h = 22;
  const x = WORLD.width / 2 - w / 2;
  const y = CONTROLS_AREA.y + CONTROLS_AREA.height / 2 - h / 2;
  ctx.fillStyle = INK;
  steppedRect(ctx, x, y, w, h, 2);
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#c3f3fd');
  g.addColorStop(1, '#3caae4');
  ctx.fillStyle = g;
  steppedRect(ctx, x + 2, y + 2, w - 4, h - 4, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(x + 4, y + 4, w - 8, (h - 8) * 0.45);
  // centre marks
  ctx.fillStyle = INK;
  ctx.fillRect(WORLD.width / 2 - 9, y + 4, 2, h - 8);
  ctx.fillRect(WORLD.width / 2 + 7, y + 4, 2, h - 8);
  // bubble (a blocky pixel oval)
  const bx = Math.round(WORLD.width / 2 - Math.max(-1, Math.min(1, down.x / 0.5)) * (w / 2 - 13));
  const by = y + h / 2;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx - 6, by - 4, 12, 8);
  ctx.fillRect(bx - 8, by - 2, 16, 4);
}

// ---------- main entry ----------

// The palette only changes slowly, so work it out once a second
let palette = null;
let paletteAt_ = -Infinity;
function currentPalette(nowMs) {
  if (nowMs - paletteAt_ > 1000) {
    palette = paletteAt(currentHour());
    paletteAt_ = nowMs;
  }
  return palette;
}

export function drawScene(view, engine, { pegs, jets, buttons, bubbles, down }) {
  const { ctx } = view;
  const now = performance.now();
  const t = now / 1000;
  const pal = currentPalette(now);
  view.clear(C.frame); // letterbox bars match the frame
  view.applyTransform();

  drawFrame(ctx);
  drawSea(ctx, t, pal);
  drawNozzles(ctx, jets);

  const rings = Matter.Composite.allBodies(engine.world).filter((b) => b.label === 'ring');
  for (const ring of rings) drawRing(ctx, ring, 'back', t);
  for (const peg of pegs) drawPeg(ctx, peg);
  for (const ring of rings) drawRing(ctx, ring, 'front', t);

  drawBubbles(ctx, bubbles);
  drawPegScores(ctx, pegs);
  drawGlass(ctx);

  buttons.forEach((b, i) => drawButton(ctx, b, jets[i], t));
  drawLevel(ctx, down);
}
