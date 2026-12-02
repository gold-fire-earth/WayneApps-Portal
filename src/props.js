/* =====================================================================
 *  PROPS — life around the mart: kei truck, bicycle, surfboard, vending
 *  machine, bins, bulletin board, AC units, coastal pines, beach things.
 *  Owned by props-artist. Imports only 'three' and './core.js'.
 * ===================================================================== */

import * as THREE from 'three';
import {
  PALETTE, LAYOUT, FONT, rng,
  toon, standard, basic, glass,
  addBox, addCyl, addSphere, addPlane, addTexturedPlane, addGlow, addBeam,
  canvasTexture, roundRectPath, posterTexture,
  cylinderGeo, boxGeo, makeWavyFlag, updateWavyFlag,
} from './core.js';

/* ---------------------------------------------------------------- *
 *  shared scratch / geometry caches (created once, never per frame)
 * ---------------------------------------------------------------- */

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const _dir = new THREE.Vector3();
const _origin = new THREE.Vector3();

const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 7);
const SPOKE = new THREE.BoxGeometry(0.015, 0.52, 0.015);

const torusCache = new Map();
function torus(r, tube, rad = 5, tub = 16, arc = Math.PI * 2) {
  const k = r + '|' + tube + '|' + rad + '|' + tub + '|' + arc;
  let g = torusCache.get(k);
  if (!g) { g = new THREE.TorusGeometry(r, tube, rad, tub, arc); torusCache.set(k, g); }
  return g;
}

const circleCache = new Map();
function circle(r, seg = 24) {
  const k = r + '|' + seg;
  let g = circleCache.get(k);
  if (!g) { g = new THREE.CircleGeometry(r, seg); circleCache.set(k, g); }
  return g;
}

const ringCache = new Map();
function ringGeo(r0, r1, seg = 24) {
  const k = r0 + '|' + r1 + '|' + seg;
  let g = ringCache.get(k);
  if (!g) { g = new THREE.RingGeometry(r0, r1, seg); ringCache.set(k, g); }
  return g;
}

let _boardGeo = null;
function boardGeometry() {
  if (_boardGeo) return _boardGeo;
  const s = new THREE.Shape();
  s.moveTo(0, 1.04);
  s.bezierCurveTo(0.19, 0.93, 0.26, 0.34, 0.24, -0.26);
  s.bezierCurveTo(0.23, -0.73, 0.13, -1.0, 0, -1.03);
  s.bezierCurveTo(-0.13, -1.0, -0.23, -0.73, -0.24, -0.26);
  s.bezierCurveTo(-0.26, 0.34, -0.19, 0.93, 0, 1.04);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 0.055, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.018,
    bevelSegments: 2, curveSegments: 12,
  });
  g.translate(0, 0, -0.0275);
  g.computeVertexNormals();
  _boardGeo = g;
  return g;
}

let _leashGeo = null;
function leashGeometry() {
  if (_leashGeo) return _leashGeo;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.98, 0.02),
    new THREE.Vector3(0.06, -1.05, 0.18),
    new THREE.Vector3(0.26, -1.02, 0.22),
    new THREE.Vector3(0.44, -1.03, 0.06),
    new THREE.Vector3(0.5, -1.02, -0.1),
  ]);
  _leashGeo = new THREE.TubeGeometry(curve, 14, 0.011, 5, false);
  return _leashGeo;
}

let _goreGeo = null;
function goreGeometry() {
  if (!_goreGeo) _goreGeo = new THREE.SphereGeometry(1, 10, 8, 0, (Math.PI * 2) / 3);
  return _goreGeo;
}

/* tube between two points (shared unit cylinder) */
function tube(parent, a, b, r, mat, cast = true) {
  const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2];
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
  const m = new THREE.Mesh(UNIT_CYL, mat);
  m.scale.set(r, len, r);
  m.position.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  _dir.set(dx / len, dy / len, dz / len);
  m.quaternion.setFromUnitVectors(UP, _dir);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function flatDisc(parent, r, mat, pos, seg = 24) {
  const m = new THREE.Mesh(circle(r, seg), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.set(pos[0], pos[1], pos[2]);
  m.receiveShadow = false;
  parent.add(m);
  return m;
}

/* ---------------------------------------------------------------- *
 *  colours
 * ---------------------------------------------------------------- */

const COL = {
  truck: 0xb6e2eb,
  truckShade: 0x9ccfdd,
  truckRoof: 0xf7f1e2,
  tire: 0x303848,
  hub: 0xe9e2ce,
  darkInk: 0x33425b,
  bike: 0xeaa694,
  bikeCream: 0xf7f0de,
  wicker: 0xd9b98b,
  board: 0xfbf3e2,
  boardCoral: 0xef9a86,
  boardMint: 0x9ccfbe,
  pineTrunk: 0x8a6448,
  pineDark: 0x4a7159,
  pineMid: 0x6d9c72,
  pineLight: 0x97c08d,
  pot: 0xd48f7d,
  potMint: 0x9ccfba,
  soil: 0x5d4a3e,
  metal: 0xb9c6cc,
  acBody: 0xe1e3d7,
  acShade: 0xbfc3b6,
  cream: 0xf7f0de,
};

/* =====================================================================
 *  createProps
 * ===================================================================== */

export function createProps(ctx = {}) {
  const group = new THREE.Group();
  group.name = 'props';
  const scene = ctx.scene || null;

  const grounds = [];
  let fitted = false;

  const anim = {
    trees: [],      // { node, rz, rx, amp, sp, ph }
    posters: [],    // { mesh, rz, ph }
    drips: [],      // { mesh, x, z, y0, fall, speed, ph, r }
    ripples: [],    // { mesh, mat, x, z, ph, speed, r0, r1 }
    glows: [],      // { mat, base, amp, sp, ph }
    chimes: [],     // { node, ph }
    fans: [],       // { node, sp }
    flags: [],      // { mesh, amp, sp }
  };

  /* ---------------- shared materials ---------------- */

  const M = {
    ink: toon(COL.darkInk),
    cream: toon(COL.cream),
    chrome: standard(0xb9c6cc, { roughness: 0.32, metalness: 0.62 }),
    darkMetal: standard(0x4a5560, { roughness: 0.52, metalness: 0.4 }),
    wood: toon(COL.pineTrunk),
    woodDeep: toon(0x6f4f3a),
    water: basic(0xdaf4fb, { transparent: true, opacity: 0.75, toneMapped: false }),
    wet: basic(0x53667a, { transparent: true, opacity: 0.26, depthWrite: false }),
    sheen: basic(0xcfeef6, { transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
  };

  /* ------------------------------------------------------------------ *
   *  textures
   * ------------------------------------------------------------------ */

  function texVending() {
    return canvasTexture(512, 1024, (ctx2, w, h) => {
      // body: pastel blue with a cream frame
      const g = ctx2.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#93c9d9');
      g.addColorStop(1, '#6fadc4');
      ctx2.fillStyle = g; ctx2.fillRect(0, 0, w, h);
      ctx2.fillStyle = '#f8f0dc';
      ctx2.fillRect(0, 0, 22, h);
      ctx2.fillRect(w - 22, 0, 22, h);
      ctx2.strokeStyle = 'rgba(38,56,80,0.28)'; ctx2.lineWidth = 6;
      ctx2.strokeRect(26, 26, w - 52, h - 52);

      // header plate
      ctx2.fillStyle = '#fbf2dc';
      roundRectPath(ctx2, 40, 36, w - 80, 106, 14); ctx2.fill();
      ctx2.strokeStyle = '#e0b98f'; ctx2.lineWidth = 4;
      roundRectPath(ctx2, 46, 42, w - 92, 94, 10); ctx2.stroke();

      ctx2.strokeStyle = '#4f9a95'; ctx2.lineWidth = 7;
      for (let i = 0; i < 3; i++) {
        ctx2.beginPath();
        ctx2.moveTo(58, 74 + i * 22);
        ctx2.quadraticCurveTo(88, 58 + i * 22, 118, 74 + i * 22);
        ctx2.stroke();
      }
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
      ctx2.fillStyle = '#2c3d57';
      ctx2.font = '700 62px ' + FONT;
      ctx2.fillText('海风', w / 2 + 30, 82);
      ctx2.fillStyle = '#6f8f9c';
      ctx2.font = '700 20px ' + FONT;
      ctx2.fillText('C O L D   D R I N K S', w / 2 + 30, 122);

      // display window with a dark frame
      const dx = 38, dy = 164, dw = w - 76, dh = 404;
      ctx2.fillStyle = '#2c3b52';
      roundRectPath(ctx2, dx - 12, dy - 12, dw + 24, dh + 24, 12); ctx2.fill();
      ctx2.fillStyle = '#fff4d8';
      ctx2.fillRect(dx, dy, dw, dh);

      ctx2.save();
      roundRectPath(ctx2, dx, dy, dw, dh, 6); ctx2.clip();

      const cols = 3, rows = 3;
      const cw = dw / cols, ch = dh / rows;
      const drinkColors = ['#e8776a', '#f0b552', '#4fb8a2', '#5d93c4', '#d9758f', '#93b64c',
        '#ef9a5e', '#4fa9b8', '#d4627a'];
      for (let rr = 1; rr < rows; rr++) {
        ctx2.fillStyle = 'rgba(190,160,110,0.45)';
        ctx2.fillRect(dx, dy + (rr * dh) / rows - 4, dw, 8);
      }
      for (let rr = 0; rr < rows; rr++) {
        for (let c = 0; c < cols; c++) {
          const k = rr * cols + c;
          const cx = dx + cw * (c + 0.5);
          const cy = dy + ch * (rr + 0.5) - 10;
          const color = drinkColors[k];
          ctx2.save();
          if (k % 2 === 0) {
            // can
            ctx2.fillStyle = color;
            roundRectPath(ctx2, cx - 27, cy - 46, 54, 108, 9); ctx2.fill();
            ctx2.strokeStyle = 'rgba(40,50,70,0.5)'; ctx2.lineWidth = 3;
            roundRectPath(ctx2, cx - 27, cy - 46, 54, 108, 9); ctx2.stroke();
            ctx2.fillStyle = 'rgba(255,255,255,0.55)';
            ctx2.fillRect(cx - 16, cy - 36, 10, 84);
            ctx2.fillStyle = '#e7ebe6';
            ctx2.beginPath(); ctx2.ellipse(cx, cy - 48, 27, 6, 0, 0, Math.PI * 2); ctx2.fill();
            ctx2.fillStyle = '#fff6e0';
            ctx2.fillRect(cx - 27, cy + 6, 54, 22);
          } else {
            // bottle
            ctx2.fillStyle = color;
            roundRectPath(ctx2, cx - 21, cy - 52, 42, 118, 14); ctx2.fill();
            ctx2.strokeStyle = 'rgba(40,50,70,0.4)'; ctx2.lineWidth = 3;
            roundRectPath(ctx2, cx - 21, cy - 52, 42, 118, 14); ctx2.stroke();
            ctx2.fillStyle = 'rgba(255,255,255,0.5)';
            ctx2.fillRect(cx - 12, cy - 38, 9, 88);
            ctx2.fillStyle = '#fbf5e4';
            ctx2.fillRect(cx - 11, cy - 78, 22, 26);
            ctx2.fillStyle = color;
            roundRectPath(ctx2, cx - 9, cy - 84, 18, 10, 3); ctx2.fill();
            ctx2.fillStyle = '#fff6e0';
            ctx2.fillRect(cx - 21, cy + 10, 42, 22);
          }
          ctx2.restore();

          // price tag
          ctx2.fillStyle = '#2c3b52';
          roundRectPath(ctx2, cx - 38, dy + (ch * (rr + 1)) - 40, 76, 28, 5); ctx2.fill();
          ctx2.fillStyle = '#ffd98f';
          ctx2.font = '700 20px ' + FONT;
          ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
          ctx2.fillText('¥' + (110 + (k % 5) * 10), cx, dy + (ch * (rr + 1)) - 25);
        }
      }
      ctx2.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx2.lineWidth = 30;
      ctx2.beginPath();
      ctx2.moveTo(dx + 24, dy + dh - 12);
      ctx2.lineTo(dx + 170, dy + 12);
      ctx2.stroke();
      ctx2.restore();

      // button row
      const shelfY = 590;
      ctx2.fillStyle = 'rgba(43,58,78,0.28)';
      roundRectPath(ctx2, 34, shelfY, 444, 76, 10); ctx2.fill();
      const btnColors = ['#e8645c', '#58b9a6', '#f0c45c', '#5b93c3', '#e08aa0', '#a8bd5c'];
      for (let i = 0; i < 6; i++) {
        const bx = 62 + i * 52;
        ctx2.fillStyle = btnColors[i];
        ctx2.beginPath(); ctx2.arc(bx, shelfY + 24, 17, 0, Math.PI * 2); ctx2.fill();
        ctx2.strokeStyle = 'rgba(35,48,68,0.6)'; ctx2.lineWidth = 3; ctx2.stroke();
      }
      ctx2.fillStyle = '#22303f';
      roundRectPath(ctx2, 372, shelfY + 10, 96, 54, 8); ctx2.fill();
      ctx2.fillStyle = '#a7f0d9'; ctx2.font = '700 34px ' + FONT;
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
      ctx2.fillText('¥130', 420, shelfY + 38);

      // coin / bill panel
      const cpy = 682;
      ctx2.fillStyle = '#5d8fa0';
      roundRectPath(ctx2, 34, cpy, 444, 100, 10); ctx2.fill();
      ctx2.fillStyle = '#22303f';
      roundRectPath(ctx2, 62, cpy + 20, 150, 18, 6); ctx2.fill();
      ctx2.fillStyle = '#e8f6f4'; ctx2.font = '700 20px ' + FONT;
      ctx2.textAlign = 'left'; ctx2.textBaseline = 'middle';
      ctx2.fillText('纸币', 62, cpy + 62);
      ctx2.fillStyle = '#22303f';
      roundRectPath(ctx2, 264, cpy + 16, 18, 54, 6); ctx2.fill();
      ctx2.fillStyle = '#e8f6f4';
      ctx2.fillText('硬币', 244, cpy + 84);
      ctx2.fillStyle = '#c9e2e5';
      roundRectPath(ctx2, 340, cpy + 16, 112, 62, 8); ctx2.fill();
      ctx2.fillStyle = '#22303f';
      roundRectPath(ctx2, 354, cpy + 30, 84, 34, 6); ctx2.fill();
      ctx2.fillStyle = '#4d6570'; ctx2.font = '700 18px ' + FONT;
      ctx2.textAlign = 'center';
      ctx2.fillText('找零', 396, cpy + 48);

      // pickup flap
      const py = 800;
      ctx2.fillStyle = '#26354a';
      roundRectPath(ctx2, 40, py, 432, 126, 12); ctx2.fill();
      ctx2.fillStyle = '#5d8fa0';
      roundRectPath(ctx2, 40, py, 432, 34, 10); ctx2.fill();
      ctx2.fillStyle = '#f8f0dc'; ctx2.font = '700 28px ' + FONT;
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
      ctx2.fillText('出 钞 口', w / 2, py + 20);
      ctx2.fillStyle = '#8fb9bd'; ctx2.font = '700 26px ' + FONT;
      ctx2.fillText('冰爽', w / 2, py + 84);

      // bottom vent
      for (let i = 0; i < 5; i++) {
        ctx2.fillStyle = 'rgba(30,48,66,0.35)';
        ctx2.fillRect(90, 964 + i * 11, 332, 4);
      }
    });
  }

  function texVendingSide() {
    return canvasTexture(256, 256, (ctx2, w, h) => {
      ctx2.fillStyle = '#8ec5d6'; ctx2.fillRect(0, 0, w, h);
      ctx2.fillStyle = '#fbf2dc';
      roundRectPath(ctx2, 22, 40, w - 44, 150, 16); ctx2.fill();
      ctx2.strokeStyle = '#e0b98f'; ctx2.lineWidth = 5;
      roundRectPath(ctx2, 30, 48, w - 60, 134, 12); ctx2.stroke();
      ctx2.strokeStyle = '#4f9a95'; ctx2.lineWidth = 6;
      for (let i = 0; i < 2; i++) {
        ctx2.beginPath();
        ctx2.moveTo(66, 82 + i * 26);
        ctx2.quadraticCurveTo(96, 66 + i * 26, 126, 82 + i * 26);
        ctx2.stroke();
      }
      ctx2.fillStyle = '#2c3d57';
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
      ctx2.font = '700 52px ' + FONT;
      ctx2.fillText('海风', w / 2 + 26, 96);
      ctx2.fillStyle = '#6f8f9c';
      ctx2.font = '700 18px ' + FONT;
      ctx2.fillText('C O L D', w / 2 + 26, 140);
      ctx2.fillStyle = '#3f6f7c';
      ctx2.font = '700 22px ' + FONT;
      ctx2.fillText('梧桐街 2 号', w / 2, 216);
    });
  }

  function texCork() {
    return canvasTexture(512, 384, (ctx2, w, h) => {
      ctx2.fillStyle = '#cba97c'; ctx2.fillRect(0, 0, w, h);
      const R = rng(31);
      for (let i = 0; i < 1200; i++) {
        const x = R() * w, y = R() * h, s = 1 + R() * 3;
        ctx2.fillStyle = ['rgba(150,110,70,0.35)', 'rgba(242,216,172,0.4)', 'rgba(118,84,52,0.3)'][i % 3];
        ctx2.fillRect(x, y, s, s);
      }
      ctx2.strokeStyle = 'rgba(255,244,220,0.35)'; ctx2.lineWidth = 8;
      ctx2.strokeRect(6, 6, w - 12, h - 12);
    });
  }

  function texBin(label, accent, kind) {
    return canvasTexture(256, 192, (ctx2, w, h) => {
      ctx2.fillStyle = '#fbf5e6'; ctx2.fillRect(0, 0, w, h);
      ctx2.strokeStyle = accent; ctx2.lineWidth = 10;
      ctx2.strokeRect(7, 7, w - 14, h - 14);

      ctx2.save();
      ctx2.translate(46, 96);
      ctx2.fillStyle = accent;
      ctx2.strokeStyle = '#3d4a5e';
      ctx2.lineWidth = 4;
      if (kind === 'burn') {
        ctx2.beginPath();
        ctx2.moveTo(0, -34);
        ctx2.bezierCurveTo(19, -12, 16, 2, 10, 12);
        ctx2.bezierCurveTo(22, 6, 24, 18, 14, 30);
        ctx2.bezierCurveTo(0, 40, -16, 32, -18, 14);
        ctx2.bezierCurveTo(-20, -2, -6, -12, 0, -34);
        ctx2.closePath(); ctx2.fill(); ctx2.stroke();
        ctx2.fillStyle = '#fdf2d8';
        ctx2.beginPath(); ctx2.ellipse(0, 18, 7, 10, 0, 0, Math.PI * 2); ctx2.fill();
      } else if (kind === 'can') {
        ctx2.beginPath(); ctx2.rect(-16, -28, 32, 58); ctx2.fill(); ctx2.stroke();
        ctx2.fillStyle = '#fdf2d8';
        ctx2.fillRect(-16, -10, 32, 15);
        ctx2.strokeStyle = '#3d4a5e';
        ctx2.beginPath(); ctx2.ellipse(0, -28, 16, 4, 0, 0, Math.PI * 2); ctx2.stroke();
      } else {
        // plastic bottle
        ctx2.beginPath();
        ctx2.moveTo(-9, -36); ctx2.lineTo(9, -36); ctx2.lineTo(9, -22);
        ctx2.quadraticCurveTo(18, -12, 18, 14);
        ctx2.quadraticCurveTo(18, 30, 0, 30);
        ctx2.quadraticCurveTo(-18, 30, -18, 14);
        ctx2.quadraticCurveTo(-18, -12, -9, -22);
        ctx2.closePath(); ctx2.fill(); ctx2.stroke();
        ctx2.fillStyle = '#fdf2d8';
        ctx2.fillRect(-14, 0, 28, 12);
        ctx2.fillStyle = '#3d4a5e';
        ctx2.fillRect(-10, -40, 20, 6);
      }
      ctx2.restore();

      ctx2.fillStyle = '#2f3d54';
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
      ctx2.font = '700 52px ' + FONT;
      ctx2.fillText(label, 158, 80);
      ctx2.fillStyle = '#7a8698';
      ctx2.font = '600 17px ' + FONT;
      ctx2.fillText('木犀便利店', 158, 132);
    });
  }

  function texGrille() {
    return canvasTexture(256, 256, (ctx2, w, h) => {
      ctx2.clearRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      ctx2.fillStyle = '#d3d7c9';
      ctx2.beginPath(); ctx2.arc(cx, cy, 120, 0, Math.PI * 2); ctx2.fill();
      ctx2.strokeStyle = 'rgba(80,95,96,0.55)';
      ctx2.lineWidth = 4;
      for (let i = 1; i <= 4; i++) {
        ctx2.beginPath(); ctx2.arc(cx, cy, i * 23, 0, Math.PI * 2); ctx2.stroke();
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        ctx2.beginPath();
        ctx2.moveTo(cx + Math.cos(a) * 26, cy + Math.sin(a) * 26);
        ctx2.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
        ctx2.stroke();
      }
      ctx2.fillStyle = '#7f8b84';
      ctx2.beginPath(); ctx2.arc(cx, cy, 22, 0, Math.PI * 2); ctx2.fill();
      ctx2.strokeStyle = 'rgba(60,72,74,0.7)'; ctx2.lineWidth = 7;
      ctx2.beginPath(); ctx2.arc(cx, cy, 120, 0, Math.PI * 2); ctx2.stroke();
    });
  }

  function texIceFlag() {
    return canvasTexture(256, 160, (ctx2, w, h) => {
      ctx2.fillStyle = '#fdf4e2'; ctx2.fillRect(0, 0, w, h);
      ctx2.fillStyle = '#9ccfbe';
      ctx2.fillRect(0, 0, w, 26);
      ctx2.fillStyle = '#f2a08e';
      ctx2.beginPath(); ctx2.arc(52, 66, 30, 0, Math.PI * 2); ctx2.fill();
      ctx2.fillStyle = '#f7d890';
      ctx2.beginPath(); ctx2.arc(52, 66, 18, 0, Math.PI * 2); ctx2.fill();
      ctx2.fillStyle = '#33435c';
      ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
      ctx2.font = '700 52px ' + FONT;
      ctx2.fillText('雪糕', 148, 66);
      ctx2.fillStyle = '#e08d7f';
      ctx2.font = '600 24px ' + FONT;
      ctx2.fillText('冰爽', 148, 118);
    });
  }

  function texIceTop() {
    return canvasTexture(256, 256, (ctx2, w, h) => {
      ctx2.fillStyle = '#eef6f4'; ctx2.fillRect(0, 0, w, h);
      const R = rng(57);
      const cols = ['#f2a08e', '#9fd9c6', '#f6d58e', '#a9c9e6', '#e8b0c0', '#d9dfa0'];
      for (let i = 0; i < 6; i++) {
        const x = 16 + (i % 3) * 78, y = 18 + Math.floor(i / 3) * 112;
        ctx2.fillStyle = cols[i];
        roundRectPath(ctx2, x, y, 66, 88, 14); ctx2.fill();
        ctx2.fillStyle = 'rgba(255,255,255,0.65)';
        roundRectPath(ctx2, x + 10, y + 8, 46, 20, 8); ctx2.fill();
        ctx2.fillStyle = '#43566a';
        ctx2.font = '600 16px ' + FONT;
        ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
        ctx2.fillText('¥' + (160 + i * 20), x + 33, y + 66);
      }
      ctx2.strokeStyle = 'rgba(120,150,150,0.4)'; ctx2.lineWidth = 6;
      ctx2.strokeRect(4, 4, w - 8, h - 8);
    });
  }

  const TEX = {
    vending: texVending(),
    vendingSide: texVendingSide(),
    cork: texCork(),
    binBurn: texBin('可燃', '#ef9a86', 'burn'),
    binCan: texBin('金属', '#f2b58a', 'can'),
    binPlastic: texBin('塑料', '#5fb6a5', 'plastic'),
    grille: texGrille(),
    iceFlag: texIceFlag(),
    iceTop: texIceTop(),
  };

  /* ------------------------------------------------------------------ *
   *  TRUCK — light-blue kei truck parked nose-in
   * ------------------------------------------------------------------ */

  function buildTruck() {
    const g = new THREE.Group();
    const body = toon(COL.truck, { emissive: 0x17333f, emissiveIntensity: 0.4 });
    const bodyShade = toon(COL.truckShade, { emissive: 0x122b36, emissiveIntensity: 0.35 });
    const roofMat = toon(COL.truckRoof);
    const tire = toon(COL.tire);
    const hub = toon(0xf2ecdb);
    const winMat = standard(0x76a0b8, { roughness: 0.12, metalness: 0.3, envMapIntensity: 1.6 });
    const headMat = toon(0xfff5d8, { emissive: 0xffe0a8, emissiveIntensity: 0.3 });
    const tailMat = toon(0xe08d7c, { emissive: 0xff7a58, emissiveIntensity: 0.9 });

    // chassis
    addBox(g, { w: 1.6, h: 0.22, d: 3.16, mat: M.ink, pos: [0, 0.6, 0] });

    // cab body
    addBox(g, { w: 1.78, h: 0.64, d: 1.34, mat: body, pos: [0, 0.94, -0.92], rounded: 0.09, outline: 0.015 });
    addBox(g, { w: 1.7, h: 0.56, d: 1.26, mat: winMat, pos: [0, 1.52, -0.94] });
    for (const zz of [-1.5, -0.38]) {
      for (const xx of [-0.86, 0.86]) {
        addBox(g, { w: 0.12, h: 0.58, d: 0.12, mat: body, pos: [xx, 1.52, zz] });
      }
    }
    // roof
    addBox(g, { w: 1.84, h: 0.1, d: 1.4, mat: roofMat, pos: [0, 1.83, -0.92], rounded: 0.05, outline: 0.012 });

    // front end
    addBox(g, { w: 1.82, h: 0.15, d: 0.14, mat: M.cream, pos: [0, 0.6, -1.64] });
    addBox(g, { w: 0.7, h: 0.13, d: 0.05, mat: M.ink, pos: [0, 0.94, -1.6] });
    addBox(g, { w: 0.3, h: 0.12, d: 0.05, mat: headMat, pos: [-0.62, 0.94, -1.6], rounded: 0.02 });
    addBox(g, { w: 0.3, h: 0.12, d: 0.05, mat: headMat, pos: [0.62, 0.94, -1.6], rounded: 0.02 });
    addBox(g, { w: 0.22, h: 0.05, d: 0.03, mat: M.ink, pos: [0, 1.22, -1.59], cast: false }); // wiper hint

    // mirrors
    for (const s of [-1, 1]) {
      tube(g, [s * 0.88, 1.58, -1.36], [s * 1.01, 1.68, -1.32], 0.014, M.darkMetal);
      addBox(g, { w: 0.045, h: 0.16, d: 0.11, mat: M.cream, pos: [s * 1.02, 1.7, -1.32], rounded: 0.02 });
    }

    // flatbed
    addBox(g, { w: 1.78, h: 0.1, d: 1.74, mat: bodyShade, pos: [0, 0.8, 0.8], rounded: 0.04 });
    addBox(g, { w: 0.07, h: 0.38, d: 1.76, mat: body, pos: [-0.855, 1.02, 0.8], outline: 0.012 });
    addBox(g, { w: 0.07, h: 0.38, d: 1.76, mat: body, pos: [0.855, 1.02, 0.8], outline: 0.012 });
    addBox(g, { w: 1.78, h: 0.4, d: 0.08, mat: body, pos: [0, 1.05, -0.1], outline: 0.012 });
    addBox(g, { w: 1.78, h: 0.36, d: 0.08, mat: body, pos: [0, 1.0, 1.66], outline: 0.012 });
    addBox(g, { w: 0.08, h: 0.04, d: 1.78, mat: M.cream, pos: [-0.855, 1.22, 0.8], cast: false });
    addBox(g, { w: 0.08, h: 0.04, d: 1.78, mat: M.cream, pos: [0.855, 1.22, 0.8], cast: false });
    addBox(g, { w: 1.78, h: 0.04, d: 0.09, mat: M.cream, pos: [0, 1.19, 1.66], cast: false });

    // bed cargo — wooden crate + mint tote
    addBox(g, { w: 0.5, h: 0.4, d: 0.48, mat: M.wood, pos: [0.3, 1.06, 0.95], rounded: 0.03, outline: 0.01 });
    addBox(g, { w: 0.52, h: 0.03, d: 0.5, mat: M.woodDeep, pos: [0.3, 1.26, 0.95], cast: false });
    addBox(g, { w: 0.44, h: 0.3, d: 0.36, color: 0x9dd3c2, pos: [-0.36, 1.01, 0.55], rounded: 0.05, outline: 0.008 });
    addBox(g, { w: 0.46, h: 0.03, d: 0.07, color: 0x7fbcae, pos: [-0.36, 1.17, 0.55] });

    // wheels
    const wheelPos = [[-0.82, 0.31, -1.02], [0.82, 0.31, -1.02], [-0.82, 0.31, 1.05], [0.82, 0.31, 1.05]];
    for (let i = 0; i < wheelPos.length; i++) {
      const [x, y, z] = wheelPos[i];
      addCyl(g, { rt: 0.31, rb: 0.31, h: 0.2, mat: tire, pos: [x, y, z], rot: [0, 0, Math.PI / 2], seg: 16 });
      addCyl(g, { rt: 0.14, rb: 0.14, h: 0.21, mat: hub, pos: [x, y, z], rot: [0, 0, Math.PI / 2], seg: 10 });
      addCyl(g, { rt: 0.05, rb: 0.05, h: 0.23, mat: M.darkMetal, pos: [x, y, z], rot: [0, 0, Math.PI / 2], seg: 8 });
    }

    // rear bumper + lights
    addBox(g, { w: 1.8, h: 0.13, d: 0.12, mat: M.cream, pos: [0, 0.58, 1.72] });
    addBox(g, { w: 0.16, h: 0.12, d: 0.04, mat: tailMat, pos: [-0.66, 0.86, 1.71], cast: false });
    addBox(g, { w: 0.16, h: 0.12, d: 0.04, mat: tailMat, pos: [0.66, 0.86, 1.71], cast: false });
    addGlow(g, { color: 0xff9a78, size: 0.44, pos: [-0.66, 0.86, 1.75], opacity: 0.26 });
    addGlow(g, { color: 0xff9a78, size: 0.44, pos: [0.66, 0.86, 1.75], opacity: 0.26 });
    // rear plate
    addBox(g, { w: 0.3, h: 0.14, d: 0.02, mat: M.cream, pos: [0, 0.92, 1.72], cast: false });

    return g;
  }

  /* ------------------------------------------------------------------ *
   *  BICYCLE
   * ------------------------------------------------------------------ */

  function buildBicycle() {
    const g = new THREE.Group();
    const frameMat = toon(COL.bike);
    const creamMat = toon(COL.bikeCream);
    const tireMat = toon(0x3a4254);

    for (const wx of [-0.56, 0.56]) {
      const t = new THREE.Mesh(torus(0.3, 0.032, 5, 18), tireMat);
      t.rotation.y = Math.PI / 2;
      t.position.set(wx, 0.3, 0);
      t.castShadow = true; t.receiveShadow = true;
      g.add(t);

      const rim = new THREE.Mesh(torus(0.268, 0.012, 4, 18), creamMat);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(wx, 0.3, 0);
      g.add(rim);

      for (let i = 0; i < 6; i++) {
        const sp = new THREE.Mesh(SPOKE, M.chrome);
        sp.position.set(wx, 0.3, 0);
        sp.rotation.x = (i / 6) * Math.PI;
        g.add(sp);
      }
      const hb = addCyl(g, { rt: 0.045, rb: 0.045, h: 0.08, mat: creamMat, pos: [wx, 0.3, 0], rot: [0, 0, Math.PI / 2], seg: 8 });

      // fender
      const f = new THREE.Mesh(torus(0.355, 0.02, 4, 14, Math.PI * 0.95), creamMat);
      f.rotation.set(0, Math.PI / 2, wx < 0 ? -0.32 : 0.18);
      f.position.set(wx, 0.3, 0);
      f.castShadow = true;
      g.add(f);
    }

    // frame
    tube(g, [0.02, 0.3, 0], [0.48, 0.3, 0], 0.017, frameMat);       // chain stay
    tube(g, [0.02, 0.82, 0], [0.55, 0.3, 0], 0.016, frameMat);      // seat stay
    tube(g, [0.02, 0.3, 0], [0.02, 0.84, 0], 0.024, frameMat);      // seat tube
    tube(g, [0.0, 0.34, 0], [-0.4, 0.64, 0], 0.024, frameMat);      // down tube
    tube(g, [0.02, 0.83, 0], [-0.37, 0.9, 0], 0.021, frameMat);     // top tube
    tube(g, [-0.36, 0.96, 0], [-0.43, 0.62, 0], 0.028, frameMat);   // head tube
    tube(g, [-0.42, 0.86, 0], [-0.56, 0.3, 0], 0.019, frameMat);    // fork
    tube(g, [-0.36, 0.96, 0], [-0.36, 1.02, 0], 0.018, M.darkMetal); // stem

    // handlebar
    addCyl(g, { rt: 0.017, rb: 0.017, h: 0.46, mat: M.darkMetal, pos: [-0.36, 1.03, 0], rot: [Math.PI / 2, 0, 0], seg: 8 });
    for (const s of [-1, 1]) {
      addCyl(g, { rt: 0.026, rb: 0.026, h: 0.11, mat: M.ink, pos: [-0.36, 1.03, s * 0.2], rot: [Math.PI / 2, 0, 0], seg: 8 });
      addCyl(g, { rt: 0.02, rb: 0.02, h: 0.07, mat: M.chrome, pos: [-0.36, 1.03, s * 0.1], rot: [Math.PI / 2, 0, 0], seg: 6 });
    }

    // saddle
    addBox(g, { w: 0.28, h: 0.055, d: 0.14, mat: M.woodDeep, pos: [0.03, 0.9, 0], rounded: 0.03, outline: 0.006 });
    tube(g, [0.02, 0.84, 0], [0.03, 0.88, 0], 0.014, M.chrome);

    // crank + pedals
    addCyl(g, { rt: 0.085, rb: 0.085, h: 0.02, mat: M.darkMetal, pos: [0.02, 0.3, 0.06], rot: [0, 0, Math.PI / 2], seg: 12 });
    addBox(g, { w: 0.03, h: 0.15, d: 0.03, mat: M.chrome, pos: [0.02, 0.37, 0.06], rot: [0.3, 0, 0] });
    addBox(g, { w: 0.11, h: 0.025, d: 0.075, mat: M.ink, pos: [0.02, 0.45, 0.1] });

    // basket
    addBox(g, { w: 0.3, h: 0.2, d: 0.28, mat: toon(COL.wicker), pos: [-0.57, 0.87, 0], rounded: 0.02, outline: 0.008 });
    addBox(g, { w: 0.32, h: 0.03, d: 0.3, mat: creamMat, pos: [-0.57, 0.975, 0], cast: false });
    addBox(g, { w: 0.26, h: 0.02, d: 0.24, mat: M.ink, pos: [-0.57, 0.962, 0], cast: false });
    tube(g, [-0.57, 0.87, 0], [-0.4, 1.0, 0], 0.012, M.chrome);

    // flowers in the basket
    tube(g, [-0.55, 0.97, 0.02], [-0.53, 1.08, 0.03], 0.008, toon(0x6d9c72));
    addSphere(g, { r: 0.045, color: 0xf0a795, pos: [-0.53, 1.09, 0.03], seg: 8 });
    addSphere(g, { r: 0.032, color: 0xf6e0a8, pos: [-0.5, 1.05, -0.03], seg: 8 });
    tube(g, [-0.56, 0.97, -0.05], [-0.5, 1.03, -0.04], 0.007, toon(0x6d9c72));

    // kickstand
    tube(g, [0.52, 0.3, 0.02], [0.62, 0.01, 0.19], 0.014, M.darkMetal);

    // rear rack
    addBox(g, { w: 0.3, h: 0.025, d: 0.16, mat: M.chrome, pos: [0.6, 0.68, 0], cast: false });
    tube(g, [0.46, 0.62, 0.06], [0.6, 0.67, 0.06], 0.01, M.chrome);
    tube(g, [0.46, 0.62, -0.06], [0.6, 0.67, -0.06], 0.01, M.chrome);

    return g;
  }

  /* ------------------------------------------------------------------ *
   *  SURFBOARD + RACK
   * ------------------------------------------------------------------ */

  function buildBoard(scale = 1, withLeash = true) {
    const g = new THREE.Group();
    const boardMat = standard(COL.board, { roughness: 0.3, metalness: 0.04, envMapIntensity: 0.75, emissive: 0x1c2a2c, emissiveIntensity: 0.35 });
    const board = new THREE.Mesh(boardGeometry(), boardMat);
    board.castShadow = true; board.receiveShadow = true;
    g.add(board);

    // coral stripe
    const stripe = addPlane(g, { w: 0.085, h: 1.28, mat: basic(COL.boardCoral), pos: [0, 0.05, 0.052], rot: [0, 0, 0], receive: false });
    stripe.castShadow = false;

    // tail cap + leash plug
    addBox(g, { w: 0.1, h: 0.1, d: 0.02, mat: basic(COL.boardCoral), pos: [0, -0.96, 0.052], cast: false });

    // fin on the back
    addBox(g, { w: 0.02, h: 0.19, d: 0.12, mat: basic(COL.boardCoral), pos: [0, -0.86, -0.11], rot: [0.25, 0, 0] });

    // leash
    if (withLeash) {
      const leash = new THREE.Mesh(leashGeometry(), toon(0xe9b7a4));
      leash.castShadow = true;
      g.add(leash);
    }

    g.scale.setScalar(scale);
    return g;
  }

  function buildSurfRack() {
    const g = new THREE.Group();
    const post = [];
    for (const z of [-0.36, 0.36]) {
      tube(g, [-0.16, 0, z], [-0.1, 1.2, z], 0.035, M.wood);
      tube(g, [-0.16, 0, z], [0.16, 0, z], 0.03, M.wood);
      tube(g, [-0.12, 1.14, z], [0.1, 1.18, z], 0.028, M.wood);
      post.push(z);
    }
    tube(g, [-0.11, 0.42, -0.42], [-0.11, 0.42, 0.42], 0.028, M.wood);
    tube(g, [-0.1, 0.98, -0.42], [-0.1, 0.98, 0.42], 0.028, M.wood);

    const board = buildBoard(0.88, false);
    board.position.set(0.12, 0.99, 0.06);
    board.rotation.set(0, 1.12, 0.17);
    g.add(board);

    return g;
  }

  /* ------------------------------------------------------------------ *
   *  VENDING MACHINE + FREEZER
   * ------------------------------------------------------------------ */

  function buildVending() {
    const g = new THREE.Group();
    const bodyMat = toon(0x8cc4d5, { emissive: 0x0d2730, emissiveIntensity: 0.35 });

    addBox(g, { w: 0.88, h: 0.1, d: 0.68, color: 0x6d8791, pos: [0, 0.05, 0] });
    addBox(g, { w: 0.9, h: 1.78, d: 0.7, mat: bodyMat, pos: [0, 0.99, 0], rounded: 0.04, outline: 0.014 });
    addBox(g, { w: 0.92, h: 0.08, d: 0.72, mat: M.cream, pos: [0, 1.9, 0], rounded: 0.03, outline: 0.008 });

    // front graphic panel
    addTexturedPlane(g, { w: 0.84, h: 1.66, tex: TEX.vending, pos: [0, 0.99, 0.358] });

    // glass in front of the display window
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.64), glass(0xd6f0f6, 0.12));
    gl.position.set(0, 1.3, 0.372);
    gl.renderOrder = 3;
    g.add(gl);

    // side decals on both flanks so the machine reads from either camera side
    addTexturedPlane(g, { w: 0.6, h: 0.52, tex: TEX.vendingSide, pos: [0.452, 1.18, 0], rot: [0, Math.PI / 2, 0] });
    addTexturedPlane(g, { w: 0.6, h: 0.52, tex: TEX.vendingSide, pos: [-0.452, 1.18, 0], rot: [0, -Math.PI / 2, 0] });

    // protruding handles
    addBox(g, { w: 0.035, h: 0.2, d: 0.03, mat: M.cream, pos: [-0.31, 1.02, 0.37] });
    addBox(g, { w: 0.16, h: 0.05, d: 0.03, mat: M.cream, pos: [0.3, 0.7, 0.37] });

    // glow + light pool
    const glow = addGlow(g, { color: 0xd8f4ff, size: 1.0, pos: [0, 1.32, 0.46], opacity: 0.16 });
    anim.glows.push({ mat: glow.material, base: 0.16, amp: 0.04, sp: 0.65, ph: 0.4 });

    addBeam(g, { color: 0xbfe6f2, length: 1.9, width: 1.5, pos: [0, 0.012, 0.86], rot: [-Math.PI / 2, 0, 0], opacity: 0.26 });

    const pl = new THREE.PointLight(0xcdeeff, 1.3, 2.8, 2);
    pl.position.set(0, 1.32, 0.5);
    g.add(pl);

    return g;
  }

  function buildFreezer() {
    const g = new THREE.Group();

    addBox(g, { w: 0.54, h: 0.38, d: 0.46, mat: M.cream, pos: [0, 0.27, 0], rounded: 0.05, outline: 0.012 });
    addBox(g, { w: 0.58, h: 0.08, d: 0.5, color: 0x9ed3d9, pos: [0, 0.48, 0], rounded: 0.03, outline: 0.008 });
    addTexturedPlane(g, { w: 0.48, h: 0.4, tex: TEX.iceTop, pos: [0, 0.526, 0], rot: [-Math.PI / 2, 0, 0] });

    // feet
    for (const s of [-1, 1]) addBox(g, { w: 0.06, h: 0.08, d: 0.36, color: 0x8a9a9a, pos: [s * 0.2, 0.04, 0] });

    // flag pole + wavy flag
    addCyl(g, { rt: 0.014, rb: 0.014, h: 0.95, mat: M.chrome, pos: [0.22, 0.98, -0.17], seg: 6 });
    const flagGeo = makeWavyFlag(0.36, 0.22, 12);
    const flag = new THREE.Mesh(flagGeo, new THREE.MeshBasicMaterial({ map: TEX.iceFlag, side: THREE.DoubleSide }));
    flag.position.set(0.05, 1.33, -0.17);
    flag.castShadow = false;
    g.add(flag);
    anim.flags.push({ mesh: flag, amp: 0.05, sp: 2.4 });

    return g;
  }

  /* ------------------------------------------------------------------ *
   *  TRASH BINS, BOTTLE, POTTED PLANTS, SANDALS
   * ------------------------------------------------------------------ */

  function buildBin(tex, bodyColor, lidColor) {
    const g = new THREE.Group();
    addCyl(g, { rt: 0.19, rb: 0.165, h: 0.5, color: bodyColor, pos: [0, 0.25, 0], seg: 16, outline: 0.01 });
    addCyl(g, { rt: 0.2, rb: 0.2, h: 0.06, color: lidColor, pos: [0, 0.53, 0], seg: 16 });
    addTexturedPlane(g, { w: 0.26, h: 0.2, tex, pos: [0, 0.32, 0.186] });
    addBox(g, { w: 0.09, h: 0.02, d: 0.03, mat: M.cream, pos: [0, 0.565, 0.12], cast: false });
    return g;
  }

  function buildPot(potColor, leafColor, seed) {
    const g = new THREE.Group();
    addCyl(g, { rt: 0.16, rb: 0.12, h: 0.24, color: potColor, pos: [0, 0.12, 0], seg: 14, outline: 0.008 });
    addCyl(g, { rt: 0.175, rb: 0.175, h: 0.045, color: potColor, pos: [0, 0.255, 0], seg: 14 });
    addCyl(g, { rt: 0.145, rb: 0.145, h: 0.02, color: COL.soil, pos: [0, 0.265, 0], seg: 12 });

    const leaves = new THREE.Group();
    leaves.position.set(0, 0.26, 0);
    g.add(leaves);
    const R = rng(seed);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + R() * 0.4;
      const hgt = 0.16 + R() * 0.1;
      tube(leaves, [0, 0, 0], [Math.cos(a) * 0.09, hgt, Math.sin(a) * 0.09], 0.008, toon(0x6d9c72));
      addSphere(leaves, {
        r: 0.11, color: i % 2 ? leafColor : 0x7fae87,
        pos: [Math.cos(a) * 0.13, hgt + 0.03, Math.sin(a) * 0.13],
        scale: [0.12, 0.055, 0.09], seg: 10, outline: 0.006,
      });
    }
    addSphere(leaves, { r: 0.1, color: leafColor, pos: [0, 0.26, 0], scale: [0.11, 0.07, 0.11], seg: 10 });
    anim.trees.push({ node: leaves, rz: 0, rx: 0, amp: 0.035, sp: 1.35, ph: seed });
    return g;
  }

  /* ------------------------------------------------------------------ *
   *  BULLETIN BOARD
   * ------------------------------------------------------------------ */

  function buildBulletin() {
    const g = new THREE.Group(); // local +z faces outward (+x world)

    addBox(g, { w: 1.42, h: 1.3, d: 0.07, mat: M.wood, pos: [0, 0, 0], rounded: 0.02, outline: 0.008 });
    addBox(g, { w: 1.5, h: 0.06, d: 0.1, mat: M.woodDeep, pos: [0, 0.67, 0.01], cast: false });
    addBox(g, { w: 1.5, h: 0.06, d: 0.1, mat: M.woodDeep, pos: [0, -0.67, 0.01], cast: false });
    addBox(g, { w: 0.06, h: 1.3, d: 0.1, mat: M.woodDeep, pos: [-0.72, 0, 0.01], cast: false });
    addBox(g, { w: 0.06, h: 1.3, d: 0.1, mat: M.woodDeep, pos: [0.72, 0, 0.01], cast: false });

    const face = addTexturedPlane(g, { w: 1.3, h: 1.16, tex: TEX.cork, pos: [0, 0, 0.04] });
    face.castShadow = false;

    // small ledge with a leaflet
    addBox(g, { w: 1.24, h: 0.04, d: 0.16, mat: M.woodDeep, pos: [0, -0.56, 0.1], cast: false });

    const posters = [
      { tex: posterTexture({ variant: 'fireworks', title: '烟花大会', subtitle: '8.15 沿海路', footer: '燃放 20:00' }),
        w: 0.4, h: 0.56, x: -0.42, y: 0.2, rz: 0.012 },
      { tex: posterTexture({ variant: 'festival', title: '夏日祭', subtitle: '周六 18:00', footer: '梧桐街商会' }),
        w: 0.38, h: 0.53, x: 0.0, y: 0.23, rz: -0.02 },
      { tex: posterTexture({ variant: 'beach', title: '海滨浴场', subtitle: '木犀湾沙滩', footer: '开放 9:00-17:00' }),
        w: 0.36, h: 0.5, x: 0.42, y: 0.2, rz: 0.025 },
      { tex: posterTexture({ variant: 'ice', title: '刨冰', subtitle: '冰爽', footer: '夏日限定' }),
        w: 0.34, h: 0.48, x: 0.03, y: -0.31, rz: -0.018 },
    ];

    for (let i = 0; i < posters.length; i++) {
      const p = posters[i];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.h), new THREE.MeshBasicMaterial({ map: p.tex }));
      m.position.set(p.x, p.y, 0.05);
      m.rotation.z = p.rz;
      g.add(m);
      anim.posters.push({ mesh: m, rz: p.rz, ph: i * 1.7 });

      // curled corner flap
      const flapGeo = new THREE.BufferGeometry();
      flapGeo.setAttribute('position', new THREE.Float32BufferAttribute([
        0, 0, 0, -0.05, -0.045, 0, 0, -0.075, 0,
      ], 3));
      flapGeo.computeVertexNormals();
      const flap = new THREE.Mesh(flapGeo, new THREE.MeshBasicMaterial({ color: 0xf6efdc, side: THREE.DoubleSide }));
      flap.position.set(p.x + p.w / 2 - 0.005, p.y - p.h / 2 + 0.03, 0.056);
      flap.rotation.set(0.5, 0, 0.4);
      g.add(flap);

      // push pin
      addSphere(g, { r: 0.014, color: [0xe98d9c, 0x8fc6bd, 0xf3cf78, 0x9bc3df][i], pos: [p.x, p.y + p.h / 2 - 0.03, 0.055], seg: 6, cast: false });
    }

    return g;
  }

  /* ------------------------------------------------------------------ *
   *  AC OUTDOOR UNITS (+ drips)
   * ------------------------------------------------------------------ */

  function buildAC(facing) {
    // built facing local +z, then rotated: facing = +1 -> +x, -1 -> -x
    const g = new THREE.Group();
    addBox(g, { w: 0.82, h: 0.62, d: 0.34, mat: toon(COL.acBody), pos: [0, 0.31, 0], rounded: 0.04, outline: 0.01 });
    addBox(g, { w: 0.84, h: 0.05, d: 0.36, mat: toon(COL.acShade), pos: [0, 0.64, 0], rounded: 0.02 });

    // fan grille
    addTexturedPlane(g, { w: 0.5, h: 0.5, tex: TEX.grille, pos: [-0.16, 0.32, 0.172], transparent: true });

    // fan blades behind the grille
    const fan = new THREE.Group();
    fan.position.set(-0.16, 0.32, 0.168);
    g.add(fan);
    for (let i = 0; i < 3; i++) {
      const blade = addBox(fan, { w: 0.055, h: 0.2, d: 0.008, color: 0x9aa79c, pos: [0, 0.1, 0], rot: [0, 0, (i / 3) * Math.PI * 2], cast: false, receive: false });
      blade.position.set(Math.sin((i / 3) * Math.PI * 2) * 0.1, Math.cos((i / 3) * Math.PI * 2) * 0.1, 0);
    }
    anim.fans.push({ node: fan, sp: 0.9 });

    // side louvres
    addBox(g, { w: 0.1, h: 0.4, d: 0.02, color: 0xc3c8bb, pos: [0.33, 0.32, 0.17], cast: false });

    // bracket
    for (const s of [-1, 1]) {
      addBox(g, { w: 0.05, h: 0.05, d: 0.26, mat: M.darkMetal, pos: [s * 0.3, -0.02, 0.1] });
    }

    // drain hose
    tube(g, [0.3, 0.0, 0.08], [0.3, -0.42, 0.12], 0.012, toon(0xd3d6c9));

    if (facing < 0) g.rotation.y = -Math.PI / 2;
    else g.rotation.y = Math.PI / 2;
    return g;
  }

  function addACDrips(x, z, yTop, count, seed) {
    const host = new THREE.Group();
    host.position.set(x, 0, z);
    group.add(host);
    grounds.push({ obj: host, x, z, lift: 0 });

    const R = rng(seed);
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), M.water);
      m.position.set((R() - 0.5) * 0.08, yTop, (R() - 0.5) * 0.08);
      m.castShadow = false;
      host.add(m);
      anim.drips.push({
        mesh: m, y0: yTop, fall: yTop - 0.02,
        speed: 0.5 + R() * 0.22, ph: R(),
      });

      const rmat = new THREE.MeshBasicMaterial({
        color: 0xcdeef6, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      });
      const rm = new THREE.Mesh(ringGeo(0.035, 0.05, 18), rmat);
      rm.rotation.x = -Math.PI / 2;
      rm.position.set(m.position.x, 0.012, m.position.z);
      rm.renderOrder = 2;
      host.add(rm);
      anim.ripples.push({
        mesh: rm, mat: rmat, ph: R(), speed: 0.5 + R() * 0.22,
      });
    }

    // wet patch + soft sheen
    flatDisc(host, 0.26, M.wet, [0, 0.008, 0]);
    flatDisc(host, 0.17, M.sheen, [0, 0.01, 0]);
  }

  /* ------------------------------------------------------------------ *
   *  COASTAL PINES, PALM, WIND CHIME, BEACH THINGS
   * ------------------------------------------------------------------ */

  function buildPine(h, seed, spread) {
    const g = new THREE.Group();
    const sway = new THREE.Group();
    g.add(sway);

    const trunkMat = toon(COL.pineTrunk);
    // tapered trunk, leaning inland (+x)
    const p1 = [0.05, h * 0.3, 0.02];
    const p2 = [0.15, h * 0.56, -0.02];
    const p3 = [0.26 + spread * 0.2, h * 0.78, 0.02];
    tube(sway, [0, 0, 0], p1, 0.105, trunkMat);
    tube(sway, p1, p2, 0.072, trunkMat);
    tube(sway, p2, p3, 0.042, trunkMat);

    // layered flat "cloud" pads swept by the sea wind
    const layers = [
      { x: 0.34, y: 0.4, z: 0.16, w: 0.78, d: 0.5, c: COL.pineDark },
      { x: -0.18, y: 0.48, z: -0.2, w: 0.56, d: 0.42, c: COL.pineDark },
      { x: 0.68, y: 0.55, z: -0.12, w: 0.86, d: 0.55, c: COL.pineMid },
      { x: 0.3, y: 0.64, z: 0.22, w: 0.68, d: 0.46, c: COL.pineMid },
      { x: 0.78, y: 0.72, z: 0.1, w: 0.62, d: 0.44, c: COL.pineLight },
      { x: 0.36, y: 0.81, z: -0.05, w: 0.56, d: 0.4, c: COL.pineMid },
    ];
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      tube(sway, [p3[0] * 0.75, h * (L.y - 0.1), p3[2]], [L.x + spread * 0.22, h * L.y, L.z], 0.018, trunkMat, false);
      addSphere(sway, {
        r: 1, color: L.c,
        pos: [L.x + spread * 0.25, h * L.y, L.z],
        scale: [L.w, 0.15, L.d], seg: 12,
      });
      if (L.c !== COL.pineDark) {
        addSphere(sway, {
          r: 1, color: COL.pineLight,
          pos: [L.x + spread * 0.25 + 0.06, h * L.y + 0.055, L.z],
          scale: [L.w * 0.6, 0.07, L.d * 0.6], seg: 10,
        });
      }
    }
    addSphere(sway, { r: 1, color: COL.pineLight, pos: [p3[0] + 0.14, h * 0.88, 0], scale: [0.34, 0.12, 0.3], seg: 10 });

    anim.trees.push({ node: sway, rz: 0, rx: 0, amp: 0.014, sp: 0.7, ph: seed % 7 });
    return g;
  }

  function buildPalm(h, seed) {
    const g = new THREE.Group();
    const sway = new THREE.Group();
    g.add(sway);

    let px = 0, py = 0;
    for (let i = 0; i < 4; i++) {
      const nx = px + h * 0.035;
      const ny = py + h * 0.24;
      tube(sway, [px, py, 0], [nx, ny, 0], 0.085 - i * 0.014, toon(COL.pineTrunk));
      px = nx; py = ny;
    }
    const crown = new THREE.Group();
    crown.position.set(px, py, 0);
    sway.add(crown);
    const R = rng(seed);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + R() * 0.4;
      const fr = addSphere(crown, {
        r: 1, color: i % 2 ? 0x7fae87 : COL.pineMid,
        pos: [Math.cos(a) * 0.5, 0.02 + (i % 2) * 0.06, Math.sin(a) * 0.5],
        scale: [0.46, 0.07, 0.16], seg: 8,
      });
      fr.rotation.y = -a;
    }
    addSphere(crown, { r: 1, color: COL.pineLight, pos: [0, 0.04, 0], scale: [0.16, 0.1, 0.16], seg: 8 });

    anim.trees.push({ node: sway, rz: 0.05, rx: 0, amp: 0.022, sp: 0.85, ph: seed % 5 });
    return g;
  }

  function buildWindChime() {
    const g = new THREE.Group(); // pivot at the top
    addCyl(g, { rt: 0.065, rb: 0.065, h: 0.015, mat: M.cream, pos: [0, 0, 0], seg: 12 });
    addSphere(g, { r: 0.022, color: 0x8fc6bd, pos: [0, -0.03, 0], seg: 8 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const rr = 0.045;
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      tube(g, [0, 0, 0], [x, -0.03, z], 0.003, M.chrome, false);
      const len = 0.16 + i * 0.035;
      const tubeMesh = addCyl(g, {
        rt: 0.009, rb: 0.009, h: len, color: i % 2 ? 0xbfe6f0 : 0xffe3c4,
        pos: [x, -0.03 - len / 2, z], seg: 6, cast: false, receive: false,
      });
      tubeMesh.material = basic(i % 2 ? 0xd6f2fa : 0xffe9c8, { transparent: true, opacity: 0.85, toneMapped: false });
    }
    // support string back into the awning lip
    tube(g, [0, 0, 0], [0, 0.15, -0.1], 0.004, M.chrome, false);

    // paper strip
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.16), new THREE.MeshBasicMaterial({ color: 0xfdf3e0, side: THREE.DoubleSide }));
    strip.position.set(0, -0.28, 0.01);
    strip.castShadow = false;
    g.add(strip);

    anim.chimes.push({ node: g, ph: 1.2 });
    return g;
  }

  function buildBeachCluster() {
    const g = new THREE.Group();

    // folded beach umbrella, leaning on the pine
    const umb = new THREE.Group();
    umb.rotation.set(-0.05, 0.5, 0.13);
    g.add(umb);
    addCyl(umb, { rt: 0.024, rb: 0.024, h: 2.25, mat: M.chrome, pos: [0, 1.12, 0], seg: 8 });
    addCyl(umb, { rt: 0.045, rb: 0.14, h: 1.5, color: 0xf0a08c, pos: [0, 1.62, 0], seg: 14, outline: 0.008 });
    addCyl(umb, { rt: 0.034, rb: 0.06, h: 0.36, color: 0xf7f0de, pos: [0, 2.52, 0], seg: 12 });
    addSphere(umb, { r: 0.03, color: 0xf7f0de, pos: [0, 2.72, 0], seg: 8 });
    // cream straps
    addCyl(umb, { rt: 0.075, rb: 0.09, h: 0.055, color: 0xf7f0de, pos: [0, 1.14, 0], seg: 14 });
    addCyl(umb, { rt: 0.052, rb: 0.064, h: 0.055, color: 0xf7f0de, pos: [0, 1.98, 0], seg: 14 });
    addCyl(umb, { rt: 0.042, rb: 0.048, h: 0.06, color: 0xe0b98f, pos: [0, 1.24, 0], seg: 10 });
    addCyl(umb, { rt: 0.028, rb: 0.028, h: 0.16, color: 0x7d5a43, pos: [0, 0.04, 0], seg: 8 });

    // bucket
    addCyl(g, { rt: 0.13, rb: 0.1, h: 0.17, color: 0xf0a795, pos: [0.48, 0.085, 0.18], seg: 12, outline: 0.006 });
    addCyl(g, { rt: 0.135, rb: 0.135, h: 0.025, color: 0xf7f0de, pos: [0.48, 0.18, 0.18], seg: 12 });
    const handle = new THREE.Mesh(torus(0.12, 0.008, 4, 10, Math.PI), M.chrome);
    handle.position.set(0.48, 0.19, 0.18);
    handle.rotation.set(0, 0, 0);
    g.add(handle);

    // spade
    addCyl(g, { rt: 0.012, rb: 0.012, h: 0.32, mat: M.wood, pos: [0.28, 0.2, 0.34], rot: [0.5, 0, 0.4], seg: 6 });
    addBox(g, { w: 0.09, h: 0.13, d: 0.02, color: 0x9bc3df, pos: [0.36, 0.06, 0.4], rot: [0.3, 0.3, 0.5], rounded: 0.02 });

    // beach ball
    const ball = new THREE.Group();
    ball.position.set(0.72, 0.18, 0.5);
    g.add(ball);
    for (let i = 0; i < 3; i++) {
      const gore = new THREE.Mesh(goreGeometry(), toon([0xf7f0de, 0xf0a795, 0x9ccfbe][i]));
      gore.rotation.y = (i / 3) * Math.PI * 2;
      gore.scale.setScalar(0.18);
      gore.castShadow = true;
      ball.add(gore);
    }
    addSphere(ball, { r: 0.035, color: 0xf7f0de, pos: [0, 0.18, 0], seg: 6 });

    // folded towel
    addBox(g, { w: 0.42, h: 0.06, d: 0.3, color: 0xf7f0de, pos: [0.08, 0.03, 0.5], rounded: 0.03, outline: 0.004 });
    addBox(g, { w: 0.43, h: 0.02, d: 0.06, color: 0xf0a795, pos: [0.08, 0.065, 0.5], cast: false });

    return g;
  }

  /* ------------------------------------------------------------------ *
   *  PLACEMENT
   * ------------------------------------------------------------------ */

  function place(obj, x, z, rotY = 0, lift = 0) {
    obj.position.set(x, lift, z);
    obj.rotation.y = rotY;
    group.add(obj);
    grounds.push({ obj, x, z, lift });
    return obj;
  }

  const truck = buildTruck();
  place(truck, 5.4, 3.18, -0.035);

  const bike = buildBicycle();
  bike.rotation.set(-0.045, 0.05, 0);
  place(bike, -4.45, 3.0);

  const board = buildBoard(1);
  place(board, -3.42, 2.27, 0, 1.02);
  board.rotation.set(-0.235, 0.1, 0);

  const rack = buildSurfRack();
  place(rack, 3.94, -2.3);

  const vending = buildVending();
  place(vending, 2.94, 2.62, 0.22);

  const freezer = buildFreezer();
  place(freezer, -6.35, 4.2, 0.2);

  const binBurn = buildBin(TEX.binBurn, 0xf3e9cf, 0xe8d9b6);
  place(binBurn, 0.3, 2.42);
  const binPlastic = buildBin(TEX.binPlastic, 0xa9d7c7, 0x8fc4b2);
  place(binPlastic, 0.78, 2.42);
  const binCan = buildBin(TEX.binCan, 0xf0a795, 0xdb8d7c);
  place(binCan, 1.26, 2.42);

  // empty bottle next to the bins
  const bottle = new THREE.Group();
  addCyl(bottle, { rt: 0.035, rb: 0.035, h: 0.18, color: 0xbfe6ea, pos: [0, 0.09, 0], seg: 8, outline: 0.004 });
  addCyl(bottle, { rt: 0.018, rb: 0.03, h: 0.05, color: 0xbfe6ea, pos: [0, 0.2, 0], seg: 8 });
  addCyl(bottle, { rt: 0.028, rb: 0.028, h: 0.04, color: 0xf7f0de, pos: [0, 0.245, 0], seg: 8 });
  bottle.rotation.set(0.18, 0.6, 0.1);
  addCyl(bottle, { rt: 0.03, rb: 0.03, h: 0.06, color: 0x9ccfbe, pos: [0, 0.1, 0], seg: 8, cast: false });
  place(bottle, 1.65, 2.82);

  const pot1 = buildPot(COL.potMint, 0x8fbf95, 3);
  place(pot1, 1.92, 2.5);
  const pot2 = buildPot(COL.pot, 0x8fbf95, 8);
  place(pot2, -2.55, 2.82);

  const bulletin = buildBulletin();
  place(bulletin, 3.665, 0.55, Math.PI / 2, 1.85);

  // right-wall AC (visible) and left-wall AC (in the alley)
  const acRight = buildAC(1);
  place(acRight, 3.77, -1.1, 0, 1.16);
  addACDrips(3.97, -1.05, 0.72, 3, 12);

  const acLeft = buildAC(-1);
  place(acLeft, -5.79, -1.6, 0, 0.82);
  addACDrips(-5.95, -1.55, 0.38, 2, 21);

  // beach corner: pines, palm, umbrella + toys, wind chime
  const pineA = buildPine(3.0, 5, 0.35);
  place(pineA, -6.95, 3.55, 0.35);
  const palm = buildPalm(2.4, 9);
  place(palm, -7.32, 4.5, 0.5);

  const beach = buildBeachCluster();
  place(beach, -6.3, 2.95, 0.12);

  const chime = buildWindChime();
  place(chime, 0.72, 3.08, 0.3, 2.5);

  // trees behind the store for silhouette
  const pineB = buildPine(5.0, 11, 0.5);
  place(pineB, -4.9, -4.9, 0.6);
  const pineC = buildPine(3.6, 17, 0.2);
  place(pineC, -6.55, -4.2, -0.4);

  /* ------------------------------------------------------------------ *
   *  ground fitting — sample the existing pavement on the first frame
   * ------------------------------------------------------------------ */

  function fitGround() {
    if (!scene) { fitted = true; return; }
    scene.updateMatrixWorld(true);

    const targets = [];
    scene.traverse((o) => {
      if (!o.isMesh) return;
      let p = o;
      while (p) { if (p === group) return; p = p.parent; }
      const m = o.material;
      if (Array.isArray(m)) {
        if (m.some((mm) => mm && (mm.transparent || mm.depthWrite === false))) return;
      } else if (m && (m.transparent || m.depthWrite === false)) return;
      if (o.renderOrder > 0) return;
      targets.push(o);
    });

    const ray = new THREE.Raycaster();
    for (let i = 0; i < grounds.length; i++) {
      const g = grounds[i];
      _origin.set(g.x, 1.2, g.z);
      ray.set(_origin, DOWN);
      ray.far = 2.4;
      const hits = ray.intersectObjects(targets, false);
      let y = 0.03;
      for (let h = 0; h < hits.length; h++) {
        const py = hits[h].point.y;
        if (py > -0.4 && py < 1.2) { y = py; break; }
      }
      g.obj.position.y = y + 0.006 + (g.lift || 0);
    }
    fitted = true;
  }

  /* ------------------------------------------------------------------ *
   *  update
   * ------------------------------------------------------------------ */

  function update(t, dt) {
    if (!fitted) fitGround();

    for (let i = 0; i < anim.trees.length; i++) {
      const a = anim.trees[i];
      a.node.rotation.z = a.rz + Math.sin(t * a.sp + a.ph) * a.amp;
      a.node.rotation.x = a.rx + Math.sin(t * a.sp * 0.71 + a.ph * 1.4) * a.amp * 0.55;
    }

    for (let i = 0; i < anim.posters.length; i++) {
      const p = anim.posters[i];
      p.mesh.rotation.z = p.rz + Math.sin(t * 1.55 + p.ph) * 0.009;
      p.mesh.rotation.x = Math.sin(t * 1.1 + p.ph * 1.7) * 0.016;
    }

    for (let i = 0; i < anim.drips.length; i++) {
      const d = anim.drips[i];
      const p = ((t * d.speed + d.ph) % 1 + 1) % 1;
      d.mesh.position.y = d.y0 - p * d.fall;
      const s = 0.75 + p * 0.55;
      d.mesh.scale.setScalar(s);

      const rp = anim.ripples[i];
      if (rp) {
        const q = ((t * rp.speed + rp.ph) % 1 + 1) % 1;
        rp.mesh.scale.setScalar(0.6 + q * 3.0);
        rp.mat.opacity = Math.max(0, 0.4 * (1 - q));
      }
    }

    for (let i = 0; i < anim.glows.length; i++) {
      const gl = anim.glows[i];
      gl.mat.opacity = gl.base + Math.sin(t * gl.sp + gl.ph) * gl.amp;
    }

    for (let i = 0; i < anim.fans.length; i++) {
      anim.fans[i].node.rotation.z += dt * anim.fans[i].sp;
    }

    for (let i = 0; i < anim.flags.length; i++) {
      updateWavyFlag(anim.flags[i].mesh, t, anim.flags[i].amp, anim.flags[i].sp);
    }

    for (let i = 0; i < anim.chimes.length; i++) {
      const c = anim.chimes[i];
      c.node.rotation.z = Math.sin(t * 1.15 + c.ph) * 0.05;
      c.node.rotation.x = Math.cos(t * 0.9 + c.ph) * 0.035;
    }
  }

  return { group, update };
}
