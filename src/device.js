// The handheld console around the game (Step 9), modelled on the user's
// references: a brushed-aluminium body with soft rounded edges, a metal
// bezel with screws around the tank, a black LCD with pixel text, and chunky
// sculpted keycaps sitting in dark wells.
//
// Lighting is from the top-left: top edges catch a highlight, bottoms fall
// into soft shadow. Everything that never moves is drawn once to an
// offscreen canvas (the "static layer") and reused every frame.
import { WORLD, CONSOLE, LCD, TANK, RESET_KEY } from './config.js';

export const LCD_FONT = "'VT323', ui-monospace, monospace";

const INK = '#24211e'; // legends on the keys
const KEY_COLORS = ['#b6e24e', '#d58ce8']; // lime, lilac-purple (left, right)
const CREAM = '#efe9de';
const BACKDROP = '#e3e3e6';
export const BACKDROP_COLOR = BACKDROP;

// ---------- helpers ----------

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Mix a hex colour toward black (amount < 0) or white (amount > 0)
function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  const mix = (c) => Math.round(c + (target - c) * t);
  return `rgb(${mix(n >> 16)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

// Soft shadow on the inside of a shape (recesses, rounded edges).
// `k` converts world units to canvas pixels, since shadowBlur ignores the
// transform.
function innerShadow(ctx, shape, color, blur, offsetY, k) {
  ctx.save();
  shape();
  ctx.clip();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * k;
  ctx.shadowOffsetY = offsetY * k;
  shape();
  ctx.rect(-2000, -2000, 5000, 5000);
  ctx.fillStyle = '#000';
  ctx.fill('evenodd');
  ctx.restore();
}

function dropShadow(ctx, shape, color, blur, offsetY, k, fill) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * k;
  ctx.shadowOffsetY = offsetY * k;
  ctx.fillStyle = fill;
  shape();
  ctx.fill();
  ctx.restore();
}

function screw(ctx, x, y, angle, k) {
  dropShadow(ctx, () => { ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); }, 'rgba(0,0,0,0.35)', 1.5, 0.8, k, '#9a9ca0');
  const g = ctx.createRadialGradient(x - 1.5, y - 1.5, 0.5, x, y, 4.2);
  g.addColorStop(0, '#f4f4f5');
  g.addColorStop(1, '#9fa1a5');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40, 40, 45, 0.7)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * 2.6, y - Math.sin(angle) * 2.6);
  ctx.lineTo(x + Math.cos(angle) * 2.6, y + Math.sin(angle) * 2.6);
  ctx.stroke();
}

// ---------- static layer ----------

function drawBody(ctx, k) {
  const { x, y, width: w, height: h, radius: r } = CONSOLE;
  const shape = () => rr(ctx, x, y, w, h, r);

  // soft studio backdrop
  const bg = ctx.createRadialGradient(WORLD.width / 2, WORLD.height * 0.4, 50, WORLD.width / 2, WORLD.height * 0.5, 520);
  bg.addColorStop(0, '#f3f3f4');
  bg.addColorStop(1, BACKDROP);
  ctx.fillStyle = bg;
  ctx.fillRect(-200, -200, WORLD.width + 400, WORLD.height + 400);

  // shadow under the console
  dropShadow(ctx, shape, 'rgba(30, 30, 40, 0.28)', 22, 10, k, '#c5c6c9');

  // brushed aluminium
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#dcdddf');
  g.addColorStop(0.5, '#cbccce');
  g.addColorStop(1, '#bbbcbf');
  ctx.fillStyle = g;
  shape();
  ctx.fill();
  ctx.save();
  shape();
  ctx.clip();
  for (let ly = y; ly < y + h; ly += 1.2) {
    ctx.fillStyle = Math.sin(ly * 12.9898) > 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)';
    ctx.fillRect(x, ly, w, 0.6);
  }
  ctx.restore();

  // rounded edges: bright top lip, shaded bottom
  innerShadow(ctx, shape, 'rgba(255, 255, 255, 0.95)', 4, 2.5, k);
  innerShadow(ctx, shape, 'rgba(60, 60, 70, 0.35)', 8, -4, k);
  ctx.strokeStyle = 'rgba(60, 60, 70, 0.35)';
  ctx.lineWidth = 0.8;
  shape();
  ctx.stroke();
}

// A recessed metal frame around a window (the tank or the LCD)
function bezel(ctx, x, y, w, h, r, k) {
  const shape = () => rr(ctx, x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#a6a8ac');
  g.addColorStop(1, '#b9bbbe');
  ctx.fillStyle = g;
  shape();
  ctx.fill();
  // sunk into the body: shadow along the top inside, light along the bottom lip
  innerShadow(ctx, shape, 'rgba(30, 30, 35, 0.55)', 5, 3, k);
  innerShadow(ctx, shape, 'rgba(255, 255, 255, 0.6)', 2, -1.5, k);
}

// A dark well for a key to sit in
function keyWell(ctx, x, y, w, h, r, k) {
  const shape = () => rr(ctx, x, y, w, h, r);
  ctx.fillStyle = '#2a2622';
  shape();
  ctx.fill();
  innerShadow(ctx, shape, 'rgba(0, 0, 0, 0.8)', 4, 2, k);
  // light catching the bottom edge of the cut
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.roundRect(x, y + 0.6, w, h, r);
  ctx.stroke();
}

function drawStatic(ctx, k, buttons) {
  drawBody(ctx, k);

  // LCD bezel and glass
  bezel(ctx, LCD.x - 8, LCD.y - 8, LCD.width + 16, LCD.height + 16, 14, k);
  screw(ctx, LCD.x - 0.5, LCD.y + LCD.height / 2, 0.6, k);
  screw(ctx, LCD.x + LCD.width + 0.5, LCD.y + LCD.height / 2, 2.1, k);
  const lcd = () => rr(ctx, LCD.x + 8, LCD.y, LCD.width - 16, LCD.height, 8);
  const lg = ctx.createLinearGradient(0, LCD.y, 0, LCD.y + LCD.height);
  lg.addColorStop(0, '#191a1c');
  lg.addColorStop(1, '#0f1011');
  ctx.fillStyle = lg;
  lcd();
  ctx.fill();
  innerShadow(ctx, lcd, 'rgba(0, 0, 0, 0.9)', 6, 2, k);

  // Tank bezel with four screws (the tank itself is drawn every frame)
  const pad = 10;
  bezel(ctx, TANK.x - pad, TANK.y - pad, TANK.width + pad * 2, TANK.height + pad * 2, 16, k);
  screw(ctx, TANK.x - pad / 2, TANK.y - pad / 2, 0.3, k);
  screw(ctx, TANK.x + TANK.width + pad / 2, TANK.y - pad / 2, 1.9, k);
  screw(ctx, TANK.x - pad / 2, TANK.y + TANK.height + pad / 2, 2.6, k);
  screw(ctx, TANK.x + TANK.width + pad / 2, TANK.y + TANK.height + pad / 2, 1.1, k);

  // Key wells
  for (const b of buttons) keyWell(ctx, b.x - b.size / 2 - 4, b.y - b.size / 2 - 4, b.size + 8, b.size + 8, 24, k);
  const rk = RESET_KEY;
  keyWell(ctx, rk.x - rk.width / 2 - 3, rk.y - rk.height / 2 - 3, rk.width + 6, rk.height + 6, (rk.height + 6) / 2, k);

  // Speaker grille
  ctx.fillStyle = 'rgba(40, 40, 45, 0.55)';
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 9; col++) {
      ctx.beginPath();
      ctx.arc(WORLD.width / 2 - 24 + col * 6 + (row % 2) * 3, CONSOLE.y + CONSOLE.height - 30 + row * 5.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

let cache = null;
function staticLayer(view, buttons) {
  const { canvas } = view;
  const key = `${canvas.width}x${canvas.height}@${view.scale}`;
  if (cache?.key === key) return cache.canvas;
  const off = document.createElement('canvas');
  off.width = canvas.width;
  off.height = canvas.height;
  const ctx = off.getContext('2d');
  const s = view.scale * view.dpr;
  ctx.fillStyle = BACKDROP;
  ctx.fillRect(0, 0, off.width, off.height);
  ctx.setTransform(s, 0, 0, s, view.offsetX * view.dpr, view.offsetY * view.dpr);
  drawStatic(ctx, s, buttons);
  cache = { key, canvas: off };
  return off;
}

// Draw the body, bezels and wells. Call first each frame.
export function drawConsoleBase(view, buttons) {
  const { ctx } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(staticLayer(view, buttons), 0, 0);
  view.applyTransform();
}

// A thin dark groove where the tank glass meets the bezel (drawn over the water)
export function drawTankEdge(ctx) {
  ctx.strokeStyle = 'rgba(25, 25, 30, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(TANK.x - 1, TANK.y - 1, TANK.width + 2, TANK.height + 2, 6);
  ctx.stroke();
}

// ---------- keys ----------

// A sculpted keycap: a darker skirt (its sides) with a lighter, slightly
// scooped top face set back from the bottom edge, lit from the top-left.
function keycap(ctx, x, y, w, h, color, pressed, k) {
  const r = 20;
  const sink = pressed ? 3 : 0;
  const skirtH = h - sink;
  const top = y + sink;

  // the cap's own soft shadow in the well
  dropShadow(ctx, () => rr(ctx, x, top, w, skirtH, r), 'rgba(0, 0, 0, 0.45)', pressed ? 2 : 5, pressed ? 1 : 3, k, color);

  // skirt
  const sg = ctx.createLinearGradient(0, top, 0, top + skirtH);
  sg.addColorStop(0, shade(color, -0.08));
  sg.addColorStop(1, shade(color, -0.38));
  ctx.fillStyle = sg;
  rr(ctx, x, top, w, skirtH, r);
  ctx.fill();

  // top face
  const fx = x + 6;
  const fy = top + 3;
  const fw = w - 12;
  const fh = skirtH - (pressed ? 11 : 14);
  const face = () => rr(ctx, fx, fy, fw, fh, r - 5);
  const fg = ctx.createLinearGradient(fx, fy, fx + fw * 0.4, fy + fh);
  fg.addColorStop(0, shade(color, pressed ? 0.1 : 0.28));
  fg.addColorStop(1, pressed ? shade(color, -0.05) : color);
  ctx.fillStyle = fg;
  face();
  ctx.fill();
  // scooped centre (concave dish)
  const dish = ctx.createRadialGradient(fx + fw / 2, fy + fh * 0.62, 2, fx + fw / 2, fy + fh * 0.55, fw * 0.6);
  dish.addColorStop(0, 'rgba(0, 0, 0, 0.07)');
  dish.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = dish;
  face();
  ctx.fill();
  // soft rim light on the face, shaded lower edge where it rolls into the skirt
  innerShadow(ctx, face, 'rgba(255, 255, 255, 0.85)', 3, 1.5, k);
  innerShadow(ctx, face, 'rgba(0, 0, 0, 0.12)', 4, -2, k);
  return { fx, fy, fw, fh };
}

function upArrow(ctx, cx, cy, s) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s * 0.85, cy - s * 0.05);
  ctx.lineTo(cx + s * 0.34, cy - s * 0.05);
  ctx.lineTo(cx + s * 0.34, cy + s * 0.85);
  ctx.lineTo(cx - s * 0.34, cy + s * 0.85);
  ctx.lineTo(cx - s * 0.34, cy - s * 0.05);
  ctx.lineTo(cx - s * 0.85, cy - s * 0.05);
  ctx.closePath();
}

export function drawJetKey(ctx, b, jet, i, k) {
  const pressed = !!jet?.held;
  const { fx, fy, fw, fh } = keycap(ctx, b.x - b.size / 2, b.y - b.size / 2, b.size, b.size, KEY_COLORS[i % 2], pressed, k);
  // legends: a small letter in the corner, a big arrow in the middle
  ctx.fillStyle = INK;
  ctx.font = `600 11px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(i === 0 ? 'L' : 'R', fx + 9, fy + 7);
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK;
  upArrow(ctx, fx + fw / 2, fy + fh / 2 + 2, 15);
  ctx.fill();
  ctx.stroke();
}

export function drawResetKey(ctx, held, k) {
  const r = RESET_KEY;
  const x = r.x - r.width / 2;
  const y = r.y - r.height / 2;
  const sink = held ? 2 : 0;
  dropShadow(ctx, () => rr(ctx, x, y + sink, r.width, r.height - sink, r.height / 2), 'rgba(0,0,0,0.45)', held ? 1.5 : 4, held ? 0.5 : 2, k, CREAM);
  const g = ctx.createLinearGradient(0, y, 0, y + r.height);
  g.addColorStop(0, held ? '#e6dfd2' : '#fbf8f2');
  g.addColorStop(1, '#d6cdbd');
  ctx.fillStyle = g;
  const shape = () => rr(ctx, x, y + sink, r.width, r.height - sink, (r.height - sink) / 2);
  shape();
  ctx.fill();
  innerShadow(ctx, shape, 'rgba(255, 255, 255, 0.9)', 3, 1.5, k);
  innerShadow(ctx, shape, 'rgba(90, 70, 40, 0.25)', 4, -2, k);
  // "start over" icon: a circular arrow
  const cx = r.x;
  const cy = r.y + sink / 2;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, 5.5, -Math.PI * 0.35, Math.PI * 1.35);
  ctx.stroke();
  const ax = cx + Math.cos(-Math.PI * 0.35) * 5.5;
  const ay = cy + Math.sin(-Math.PI * 0.35) * 5.5;
  ctx.beginPath();
  ctx.moveTo(ax + 3.2, ay - 2.2);
  ctx.lineTo(ax + 0.4, ay + 3.4);
  ctx.lineTo(ax - 3.2, ay - 1.2);
  ctx.closePath();
  ctx.fill();
}

// Pump lights: one per jet key, brighter green as the pump refills
export function drawPumpLights(ctx, jets, buttons) {
  jets.forEach((jet, i) => {
    const b = buttons[i];
    const x = i === 0 ? b.x + b.size / 2 + 14 : b.x - b.size / 2 - 14;
    const y = RESET_KEY.y - 30;
    const c = jet.charge;
    ctx.fillStyle = '#3a3c3e';
    ctx.beginPath();
    ctx.arc(x, y, 4.6, 0, Math.PI * 2);
    ctx.fill();
    const g = ctx.createRadialGradient(x - 1, y - 1, 0.5, x, y, 3.6);
    g.addColorStop(0, c > 0.98 ? '#d8ffd9' : `rgba(120, 255, 140, ${0.25 + c * 0.6})`);
    g.addColorStop(1, `rgba(30, ${Math.round(120 + c * 100)}, 60, ${0.6 + c * 0.4})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    if (c > 0.98) {
      const glow = ctx.createRadialGradient(x, y, 2, x, y, 10);
      glow.addColorStop(0, 'rgba(90, 255, 120, 0.35)');
      glow.addColorStop(1, 'rgba(90, 255, 120, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Spirit level: a little glass vial set into the body; the bubble drifts to
// the high side
export function drawLevel(ctx, down, k) {
  const w = 54;
  const h = 14;
  const x = WORLD.width / 2 - w / 2;
  const y = RESET_KEY.y - 62;
  keyWell(ctx, x - 2, y - 2, w + 4, h + 4, (h + 4) / 2, k);
  const vial = () => rr(ctx, x, y, w, h, h / 2);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#effa9c');
  g.addColorStop(1, '#bfe04a');
  ctx.fillStyle = g;
  vial();
  ctx.fill();
  ctx.fillStyle = 'rgba(40, 60, 0, 0.45)';
  ctx.fillRect(WORLD.width / 2 - 8, y + 2, 1.2, h - 4);
  ctx.fillRect(WORLD.width / 2 + 7, y + 2, 1.2, h - 4);
  const bx = WORLD.width / 2 - Math.max(-1, Math.min(1, down.x / 0.5)) * (w / 2 - 9);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
  ctx.beginPath();
  ctx.ellipse(bx, y + h / 2, 6.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  innerShadow(ctx, vial, 'rgba(255, 255, 255, 0.8)', 2, 1.5, k);
}

// ---------- LCD text ----------

const LCD_COLORS = { white: '#eeeee8', orange: '#ff9d3d', green: '#46e06d' };

// Draw text at `size`, shrinking it if needed so it fits in `maxWidth`
function fitText(ctx, text, x, y, size, maxWidth) {
  ctx.font = `${size}px ${LCD_FONT}`;
  const w = ctx.measureText(text).width;
  if (w > maxWidth) ctx.font = `${Math.floor((size * maxWidth) / w)}px ${LCD_FONT}`;
  ctx.fillText(text, x, y);
  return Math.min(w, maxWidth);
}

export function drawLcd(ctx, { title, stats, cursor }, k) {
  const left = LCD.x + 22;
  const maxW = LCD.width - 44;
  ctx.save();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowBlur = 4 * k;

  ctx.fillStyle = LCD_COLORS.white;
  ctx.shadowColor = 'rgba(238, 238, 232, 0.45)';
  const tw = fitText(ctx, title, left, LCD.y + 27, 25, maxW - 12);
  if (cursor) ctx.fillRect(left + tw + 3, LCD.y + 24, 9, 2.5);

  let x = left;
  ctx.font = `18px ${LCD_FONT}`;
  for (const s of stats) {
    if (!s.text) continue;
    ctx.fillStyle = LCD_COLORS[s.color] ?? LCD_COLORS.white;
    ctx.shadowColor = ctx.fillStyle;
    ctx.fillText(s.text, x, LCD.y + 49);
    x += ctx.measureText(s.text).width + 16;
  }
  ctx.restore();
}
