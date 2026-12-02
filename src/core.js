
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ------------------------------------------------------------------ *
 *  NAMIIRO MART — shared art direction, layout and miniature helpers
 * ------------------------------------------------------------------ */

export const PALETTE = {
  ink:        0x1c2438,
  outline:    0x202a40,
  cream:      0xf8f1df,
  creamWarm:  0xffe9c8,
  creamShade: 0xe6dcc6,
  mint:       0x9fd9c3,
  mintDeep:   0x5fb6a5,
  teal:       0x3c9e9a,
  saltBlue:   0x83b7cf,
  skyBlue:    0x6f9fc4,
  indigo:     0x27365c,
  navy:       0x243250,
  peach:      0xffb384,
  coral:      0xef8f80,
  coralSoft:  0xf6b3a5,
  rose:       0xe98d9c,
  butter:     0xffdda4,
  warmLight:  0xffd9a0,
  warmWhite:  0xfff2d6,
  coolLight:  0xdff2ff,
  asphalt:    0x3c465a,
  asphaltWet: 0x2f394d,
  lineWhite:  0xf3f0e4,
  concrete:   0xc9c6b8,
  concreteHi: 0xe0ddce,
  concreteLo: 0xa9a89d,
  wood:       0xb78c62,
  woodDeep:   0x8a6247,
  sand:       0xead2a8,
  sandWet:    0xc8b087,
  sea:        0x4c9fba,
  seaDeep:    0x2e6e8f,
  foam:       0xfdfbf1,
  green:      0x6d9c72,
  greenDeep:  0x466b58,
  pink:       0xeaa8ad,
  yellow:     0xf3cf78,
  white:      0xfdfaf0,
  black:      0x202532,
};

export const LAYOUT = {
  base:        { size: 22, half: 11 },
  store:       { x0: -5.6, x1: 3.6, z0: -3.0, z1: 1.9, frontZ: 1.9, height: 4.15 },
  sidewalk:    { z0: 1.9, z1: 4.95, x0: -7.2, x1: 7.35 },
  parking:     { x0: 4.05, x1: 7.1, z0: 1.2, z1: 4.85 },
  roadFront:   { z0: 4.95, z1: 10.8 },
  roadSide:    { x0: 7.35, x1: 10.8 },
  crosswalk:   { x0: -0.9, x1: 3.7, z0: 5.1, z1: 10.7 },
  alley:       { x0: -7.45, x1: -5.75, z0: -3.0, z1: 2.1 },
  coast:       { waterX: -7.45, waterZ: -7.2 },
  lighthouse:  { x: -9.35, z: -9.2 },
};

export const FONT = '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif';

/* ------------------------------ toon ------------------------------ */

const gradient = (() => {
  const data = new Uint8Array([36, 96, 170, 242]);
  const t = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  t.minFilter = t.magFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
})();

const matCache = new Map();
const toonCache = new Map();

export function toon(color, opts = {}) {
  const { emissive = 0x000000, emissiveIntensity = 0, transparent = false, opacity = 1, side = THREE.FrontSide, map = null } = opts;
  const key = [color, emissive, emissiveIntensity, transparent, opacity, side, map ? map.uuid : '-'].join('|');
  if (toonCache.has(key)) return toonCache.get(key);
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient, emissive, emissiveIntensity, transparent, opacity, side, map });
  if (map) { m.map.colorSpace = THREE.SRGBColorSpace; }
  toonCache.set(key, m);
  return m;
}

export function basic(color, opts = {}) {
  const { transparent = false, opacity = 1, side = THREE.FrontSide, map = null, blending = THREE.NormalBlending, depthWrite = true, toneMapped = true } = opts;
  const key = ['b', color, transparent, opacity, side, map ? map.uuid : '-', blending, depthWrite, toneMapped].join('|');
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, transparent, opacity, side, map, blending, depthWrite, toneMapped });
  matCache.set(key, m);
  return m;
}

export function standard(color, opts = {}) {
  const { roughness = 0.7, metalness = 0.0, transparent = false, opacity = 1, envMapIntensity = 0.8, emissive = 0x000000, emissiveIntensity = 0, side = THREE.FrontSide, depthWrite = true } = opts;
  const key = ['s', color, roughness, metalness, transparent, opacity, envMapIntensity, emissive, emissiveIntensity, side, depthWrite].join('|');
  if (matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, transparent, opacity, envMapIntensity, emissive, emissiveIntensity, side, depthWrite });
  matCache.set(key, m);
  return m;
}

export function glass(color = 0xbfe6f0, opacity = 0.12) {
  return standard(color, { roughness: 0.12, metalness: 0.04, transparent: true, opacity, envMapIntensity: 0.55, side: THREE.DoubleSide, depthWrite: false });
}

/* --------------------------- geometry ----------------------------- */

const geoCache = new Map();
const boxGeoCache = new Map();

export function boxGeo(w, h, d) {
  const key = [w, h, d].join('|');
  if (!boxGeoCache.has(key)) boxGeoCache.set(key, new THREE.BoxGeometry(w, h, d));
  return boxGeoCache.get(key);
}

export function cylinderGeo(rt, rb, h, seg = 20) {
  const key = ['c', rt, rb, h, seg].join('|');
  if (!geoCache.has(key)) geoCache.set(key, new THREE.CylinderGeometry(rt, rb, h, seg));
  return geoCache.get(key);
}

export function roundedGeo(w, h, d, r = 0.08, seg = 2) {
  const key = ['r', w, h, d, r, seg].join('|');
  if (!geoCache.has(key)) geoCache.set(key, new RoundedBoxGeometry(w, h, d, seg, r));
  return geoCache.get(key);
}

// deterministic pseudo random
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/* --------------------------- outlines ----------------------------- */

const outlineMats = new Map();

export function addOutline(mesh, thickness = 0.018, color = PALETTE.outline) {
  const key = [thickness, color].join('|');
  let mat = outlineMats.get(key);
  if (!mat) {
    mat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(color) }, uThick: { value: thickness } },
      vertexShader: /* glsl */ `
        uniform float uThick;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vec3 n = normalize(normalMatrix * normal);
          mv.xyz += n * uThick;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        void main() { gl_FragColor = vec4(uColor, 1.0); }
      `,
      side: THREE.BackSide,
      depthWrite: true,
    });
    outlineMats.set(key, mat);
  }
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.castShadow = false;
  outline.receiveShadow = false;
  outline.frustumCulled = mesh.frustumCulled;
  mesh.add(outline);
  return outline;
}

/* ---------------------------- meshes ------------------------------ */

function setTransform(m, pos, rot, scale) {
  if (pos) m.position.set(pos[0] ?? 0, pos[1] ?? 0, pos[2] ?? 0);
  if (rot) m.rotation.set(rot[0] ?? 0, rot[1] ?? 0, rot[2] ?? 0);
  if (scale) m.scale.set(scale[0] ?? 1, scale[1] ?? 1, scale[2] ?? 1);
  return m;
}

export function addBox(parent, o = {}) {
  const { w = 1, h = 1, d = 1, color = 0xffffff, mat = null, pos = [0, 0, 0], rot = null, outline = 0, cast = true, receive = true, rounded = 0, name = '' } = o;
  const mesh = new THREE.Mesh(rounded ? roundedGeo(w, h, d, rounded) : boxGeo(w, h, d), mat || toon(color));
  setTransform(mesh, pos, rot);
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  if (name) mesh.name = name;
  if (outline) addOutline(mesh, outline);
  parent.add(mesh);
  return mesh;
}

export function addCyl(parent, o = {}) {
  const { rt = 0.2, rb = 0.2, h = 1, color = 0xffffff, mat = null, pos = [0, 0, 0], rot = null, seg = 20, outline = 0, cast = true, receive = true, name = '' } = o;
  const mesh = new THREE.Mesh(cylinderGeo(rt, rb, h, seg), mat || toon(color));
  setTransform(mesh, pos, rot);
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  if (name) mesh.name = name;
  if (outline) addOutline(mesh, outline);
  parent.add(mesh);
  return mesh;
}

export function addSphere(parent, o = {}) {
  const { r = 0.25, color = 0xffffff, mat = null, pos = [0, 0, 0], scale = null, seg = 16, outline = 0, cast = true, receive = true, name = '' } = o;
  const key = ['sph', seg].join('|');
  let g = geoCache.get(key);
  if (!g) { g = new THREE.SphereGeometry(1, seg, Math.max(8, Math.round(seg * 0.6))); geoCache.set(key, g); }
  const mesh = new THREE.Mesh(g, mat || toon(color));
  setTransform(mesh, pos, null, scale ? [r * (scale[0] ?? 1), r * (scale[1] ?? 1), r * (scale[2] ?? 1)] : [r, r, r]);
  mesh.castShadow = cast; mesh.receiveShadow = receive;
  if (name) mesh.name = name;
  if (outline) addOutline(mesh, outline);
  parent.add(mesh);
  return mesh;
}

export function addPlane(parent, o = {}) {
  const { w = 1, h = 1, color = 0xffffff, mat = null, pos = [0, 0, 0], rot = [-Math.PI / 2, 0, 0], receive = true, name = '' } = o;
  const key = ['pl', w, h].join('|');
  let g = geoCache.get(key);
  if (!g) { g = new THREE.PlaneGeometry(w, h); geoCache.set(key, g); }
  const mesh = new THREE.Mesh(g, mat || basic(color));
  setTransform(mesh, pos, rot);
  mesh.receiveShadow = receive;
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

export function addTexturedPlane(parent, o = {}) {
  const { w = 1, h = 1, tex, emissive = 0, pos = [0, 0, 0], rot = [0, 0, 0], side = THREE.FrontSide, transparent = false, opacity = 1, lit = false, name = '' } = o;
  const m = lit ? new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: emissive, roughness: 0.6, side }) : new THREE.MeshBasicMaterial({ map: tex, side, transparent, opacity });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  setTransform(mesh, pos, rot);
  if (name) mesh.name = name;
  parent.add(mesh);
  return mesh;
}

/* --------------------------- textures ----------------------------- */

let MAX_ANISO = 8;
export function setMaxAnisotropy(v) { MAX_ANISO = v; }

export function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = MAX_ANISO;
  tex.needsUpdate = true;
  return tex;
}

export function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

const glowTex = (() => {
  let t = null;
  return () => {
    if (t) return t;
    t = canvasTexture(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(255,255,255,0.65)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.16)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    });
    return t;
  };
})();

export function addGlow(parent, o = {}) {
  const { color = 0xffd9a0, size = 1, pos = [0, 0, 0], opacity = 0.7, scale = null } = o;
  const mat = new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const s = new THREE.Sprite(mat);
  s.position.set(pos[0], pos[1], pos[2]);
  s.scale.set(scale ? scale[0] : size, scale ? scale[1] : size, 1);
  s.renderOrder = 5;
  parent.add(s);
  return s;
}

export function addBeam(parent, o = {}) {
  const { color = 0xffe3b0, length = 6, width = 1.4, pos = [0, 0, 0], rot = [0, 0, 0], opacity = 0.18 } = o;
  const geo = new THREE.PlaneGeometry(length, width);
  const mat = new THREE.MeshBasicMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.renderOrder = 4;
  parent.add(mesh);
  return mesh;
}

/* ------------------------- sign / poster -------------------------- */

export function signTexture(o = {}) {
  const {
    width = 1200, height = 340,
    bg = '#f8f1df', bg2 = null, fg = '#26324c', accent = '#ef8f80',
    title = '', subtitle = '', note = '', titleSize = 140, subtitleSize = 36, noteSize = 28,
    variant = 'mart', border = true,
  } = o;
  return canvasTexture(width, height, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, bg); g.addColorStop(1, bg2 || bg);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    if (border) {
      ctx.strokeStyle = 'rgba(38,50,76,0.14)'; ctx.lineWidth = 10;
      roundRectPath(ctx, 10, 10, w - 20, h - 20, 26); ctx.stroke();
    }
    if (variant === 'mart') {
      // sleepy sun over waves
      const cx = width * 0.10, cy = height * 0.44, r = height * 0.20;
      ctx.fillStyle = '#f3a285';
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = accent;
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, Math.PI, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5fa9a4'; ctx.lineWidth = 9;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(cx - r * 1.35, cy + 18 + i * 18);
        ctx.quadraticCurveTo(cx, cy + 30 + i * 18, cx + r * 1.35, cy + 12 + i * 18);
        ctx.stroke();
      }
    }
    if (variant === 'fireworks') {
      const r = rng(11);
      for (let i = 0; i < 24; i++) {
        const x = w * (0.08 + 0.84 * r()), y = h * (0.08 + 0.58 * r());
        ctx.strokeStyle = ['#f2b06f', '#f29a9b', '#8ec9cf', '#f7dc9c'][i % 4];
        ctx.lineWidth = 2 + r() * 2;
        ctx.beginPath(); ctx.arc(x, y, 4 + r() * 22, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (title) {
      ctx.fillStyle = fg;
      ctx.font = '700 ' + titleSize + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(title, width * 0.54, height * 0.45);
    }
    if (subtitle) {
      ctx.fillStyle = fg; ctx.globalAlpha = 0.82;
      ctx.font = '600 ' + subtitleSize + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(subtitle, width * 0.54, height * 0.70);
      ctx.globalAlpha = 1;
    }
    if (note) {
      ctx.fillStyle = fg; ctx.globalAlpha = 0.6;
      ctx.font = '500 ' + noteSize + 'px ' + FONT;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(note, width * 0.54, height * 0.87);
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = accent; ctx.globalAlpha = 0.75;
    ctx.fillRect(width * 0.055, height * 0.80, width * 0.08, 5);
    ctx.globalAlpha = 1;
  });
}

export function posterTexture(o = {}) {
  const {
    width = 400, height = 560, variant = 'fireworks',
    top = '#283a62', bottom = '#ef9a8b', accent = '#ffe3b0', title = '', subtitle = '', footer = '',
  } = o;
  return canvasTexture(width, height, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    if (variant === 'fireworks') {
      const R = rng(71);
      for (let i = 0; i < 9; i++) {
        const x = 30 + R() * (w - 60), y = 30 + R() * h * 0.55, rr = 8 + R() * 34;
        ctx.strokeStyle = ['#f6d68d', '#f6a8a2', '#a8d7d6', '#f9f0d5'][i % 4];
        ctx.lineWidth = 2;
        for (let k = 0; k < 10; k++) {
          const a = (k / 10) * Math.PI * 2;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); ctx.stroke();
          ctx.beginPath(); ctx.arc(x + Math.cos(a) * rr, y + Math.sin(a) * rr, 2, 0, Math.PI * 2); ctx.fillStyle = ctx.strokeStyle; ctx.fill();
        }
      }
      // ocean silhouette
      ctx.fillStyle = 'rgba(25,39,66,0.78)'; ctx.fillRect(0, h * 0.72, w, h * 0.28);
      ctx.strokeStyle = 'rgba(250,230,190,0.5)'; ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, h * 0.78 + i * 26); ctx.bezierCurveTo(w * 0.3, h * 0.74 + i * 26, w * 0.7, h * 0.82 + i * 26, w, h * 0.77 + i * 26); ctx.stroke(); }
    } else if (variant === 'festival') {
      ctx.fillStyle = 'rgba(255,240,210,0.12)';
      for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.arc(w * 0.5, h * 0.35, 20 + i * 18, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#f8eddb'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.34, 80, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e98d8b'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.34, 62, Math.PI, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f8eddb'; ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(20 + i * 68, h * 0.32); ctx.lineTo(20 + i * 68, h * 0.52); ctx.stroke(); }
      ctx.fillStyle = 'rgba(28,38,62,0.15)'; ctx.fillRect(0, h * 0.7, w, h * 0.3);
    } else if (variant === 'ice') {
      ctx.fillStyle = '#f8edd8'; ctx.fillRect(0, 0, w, h);
      const R = rng(27);
      for (let i = 0; i < 7; i++) {
        const x = 40 + R() * (w - 80), y = 50 + R() * (h * 0.66);
        ctx.fillStyle = ['#f3b5ad', '#9cd6c6', '#f7d890', '#aecde2'][i % 4];
        roundRectPath(ctx, x, y, 54 + R() * 28, 46 + R() * 22, 18); ctx.fill();
      }
      ctx.fillStyle = '#33425f'; ctx.fillRect(0, h * 0.74, w, h * 0.26);
    } else if (variant === 'beach') {
      ctx.fillStyle = '#f8eedb'; ctx.fillRect(0, 0, w, h * 0.55);
      ctx.fillStyle = '#8dc6cf'; ctx.fillRect(0, h * 0.55, w, h * 0.45);
      ctx.fillStyle = '#f5c98f'; ctx.beginPath(); ctx.arc(w * 0.5, h * 0.48, 74, Math.PI, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#f7f2e2'; ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(0, h * 0.64 + i * 32); ctx.bezierCurveTo(w * 0.3, h * 0.6 + i * 32, w * 0.7, h * 0.7 + i * 32, w, h * 0.63 + i * 32); ctx.stroke(); }
    }

    // paper grain + border
    const grd = ctx.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, 'rgba(255,255,255,0.10)'); grd.addColorStop(1, 'rgba(0,0,0,0.08)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(250,240,220,0.8)'; ctx.lineWidth = 8; ctx.strokeRect(4, 4, w - 8, h - 8);

    ctx.textAlign = 'center';
    if (title) {
      ctx.fillStyle = '#fff8e9';
      ctx.font = '700 64px ' + FONT;
      ctx.shadowColor = 'rgba(20,26,46,0.35)'; ctx.shadowBlur = 10;
      ctx.fillText(title, w / 2, h * 0.83);
      ctx.shadowBlur = 0;
    }
    if (subtitle) {
      ctx.fillStyle = '#fff5de'; ctx.globalAlpha = 0.9;
      ctx.font = '600 28px ' + FONT;
      ctx.fillText(subtitle, w / 2, h * 0.90);
      ctx.globalAlpha = 1;
    }
    if (footer) {
      ctx.fillStyle = '#fff5de'; ctx.globalAlpha = 0.65;
      ctx.font = '500 18px ' + FONT;
      ctx.fillText(footer, w / 2, h * 0.955);
      ctx.globalAlpha = 1;
    }
  });
}

/* --------------------------- materials ---------------------------- */

export const MAT = {
  cream: () => toon(PALETTE.cream),
  mint: () => toon(PALETTE.mint),
  white: () => toon(PALETTE.white),
  glass: () => glass(),
  metal: () => standard(0xaebac5, { roughness: 0.34, metalness: 0.65, envMapIntensity: 1.0 }),
  darkMetal: () => standard(0x3c4654, { roughness: 0.5, metalness: 0.5 }),
  wood: () => toon(PALETTE.wood),
  darkWood: () => toon(PALETTE.woodDeep),
  warmGlow: () => basic(0xffe4b5, { toneMapped: false }),
  coolGlow: () => basic(0xe8f8ff, { toneMapped: false }),
  neonMint: () => basic(0x9df7d4, { toneMapped: false }),
  neonPink: () => basic(0xffb9cd, { toneMapped: false }),
};

/* ----------------------------- misc ------------------------------- */

export function shadowAll(obj, cast = true, receive = true) {
  obj.traverse((o) => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
  return obj;
}

export function disposeGroup(group) {
  group.traverse((o) => {
    if (o.isMesh) {
      if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose();
      if (o.material && !o.material.userData.keep) o.material.dispose();
    }
  });
}

export function makeWavyFlag(width, height, segments = 16) {
  const g = new THREE.PlaneGeometry(width, height, segments, 4);
  g.userData.base = g.attributes.position.array.slice();
  return g;
}

export function updateWavyFlag(mesh, time, amp = 0.06, speed = 2.0, axis = 0) {
  const base = mesh.geometry.userData.base;
  if (!base) return;
  const pos = mesh.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = base[i * 3], y = base[i * 3 + 1];
    const k = (x / (mesh.geometry.parameters.width || 1)) + 0.5;
    pos.array[i * 3 + 2] = Math.sin(time * speed + k * 5.0 + y * 2.0) * amp * k;
  }
  pos.needsUpdate = true;
}

export function makeGlowSprite(color, size, opacity = 0.7) {
  return new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
}

export { THREE };
