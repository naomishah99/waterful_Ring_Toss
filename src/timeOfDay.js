// The sea changes with the real time of day on your phone: pink dawn, bright
// noon, orange sunset, deep blue night with glowing sea flowers.
//
// Add ?time=19:30 to the URL to preview a time (also used by the capture tool).

// Colours at key hours; anything in between is blended.
const KEYS = [
  { h: 0, top: '#22307a', mid: '#152463', deep: '#08113a', rays: 0, ray: '#bcd2ff', sand: '#5b5f8a', far: '#101c4f', glow: 1, sun: '#dfe8ff' },
  { h: 4.5, top: '#2a3a86', mid: '#18296b', deep: '#0a143f', rays: 0, ray: '#bcd2ff', sand: '#5f6390', far: '#122055', glow: 1, sun: '#dfe8ff' },
  { h: 6, top: '#ffb7b0', mid: '#7aa6dc', deep: '#2c4f92', rays: 0.12, ray: '#ffd6c9', sand: '#d9b48f', far: '#3a5c9c', glow: 0.2, sun: '#ffd1a1' },
  { h: 8, top: '#a6f3f6', mid: '#3cc6e8', deep: '#0f6fb4', rays: 0.2, ray: '#ffffff', sand: '#f2d99a', far: '#2a8ac4', glow: 0, sun: '#fffbe0' },
  { h: 12.5, top: '#bdfcff', mid: '#43d3ef', deep: '#0c7cc2', rays: 0.26, ray: '#ffffff', sand: '#f7e0a3', far: '#2f97cf', glow: 0, sun: '#ffffff' },
  { h: 16.5, top: '#b3f6f3', mid: '#3fc5e2', deep: '#0f6db0', rays: 0.22, ray: '#fff6d8', sand: '#f2d698', far: '#2c89c2', glow: 0, sun: '#fff3c4' },
  { h: 18.75, top: '#ffc98a', mid: '#e28f7a', deep: '#3a3f8c', rays: 0.16, ray: '#ffd08a', sand: '#e3b07f', far: '#5a4f97', glow: 0.1, sun: '#ffb469' },
  { h: 20.25, top: '#7a5fc4', mid: '#3a3f97', deep: '#151d5c', rays: 0.04, ray: '#e0c8ff', sand: '#8b7aa8', far: '#262e78', glow: 0.6, sun: '#f3d6ff' },
  { h: 22, top: '#22307a', mid: '#152463', deep: '#08113a', rays: 0, ray: '#bcd2ff', sand: '#5b5f8a', far: '#101c4f', glow: 1, sun: '#dfe8ff' },
  { h: 24, top: '#22307a', mid: '#152463', deep: '#08113a', rays: 0, ray: '#bcd2ff', sand: '#5b5f8a', far: '#101c4f', glow: 1, sun: '#dfe8ff' },
];

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => toHex(hex(a).map((v, i) => v + (hex(b)[i] - v) * t));

function previewHour() {
  try {
    const t = new URLSearchParams(location.search).get('time');
    const m = t?.match(/^(\d{1,2})(?::(\d{2}))?$/);
    if (m) return (Number(m[1]) % 24) + Number(m[2] ?? 0) / 60;
  } catch {
    // no location (tests)
  }
  return null;
}
const PREVIEW = previewHour();

// Hour of the day as a number, e.g. 19.5 for 7:30 pm
export function currentHour(date = new Date()) {
  return PREVIEW ?? date.getHours() + date.getMinutes() / 60;
}

// Blended palette for an hour (0–24)
export function paletteAt(hour) {
  let i = 0;
  while (KEYS[i + 1].h <= hour && i < KEYS.length - 2) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = Math.min(1, Math.max(0, (hour - a.h) / (b.h - a.h)));
  const out = { hour };
  for (const k of Object.keys(a)) {
    if (k === 'h') continue;
    out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : mix(a[k], b[k], t);
  }
  // Is the sun or the moon up? (for the glow at the surface)
  out.moon = hour < 6 || hour >= 20;
  return out;
}
