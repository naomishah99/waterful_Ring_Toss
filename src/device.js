// 2D parts of the console, drawn on the game canvas on top of the 3D model
// (device3d.js): the LCD's text, the pump lights, the spirit level's liquid,
// and the soft shadow the bezel casts onto the tank. No outlines, only light
// and shadow, to match the 3D render.
import { LCD, TANK } from './config.js';
import { VIAL, ledPosition } from './device3d.js';

export const LCD_FONT = "'VT323', ui-monospace, monospace";

// Soft shadow on the inside of a shape. `k` converts world units to canvas
// pixels, since shadowBlur ignores the transform.
function innerShadow(ctx, shape, color, blur, offsetX, offsetY, k) {
  ctx.save();
  shape();
  ctx.clip();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur * k;
  ctx.shadowOffsetX = offsetX * k;
  ctx.shadowOffsetY = offsetY * k;
  shape();
  ctx.rect(-2000, -2000, 5000, 5000);
  ctx.fillStyle = '#000';
  ctx.fill('evenodd');
  ctx.restore();
}

export const TANK_RADIUS = 8;
export function tankShape(ctx) {
  ctx.beginPath();
  ctx.roundRect(TANK.x, TANK.y, TANK.width, TANK.height, TANK_RADIUS);
}

// The tank sits below the bezel; light from the top-left means the top and
// left edges fall into shadow
export function drawTankShade(ctx, k) {
  innerShadow(ctx, () => tankShape(ctx), 'rgba(5, 15, 35, 0.55)', 7, 2.5, 3.5, k);
}

// Pump lights: brighter green as each pump refills
export function drawPumpLights(ctx, jets, buttons) {
  jets.forEach((jet, i) => {
    const { x, y } = ledPosition(buttons[i], i);
    const c = jet.charge;
    const full = c > 0.98;
    const g = ctx.createRadialGradient(x - 1.2, y - 1.4, 0.3, x, y, 4.2);
    g.addColorStop(0, full ? '#eaffea' : `rgba(150, 255, 160, ${0.2 + c * 0.6})`);
    g.addColorStop(0.5, `rgba(60, ${Math.round(150 + c * 90)}, 80, ${0.55 + c * 0.45})`);
    g.addColorStop(1, `rgba(10, ${Math.round(60 + c * 60)}, 25, 1)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 4.2, 0, Math.PI * 2);
    ctx.fill();
    if (full) {
      const glow = ctx.createRadialGradient(x, y, 2, x, y, 12);
      glow.addColorStop(0, 'rgba(90, 255, 120, 0.4)');
      glow.addColorStop(1, 'rgba(90, 255, 120, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Spirit level: liquid in a glass vial set into the body. The bubble drifts
// to the high side.
export function drawLevel(ctx, down, k) {
  const { x, y, w, h } = VIAL;
  const inset = 2;
  const vx = x + inset;
  const vy = y + inset;
  const vw = w - inset * 2;
  const vh = h - inset * 2;
  const vial = () => {
    ctx.beginPath();
    ctx.roundRect(vx, vy, vw, vh, vh / 2);
  };
  const g = ctx.createLinearGradient(0, vy, 0, vy + vh);
  g.addColorStop(0, '#f3fbb0');
  g.addColorStop(1, '#b4d93c');
  ctx.fillStyle = g;
  vial();
  ctx.fill();
  const cx = x + w / 2;
  ctx.fillStyle = 'rgba(60, 80, 0, 0.35)';
  ctx.fillRect(cx - 7, vy + 2, 1, vh - 4);
  ctx.fillRect(cx + 6, vy + 2, 1, vh - 4);
  const bx = cx - Math.max(-1, Math.min(1, down.x / 0.5)) * (vw / 2 - 8);
  const bg = ctx.createRadialGradient(bx - 1.5, vy + vh / 2 - 1.5, 0.5, bx, vy + vh / 2, 6);
  bg.addColorStop(0, 'rgba(255, 255, 255, 1)');
  bg.addColorStop(1, 'rgba(255, 255, 255, 0.55)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(bx, vy + vh / 2, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  // glass: shadow from the rim along the top, a shine along the top inside
  innerShadow(ctx, vial, 'rgba(40, 50, 0, 0.45)', 3, 0, 1.5, k);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.beginPath();
  ctx.roundRect(vx + 5, vy + 2, vw - 10, 2, 1);
  ctx.fill();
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

// Glass over the LCD: shadow from the bezel along the top, and a soft glare
function drawLcdGlass(ctx, k) {
  const x = LCD.x + 8;
  const w = LCD.width - 16;
  const shape = () => {
    ctx.beginPath();
    ctx.roundRect(x, LCD.y, w, LCD.height, 9);
  };
  innerShadow(ctx, shape, 'rgba(0, 0, 0, 0.9)', 5, 1.5, 2.5, k);
  ctx.save();
  shape();
  ctx.clip();
  const g = ctx.createLinearGradient(x, LCD.y, x + w * 0.6, LCD.y + LCD.height);
  g.addColorStop(0, 'rgba(255, 255, 255, 0.09)');
  g.addColorStop(0.45, 'rgba(255, 255, 255, 0.03)');
  g.addColorStop(0.46, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x, LCD.y, w, LCD.height);
  ctx.restore();
}

export function drawLcd(ctx, { title, stats, cursor }, k) {
  drawLcdGlass(ctx, k);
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
