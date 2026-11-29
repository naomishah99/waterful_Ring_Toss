// The console as a real 3D model (Three.js), drawn on a canvas behind the
// game. Modelled on the user's reference renders: no outlines anywhere, just
// light, reflections and soft shadows.
//
//   - bead-blasted aluminium body (#8E9093, fine micro-grain) with a rounded
//     outer edge, sitting on a flat #A8A8A8 background with a soft shadow
//   - recesses machined into it with rounded (filleted) edges: a stepped
//     bezel for the tank and the LCD, wells for the keys, holes for the pump
//     lights, the spirit level and the speaker grille
//   - sculpted keycaps that sit in their wells, cast soft shadows and sink
//     when pressed
//
// Coordinates: three.js x = world x, y = -world y, z = towards the viewer
// (body surface at z = 0). The camera is orthographic and looks straight on,
// so the 2D game canvas on top lines up exactly with the recesses.
//
// The scene only re-renders when something changes (a key moves, a resize).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LCD, TANK, RESET_KEY, WORLD, CONSOLE, VIAL, LEDS } from './config.js';

const KEY_COLORS = ['#b6e24e', '#d58ce8']; // lime (left), lilac (right)
const CREAM = '#f1ebe0';
const INK = '#24211e';
const FLOOR_Z = -30; // bottom of the key wells
const BASE_Z = -44; // underside of the console, where its shadow falls

// ---------- shapes ----------

// Points around a rounded rectangle (world coords, top-left x/y), in three.js
// coords, each with the outward direction. `r` is the corner radius.
function roundedRectPoints(x, y, w, h, r, segs = 8) {
  r = Math.min(r, w / 2, h / 2);
  if (r < 0.5) {
    const s = Math.SQRT1_2;
    return [
      { x: x + w, y: -y, nx: s, ny: s },
      { x, y: -y, nx: -s, ny: s },
      { x, y: -(y + h), nx: -s, ny: -s },
      { x: x + w, y: -(y + h), nx: s, ny: -s },
    ];
  }
  const corners = [
    { cx: x + w - r, cy: y + r, a0: -Math.PI / 2 }, // top-right (world y down)
    { cx: x + w - r, cy: y + h - r, a0: 0 }, // bottom-right
    { cx: x + r, cy: y + h - r, a0: Math.PI / 2 }, // bottom-left
    { cx: x + r, cy: y + r, a0: Math.PI }, // top-left
  ];
  const pts = [];
  for (const c of corners) {
    for (let i = 0; i <= segs; i++) {
      const a = c.a0 + (i / segs) * (Math.PI / 2);
      const nx = Math.cos(a);
      const ny = Math.sin(a);
      // world (x, y) -> three (x, -y); the normal flips the same way
      pts.push({ x: c.cx + nx * r, y: -(c.cy + ny * r), nx, ny: -ny });
    }
  }
  return pts.reverse(); // counter-clockwise in three.js coords
}

const grow = (rect, d) => ({ x: rect.x - d, y: rect.y - d, w: rect.w + d * 2, h: rect.h + d * 2, r: rect.r + d });

function toPath(points, PathType = THREE.Path) {
  const p = new PathType();
  points.forEach((pt, i) => (i ? p.lineTo(pt.x, pt.y) : p.moveTo(pt.x, pt.y)));
  p.closePath();
  return p;
}

// A machined edge going down into a hole: a quarter-round fillet of radius R
// from the flat surface at `top`, then a straight wall down to `bottom`.
// `rect` is the hole's edge (where the wall is).
// Vertex colours darken the wall towards the bottom: cheap ambient occlusion
// in the crevice. `aoBottom` is how dark it gets at the bottom (0..1).
function filletGeometry(rect, R, top, bottom, segs = 6, aoBottom = 0.5) {
  const pts = roundedRectPoints(rect.x, rect.y, rect.w, rect.h, rect.r);
  const rings = [];
  for (let k = 0; k <= segs; k++) {
    const th = (k / segs) * (Math.PI / 2);
    rings.push({ off: R * (1 - Math.sin(th)), z: top - R * (1 - Math.cos(th)), ns: Math.sin(th), nz: Math.cos(th), ao: 1 - 0.12 * (k / segs) });
  }
  rings.push({ off: 0, z: bottom, ns: 1, nz: 0, ao: aoBottom });

  const pos = [];
  const nor = [];
  const col = [];
  for (const ring of rings) {
    for (const p of pts) {
      pos.push(p.x + p.nx * ring.off, p.y + p.ny * ring.off, ring.z);
      col.push(ring.ao, ring.ao, ring.ao);
      // facing into the hole (and up at the top of the fillet)
      nor.push(-p.nx * ring.ns, -p.ny * ring.ns, ring.nz);
    }
  }
  const idx = [];
  const n = pts.length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      const c = (r + 1) * n + i;
      const d = (r + 1) * n + ((i + 1) % n);
      idx.push(a, b, c, b, d, c); // counter-clockwise from the open side
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

// The console's rounded outer edge: from the flat top, a quarter-round of
// radius R rolling outward and down, then the side wall down to `bottom`
function outerEdgeGeometry(rect, R, bottom, segs = 10) {
  const pts = roundedRectPoints(rect.x, rect.y, rect.w, rect.h, rect.r, 12);
  const rings = [];
  for (let k = 0; k <= segs; k++) {
    const th = (k / segs) * (Math.PI / 2);
    rings.push({ off: -R * (1 - Math.sin(th)), z: -R * (1 - Math.cos(th)), ns: Math.sin(th), nz: Math.cos(th) });
  }
  rings.push({ off: 0, z: bottom, ns: 1, nz: 0 });
  const pos = [];
  const nor = [];
  for (const ring of rings) {
    for (const p of pts) {
      pos.push(p.x + p.nx * ring.off, p.y + p.ny * ring.off, ring.z);
      nor.push(p.nx * ring.ns, p.ny * ring.ns, ring.nz);
    }
  }
  const idx = [];
  const n = pts.length;
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < n; i++) {
      const a = r * n + i;
      const b = r * n + ((i + 1) % n);
      const c = (r + 1) * n + i;
      const d = (r + 1) * n + ((i + 1) % n);
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

// A flat surface at height z with rounded-rect holes cut into it
function flatWithHoles(outerPoints, holes, z) {
  const shape = toPath(outerPoints, THREE.Shape);
  shape.holes = holes.map((h) => toPath(roundedRectPoints(h.x, h.y, h.w, h.h, h.r)));
  const g = new THREE.ShapeGeometry(shape, 1);
  g.translate(0, 0, z);
  return g;
}

// ---------- textures ----------

// Fine, even micro-grain, for bead-blasted metal (used as a roughness and
// bump map; UVs are in world units)
function grainTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const v = 128 + (Math.random() - 0.5) * 34;
    img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1 / 28, 1 / 28);
  return t;
}

// Key legend: a small letter in the corner and a chunky up-arrow
function legendTexture(letter) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = INK;
  ctx.font = '600 34px ui-rounded, "SF Pro Rounded", system-ui, sans-serif';
  ctx.textBaseline = 'top';
  if (letter) ctx.fillText(letter, 34, 26);
  const cx = 128;
  const cy = 136;
  const s = 52;
  ctx.beginPath();
  ctx.moveTo(cx, cy - s);
  ctx.lineTo(cx + s * 0.85, cy);
  ctx.lineTo(cx + s * 0.34, cy);
  ctx.lineTo(cx + s * 0.34, cy + s * 0.85);
  ctx.lineTo(cx - s * 0.34, cy + s * 0.85);
  ctx.lineTo(cx - s * 0.34, cy);
  ctx.lineTo(cx - s * 0.85, cy);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 12; // rounds the arrow's corners (filled the same colour)
  ctx.strokeStyle = INK;
  ctx.fill();
  ctx.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function resetLegendTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  const cx = 128;
  const cy = 64;
  const r = 24;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI * 0.35, Math.PI * 1.35);
  ctx.stroke();
  const ax = cx + Math.cos(-Math.PI * 0.35) * r;
  const ay = cy + Math.sin(-Math.PI * 0.35) * r;
  ctx.beginPath();
  ctx.moveTo(ax + 15, ay - 10);
  ctx.lineTo(ax + 2, ay + 16);
  ctx.lineTo(ax - 15, ay - 6);
  ctx.closePath();
  ctx.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- keycaps ----------

// A sculpted keycap: rounded box, softly rounded top edges, sides that taper
// in towards the top, and the top face set a little towards the back (up the
// screen) so more of the front skirt shows, like a real keycap.
function keycapGeometry(w, h, height, cornerR) {
  // Build tall so the corner radius can be large, then squash the height:
  // that gives big rounded corners but gentler rounded top edges.
  const tall = (cornerR * 2) / 0.98;
  const squash = height / tall;
  const g = new RoundedBoxGeometry(w, h, tall, 6, cornerR);
  g.scale(1, 1, squash);
  g.translate(0, 0, height / 2);
  // taper + top offset
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) / height; // 0 bottom .. 1 top
    const s = 1 - 0.16 * t;
    p.setX(i, p.getX(i) * s);
    p.setY(i, p.getY(i) * s + 5 * t);
  }
  g.computeBoundingBox();
  return g;
}

function makeKey({ x, y, w, h, color, legend, corner, height }) {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.48,
    clearcoat: 0.25,
    clearcoatRoughness: 0.5,
    sheen: 0.3,
    sheenRoughness: 0.6,
  });
  const geo = keycapGeometry(w, h, height, corner);
  const cap = new THREE.Mesh(geo, mat);
  cap.castShadow = true;
  cap.receiveShadow = true;
  group.add(cap);

  if (legend) {
    const top = geo.boundingBox.max.z;
    const lw = w * 0.82;
    const lh = (lw * legend.image.height) / legend.image.width;
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(lw, lh),
      new THREE.MeshStandardMaterial({ map: legend, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    decal.position.set(0, 3, top + 0.05);
    group.add(decal);
  }
  group.position.set(x, -y, FLOOR_Z);
  return { group, rest: FLOOR_Z, current: FLOOR_Z, target: FLOOR_Z };
}

// ---------- the scene ----------

export function createDevice3D({ canvas, view, buttons }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.VSMShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#a8a8a8'); // flat studio grey
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.45;

  // Perspective camera, a little below the console like a product shot, so
  // the sides of keys and recess walls show. Its frustum is skewed (off-axis)
  // so the plane PLANE_Z still lines up exactly with the 2D game canvas.
  const camera = new THREE.PerspectiveCamera();
  const CAM_DISTANCE = 1500;
  const CAM_BELOW = 260; // how far below the bottom of the screen the camera sits
  const PLANE_Z = -12;

  // Key light from the top-left, for crisp highlights and soft shadows
  // Soft, diffused top-left studio light: a gentle key light with very soft
  // shadows, plus an even sky/ground fill
  const sun = new THREE.DirectionalLight('#ffffff', 0.62);
  const sky = new THREE.HemisphereLight('#ffffff', '#6f7073', 0.5);
  sky.position.set(0, 0, 1); // 'up' is towards the viewer here
  scene.add(sky);
  // soft fill from the lower right so shadows aren't black
  const fill = new THREE.DirectionalLight('#eef2ff', 0.35);
  fill.position.set(400, -300, 600);
  scene.add(fill);
  sun.position.set(-260, 420, 700);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 12;
  sun.shadow.blurSamples = 24;
  sun.shadow.bias = -0.0004;
  scene.add(sun, sun.target);

  // ---- materials ----
  // Matte bead-blasted aluminium body, a little darker anodised steel on the
  // bezels, satin edges that catch the light, charcoal wells, polished screws
  const BODY = '#8e9093';
  const grain = grainTexture();
  const metal = new THREE.MeshPhysicalMaterial({
    color: BODY,
    metalness: 0.2,
    roughness: 0.78,
    specularIntensity: 0.35, // bead-blasted: the shine is spread thin
    roughnessMap: grain,
    bumpMap: grain,
    bumpScale: 0.025,
    envMapIntensity: 0.3,
  });
  const ledgeMetal = new THREE.MeshPhysicalMaterial({
    color: '#76787c',
    metalness: 0.25,
    roughness: 0.58,
    specularIntensity: 0.4,
    roughnessMap: grain,
    bumpMap: grain,
    bumpScale: 0.015,
    envMapIntensity: 0.3,
  });
  // bevelled edges: same metal, a touch smoother for a soft satin sheen (kept
  // gentle so edges never read as bright outlines);
  // vertex colours shade the walls darker towards the bottom
  const rimMetal = new THREE.MeshPhysicalMaterial({
    color: BODY,
    metalness: 0.25,
    roughness: 0.58,
    specularIntensity: 0.55,
    envMapIntensity: 0.35,
    vertexColors: true,
  });
  const wallMetal = rimMetal;
  const dark = new THREE.MeshStandardMaterial({ color: '#181818', roughness: 0.95 });
  // The LCD stays truly black (the studio lighting would grey it out); its
  // semi-gloss reflection is painted by the 2D layer
  const glass = new THREE.MeshBasicMaterial({ color: '#111213' });

  const bodyGroup = new THREE.Group();
  scene.add(bodyGroup);

  // ---- layout (world units) ----
  const consoleRect = { x: CONSOLE.x, y: CONSOLE.y, w: CONSOLE.width, h: CONSOLE.height, r: CONSOLE.radius };
  const tankRect = { x: TANK.x, y: TANK.y, w: TANK.width, h: TANK.height, r: 10 };
  const lcdRect = { x: LCD.x, y: LCD.y, w: LCD.width, h: LCD.height, r: 12 };
  const keyWells = buttons.map((b) => ({ x: b.x - b.size / 2 - 6, y: b.y - b.size / 2 - 6, w: b.size + 12, h: b.size + 12, r: 27 }));
  const resetWell = { x: RESET_KEY.x - RESET_KEY.width / 2 - 4, y: RESET_KEY.y - RESET_KEY.height / 2 - 4, w: RESET_KEY.width + 8, h: RESET_KEY.height + 8, r: (RESET_KEY.height + 8) / 2 };
  const vial = VIAL;
  const leds = LEDS.map(({ x, y }) => ({ x: x - 5.5, y: y - 5.5, w: 11, h: 11, r: 5.5 }));
  const grille = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 9; col++) {
      const cx = WORLD.width / 2 - 24 + col * 6 + (row % 2) * 3;
      const cy = CONSOLE.y + CONSOLE.height - 30 + row * 5.5;
      grille.push({ x: cx - 1.5, y: cy - 1.5, w: 3, h: 3, r: 1.5 });
    }
  }

  // Each recess: the hole at the surface, a generous fillet, and a wall down
  // to `depth`. The tank and LCD get chunky two-step bezels: the body steps
  // down onto a wide anodised ledge, which steps down again into the window.
  const tankOuter = { ...grow(tankRect, 10), r: 10 }; // tighter corners leave room for the screws
  const lcdOuter = grow(lcdRect, 10);
  const surfaceHoles = [
    { rect: tankOuter, R: 5, depth: -9 },
    { rect: lcdOuter, R: 6, depth: -9 },
    ...keyWells.map((rect) => ({ rect, R: 4, depth: FLOOR_Z })),
    { rect: resetWell, R: 3, depth: FLOOR_Z },
    { rect: vial, R: 2, depth: -6 },
    ...leds.map((rect) => ({ rect, R: 1.5, depth: -4 })),
    ...grille.map((rect) => ({ rect, R: 0.6, depth: -6 })),
  ];

  for (const h of surfaceHoles) {
    // deep wells darken almost to charcoal at the bottom; shallow ones less
    bodyGroup.add(mesh(filletGeometry(h.rect, h.R, 0, h.depth, 6, h.depth < -10 ? 0.12 : 0.5), rimMetal));
  }
  const ledge = (outer, inner, R, z, innerDepth) => {
    bodyGroup.add(mesh(flatWithHoles(roundedRectPoints(outer.x, outer.y, outer.w, outer.h, outer.r), [grow(inner, R)], z), ledgeMetal));
    bodyGroup.add(mesh(filletGeometry(inner, R, z, innerDepth, 6, 0.3), wallMetal));
  };
  ledge(tankOuter, tankRect, 4, -9, -16);
  ledge(lcdOuter, lcdRect, 4, -9, -15);
  bodyGroup.add(mesh(flatRect(lcdRect, -15), glass));
  bodyGroup.add(mesh(flatRect(tankRect, -16), dark));

  // The top surface, the rounded outer edge, and the dark inside of the wells
  const inner = grow(consoleRect, -CONSOLE.edge);
  const surface = mesh(
    flatWithHoles(roundedRectPoints(inner.x, inner.y, inner.w, inner.h, inner.r, 12), surfaceHoles.map((h) => grow(h.rect, h.R)), 0),
    metal,
  );
  surface.castShadow = true;
  const edge = mesh(outerEdgeGeometry(inner, CONSOLE.edge, BASE_Z), metal);
  edge.castShadow = true;
  bodyGroup.add(surface, edge, mesh(flatRect(inner, FLOOR_Z), dark));

  // Soft shadow on the background (the background colour itself stays flat)
  const shadowCatcher = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.ShadowMaterial({ opacity: 0.24 }));
  shadowCatcher.position.set(WORLD.width / 2, -WORLD.height / 2, BASE_Z);
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  // Polished silver screws in the corners of the tank bezel
  const screwMat = new THREE.MeshPhysicalMaterial({ color: '#f2f2f4', metalness: 1, roughness: 0.12, envMapIntensity: 1.2 });
  const slotMat = new THREE.MeshStandardMaterial({ color: '#181818', roughness: 0.8 });
  const addScrew = (x, y, z, angle) => {
    const r = 4.6;
    // a low dome facing the viewer
    const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), screwMat);
    dome.rotation.x = Math.PI / 2;
    dome.scale.set(1, 0.38, 1);
    dome.position.set(x, -y, z);
    dome.castShadow = true;
    const slot = new THREE.Mesh(new THREE.BoxGeometry(r * 1.4, 1, 0.6), slotMat);
    slot.position.set(x, -y, z + r * 0.36);
    slot.rotation.z = angle;
    bodyGroup.add(dome, slot);
  };
  const si = 3.6; // screw centres sit just outside the window's corners
  addScrew(TANK.x - si, TANK.y - si, -9, 0.4);
  addScrew(TANK.x + TANK.width + si, TANK.y - si, -9, 1.9);
  addScrew(TANK.x - si, TANK.y + TANK.height + si, -9, 2.6);
  addScrew(TANK.x + TANK.width + si, TANK.y + TANK.height + si, -9, 1.1);

  // Keys
  const keys = buttons.map((b, i) =>
    makeKey({ x: b.x, y: b.y, w: b.size, h: b.size, color: KEY_COLORS[i % 2], legend: legendTexture(i === 0 ? 'L' : 'R'), corner: 22, height: 42 }),
  );
  const resetKey = makeKey({ x: RESET_KEY.x, y: RESET_KEY.y, w: RESET_KEY.width, h: RESET_KEY.height, color: CREAM, legend: resetLegendTexture(), corner: RESET_KEY.height / 2 - 0.5, height: 36 });
  for (const k of [...keys, resetKey]) scene.add(k.group);

  function mesh(geo, mat) {
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    m.castShadow = false;
    return m;
  }

  function flatRect(r, z) {
    return flatWithHoles(roundedRectPoints(r.x, r.y, r.w, r.h, r.r), [], z);
  }

  // ---- sizing ----
  let needsRender = true;
  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    // The visible area, in world units (same mapping as the 2D view)
    const left = -view.offsetX / view.scale;
    const top = -view.offsetY / view.scale;
    const rect = { left, right: left + w / view.scale, top: -top, bottom: -(top + h / view.scale) };
    const cx = (rect.left + rect.right) / 2;
    const cy = rect.bottom - CAM_BELOW;
    camera.position.set(cx, cy, CAM_DISTANCE);
    camera.updateMatrixWorld();
    const near = 50;
    const far = 4000;
    const f = near / (CAM_DISTANCE - PLANE_Z);
    camera.projectionMatrix.makePerspective((rect.left - cx) * f, (rect.right - cx) * f, (rect.top - cy) * f, (rect.bottom - cy) * f, near, far);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    const sc = sun.shadow.camera;
    // generous bounds (in the light's own frame) so the whole console and
    // its shadow are always covered
    const span = Math.max(rect.right - rect.left, rect.top - rect.bottom) / 2 + 250;
    sc.left = -span;
    sc.right = span;
    sc.top = span;
    sc.bottom = -span;
    sc.near = 1;
    sc.far = 2000;
    sc.updateProjectionMatrix();
    sun.target.position.set((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2, 0);
    sun.position.set(sun.target.position.x - 300, sun.target.position.y + 420, 900);
    needsRender = true;
  }
  window.addEventListener('resize', () => requestAnimationFrame(resize));
  window.addEventListener('orientationchange', () => setTimeout(resize, 300));
  resize();

  // ---- per frame ----
  const PRESS_DEPTH = 4;
  return {
    // pressed: [left held, right held]; resetHeld: boolean
    update(pressed, resetHeld) {
      const all = [...keys, resetKey];
      const states = [...pressed, resetHeld];
      let moving = false;
      all.forEach((k, i) => {
        k.target = k.rest - (states[i] ? PRESS_DEPTH : 0);
        if (Math.abs(k.current - k.target) > 0.01) {
          k.current += (k.target - k.current) * 0.55; // quick, springy travel
          if (Math.abs(k.current - k.target) < 0.05) k.current = k.target;
          k.group.position.z = k.current;
          moving = true;
        }
      });
      if (moving || needsRender) {
        renderer.render(scene, camera);
        needsRender = false;
      }
    },
    resize,
  };
}
