
import * as THREE from 'three';
import {
  PALETTE, LAYOUT, toon, standard, basic, glass, addBox, addCyl, addSphere,
  addPlane, addTexturedPlane, addOutline, canvasTexture, posterTexture, addGlow,
  rng, FONT, roundedGeo, boxGeo, cylinderGeo, roundRectPath,
} from './core.js';

const S = LAYOUT.store;
const W = S.x1 - S.x0;          // 9.2
const D = S.z1 - S.z0;          // 4.9
const CX = (S.x0 + S.x1) / 2;   // -1.0
const CZ = (S.z0 + S.z1) / 2;   // -0.55
const FRONT = S.z1;             // 1.9
const BACK = S.z0;              // -3.0
const FLOOR = 0.20;
const CEIL = 2.98;

/* ---------------------------------------------------------------- *
 *  Textures
 * ---------------------------------------------------------------- */

function storeSignTexture() {
  return canvasTexture(2360, 200, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fffaf0');
    g.addColorStop(1, '#f4e9d4');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#b9ddd0'; ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, w - 28, h - 28);
    ctx.strokeStyle = 'rgba(58,120,120,0.12)'; ctx.lineWidth = 2;
    ctx.strokeRect(26, 26, w - 52, h - 52);

    // little sunrise-and-wave mon
    const lx = 152, ly = 100;
    ctx.fillStyle = '#f0a381';
    ctx.beginPath(); ctx.arc(lx, ly + 8, 52, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f7cf9a';
    ctx.beginPath(); ctx.arc(lx, ly + 8, 37, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6eb5af'; ctx.lineWidth = 6;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(lx - 66, ly + 24 + i * 14);
      ctx.bezierCurveTo(lx - 30, ly + 40 + i * 14, lx + 30, ly + 14 + i * 14, lx + 66, ly + 30 + i * 14);
      ctx.stroke();
    }

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2c3b57';
    ctx.font = '700 88px ' + FONT;
    ctx.fillText('木犀便利店', 255, 88);
    ctx.fillStyle = '#5f7b8c';
    ctx.font = '600 24px ' + FONT;
    ctx.fillText('N A M I I R O   M A R T', 262, 151);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#6c9a98';
    ctx.font = '600 28px ' + FONT;
    ctx.fillText('梧桐街 2 号', w - 70, 78);
    ctx.fillStyle = '#c48e74';
    ctx.font = '600 22px ' + FONT;
    ctx.fillText('OPEN 24 HOURS  ·  SEASIDE STORE', w - 70, 124);

    // tiny accent line
    ctx.fillStyle = '#f0a381';
    ctx.fillRect(w - 348, 154, 278, 5);
    ctx.fillStyle = '#82c9bd';
    ctx.fillRect(w - 348, 164, 190, 4);
  });
}

function sideSignTexture() {
  return canvasTexture(520, 190, (ctx, w, h) => {
    ctx.fillStyle = '#fdf7e9'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#a8d7c8'; ctx.lineWidth = 5; ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.fillStyle = '#2d3d58'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 60px ' + FONT;
    ctx.fillText('木犀', w / 2, 74);
    ctx.fillStyle = '#6b8e99'; ctx.font = '600 23px ' + FONT;
    ctx.fillText('MART  ·  SEASIDE', w / 2, 136);
  });
}

function floorTexture() {
  const tex = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#d3c9b2'; ctx.fillRect(0, 0, w, h);
    const n = 4, s = w / n;
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if ((i + j) % 2 === 0) {
          ctx.fillStyle = '#b8c1af'; ctx.fillRect(i * s, j * s, s, s);
        } else {
          ctx.fillStyle = '#d9cfb8'; ctx.fillRect(i * s, j * s, s, s);
        }
      }
    }
    ctx.strokeStyle = 'rgba(95,110,108,0.16)'; ctx.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      ctx.beginPath(); ctx.moveTo(i * s, 0); ctx.lineTo(i * s, h); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i * s); ctx.lineTo(w, i * s); ctx.stroke();
    }
    const R = rng(9);
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = 'rgba(120,125,115,' + (0.015 + R() * 0.03) + ')';
      ctx.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2);
    }
    const glow = ctx.createLinearGradient(0, 0, 0, h);
    glow.addColorStop(0, 'rgba(255,236,194,0.16)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.2, 1.2);
  return tex;
}

function reflectionTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,226,190,0.22)');
    g.addColorStop(0.35, 'rgba(255,206,170,0.08)');
    g.addColorStop(0.55, 'rgba(130,180,205,0.04)');
    g.addColorStop(1, 'rgba(255,250,235,0.0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const R = rng(21);
    for (let i = 0; i < 14; i++) {
      const x = R() * w;
      ctx.strokeStyle = 'rgba(255,236,210,' + (0.025 + R() * 0.055) + ')';
      ctx.lineWidth = 2 + R() * 14;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 20, h * 0.3, x - 20, h * 0.7, x + 10, h);
      ctx.stroke();
    }
  });
}

function softFogTexture() {
  return canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.85)');
    g.addColorStop(0.35, 'rgba(235,250,255,0.36)');
    g.addColorStop(0.7, 'rgba(220,245,255,0.10)');
    g.addColorStop(1, 'rgba(220,245,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  });
}

function matTexture() {
  return canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#375c58'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d8ead6'; ctx.lineWidth = 8; ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = '#f0e7cf'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 74px ' + FONT;
    ctx.fillText('欢迎光临', w / 2, h * 0.46);
    ctx.fillStyle = '#bcdbcf'; ctx.font = '500 30px ' + FONT;
    ctx.fillText('WELCOME  ·  NAMI IRO MART', w / 2, h * 0.72);
  });
}

/* ---------------------------------------------------------------- *
 *  Helpers
 * ---------------------------------------------------------------- */

function productInstances(parent, opts) {
  const { count, geometry, colors, positions, scales } = opts;
  const mesh = new THREE.InstancedMesh(geometry, toon(0xffffff), count);
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  for (let i = 0; i < count; i++) {
    dummy.position.set(positions[i][0], positions[i][1], positions[i][2]);
    const sc = scales ? scales[i] : [1, 1, 1];
    dummy.scale.set(sc[0], sc[1], sc[2]);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    c.set(colors[i % colors.length]);
    mesh.setColorAt(i, c);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.castShadow = true; mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function shadowed(mesh) {
  mesh.castShadow = true; mesh.receiveShadow = true;
  return mesh;
}

/* ---------------------------------------------------------------- *
 *  Shell
 * ---------------------------------------------------------------- */

function buildShell(group) {
  const shell = new THREE.Group();
  shell.name = 'store-shell';
  group.add(shell);

  // foundation + raised interior floor
  addBox(shell, { w: W + 0.35, h: 0.22, d: D + 0.32, color: 0xcfc6ae, pos: [CX, 0.11, CZ], outline: 0.02, rounded: 0.035 });
  addBox(shell, { w: W - 0.22, h: 0.12, d: D - 0.2, color: 0xece2cb, pos: [CX, FLOOR - 0.05, CZ], receive: true });

  const ft = floorTexture();
  const floorMat = standard(0xffffff, { roughness: 0.36, metalness: 0.02, envMapIntensity: 0.9 });
  floorMat.map = ft;
  addPlane(shell, { w: W - 0.24, h: D - 0.22, mat: floorMat, pos: [CX, FLOOR + 0.011, CZ], rot: [-Math.PI / 2, 0, 0] });

  // front step
  addBox(shell, { w: W - 0.1, h: 0.12, d: 0.5, color: 0xd8cdb5, pos: [CX, 0.06, FRONT + 0.25], outline: 0.012 });

  // walls
  addBox(shell, { w: 0.18, h: 3.02, d: D, color: 0xf2e8d2, pos: [S.x0 + 0.09, 1.66, CZ], outline: 0.025 });
  addBox(shell, { w: 0.18, h: 3.02, d: D, color: 0xf2e8d2, pos: [S.x1 - 0.09, 1.66, CZ], outline: 0.025 });
  addBox(shell, { w: W - 0.36, h: 3.02, d: 0.18, color: 0xf2e8d2, pos: [CX, 1.66, BACK + 0.09], outline: 0.025 });

  // warm interior skin
  addBox(shell, { w: 0.035, h: 2.7, d: D - 0.45, color: 0xffedcf, pos: [S.x0 + 0.2, 1.62, CZ], cast: false });
  addBox(shell, { w: 0.035, h: 2.7, d: D - 0.45, color: 0xffedcf, pos: [S.x1 - 0.2, 1.62, CZ], cast: false });
  addBox(shell, { w: W - 0.5, h: 2.7, d: 0.035, color: 0xffedcf, pos: [CX, 1.62, BACK + 0.2], cast: false });

  // warm ceiling with light troughs
  addBox(shell, { w: W - 0.3, h: 0.12, d: D - 0.3, color: 0xf3e5c9, pos: [CX, CEIL, CZ], receive: false });
  for (let i = 0; i < 3; i++) {
    const x = -3.65 + i * 2.55;
    addBox(shell, { w: 0.24, h: 0.05, d: 3.5, mat: basic(0xffb878, { toneMapped: false }), pos: [x, CEIL - 0.09, -0.7], cast: false });
    addBox(shell, { w: 0.42, h: 0.035, d: 3.7, color: 0xf7ecd5, pos: [x, CEIL - 0.02, -0.7], cast: false });
  }

  // roof slab and parapet
  addBox(shell, { w: W + 0.2, h: 0.26, d: D + 0.2, color: 0xe6dcc6, pos: [CX, 4.03, CZ], outline: 0.02 });
  addBox(shell, { w: W + 0.24, h: 0.22, d: 0.16, color: 0xf8f0dd, pos: [CX, 4.32, FRONT + 0.02], outline: 0.016 });
  addBox(shell, { w: W + 0.24, h: 0.22, d: 0.16, color: 0xf8f0dd, pos: [CX, 4.32, BACK - 0.02], outline: 0.016 });
  addBox(shell, { w: 0.16, h: 0.22, d: D + 0.2, color: 0xf8f0dd, pos: [S.x0 - 0.02, 4.32, CZ], outline: 0.016 });
  addBox(shell, { w: 0.16, h: 0.22, d: D + 0.2, color: 0xf8f0dd, pos: [S.x1 + 0.02, 4.32, CZ], outline: 0.016 });

  // front kick wall / baseband
  addBox(shell, { w: W + 0.04, h: 0.34, d: 0.15, color: 0xf3e9d2, pos: [CX, 0.34, FRONT + 0.02], outline: 0.012 });
  addBox(shell, { w: W + 0.06, h: 0.11, d: 0.18, color: PALETTE.mintDeep, pos: [CX, 0.23, FRONT + 0.03], outline: 0.008 });

  // header beam, fascia and sign band
  addBox(shell, { w: W + 0.05, h: 0.26, d: 0.2, color: 0xf2e8d2, pos: [CX, 2.99, FRONT + 0.02], outline: 0.014 });
  addBox(shell, { w: W + 0.12, h: 0.9, d: 0.28, color: 0xf7efdc, pos: [CX, 3.62, FRONT + 0.08], outline: 0.022 });

  // sign lightbox
  const signTex = storeSignTexture();
  const signMat = basic(0xffffff, { map: signTex, toneMapped: true });
  signMat.color.setRGB(1.18, 1.13, 1.04);
  const signPlane = new THREE.Mesh(new THREE.PlaneGeometry(8.55, 0.73), signMat);
  signPlane.position.set(CX, 3.62, FRONT + 0.235);
  shell.add(signPlane);
  addGlow(shell, { color: 0xffe4b3, size: 5.8, pos: [CX, 3.62, FRONT + 0.3], opacity: 0.10, scale: [6.5, 2.0] });

  // small projecting sign on the right wall
  addBox(shell, { w: 0.16, h: 0.85, d: 1.2, color: 0xf8f0dd, pos: [S.x1 + 0.18, 3.05, 0.85], outline: 0.016 });
  const sideTex = sideSignTexture();
  addTexturedPlane(shell, { w: 1.02, h: 0.37, tex: sideTex, pos: [S.x1 + 0.265, 3.05, 0.85], rot: [0, Math.PI / 2, 0] });

  // corner trims / downpipes
  addBox(shell, { w: 0.12, h: 3.8, d: 0.12, color: PALETTE.mint, pos: [S.x0 + 0.04, 2.0, FRONT - 0.03], outline: 0.01 });
  addBox(shell, { w: 0.12, h: 3.8, d: 0.12, color: PALETTE.mint, pos: [S.x1 - 0.04, 2.0, FRONT - 0.03], outline: 0.01 });
  addCyl(shell, { rt: 0.055, rb: 0.055, h: 4.1, color: 0x9aa9ad, pos: [S.x0 - 0.1, 2.05, FRONT - 0.08], seg: 10 });
  addCyl(shell, { rt: 0.055, rb: 0.055, h: 4.1, color: 0x9aa9ad, pos: [S.x1 + 0.1, 2.05, BACK + 0.14], seg: 10 });

  // hanging exterior lamp above the door
  addBox(shell, { w: 0.44, h: 0.08, d: 0.32, color: 0x50646d, pos: [CX, 2.78, FRONT + 0.4], outline: 0.008 });
  addBox(shell, { w: 0.32, h: 0.035, d: 0.22, mat: basic(0xffc985, { toneMapped: false }), pos: [CX, 2.73, FRONT + 0.4], cast: false });
  addGlow(shell, { color: 0xffd399, size: 1.6, pos: [CX, 2.68, FRONT + 0.48], opacity: 0.5 });

  // roof clutter
  addCyl(shell, { rt: 0.09, rb: 0.09, h: 1.2, color: 0x8a9aa0, pos: [2.5, 4.85, -1.8], seg: 10 });
  addCyl(shell, { rt: 0.32, rb: 0.32, h: 0.5, color: 0xe6ddc9, pos: [-4.6, 4.56, -2.2], seg: 16 });
  addBox(shell, { w: 0.9, h: 0.08, d: 0.9, color: 0x8fa0a3, pos: [2.5, 4.18, -1.8], outline: 0.008 });
  addCyl(shell, { rt: 0.03, rb: 0.03, h: 2.1, color: 0x6c7c86, pos: [3.1, 5.15, -2.4], seg: 6 });
  addSphere(shell, { r: 0.1, color: 0xffb48c, pos: [3.1, 6.2, -2.4], seg: 10 });

  return { shell, signMat };
}

/* ---------------------------------------------------------------- *
 *  Glass storefront + automatic door
 * ---------------------------------------------------------------- */

function buildStorefront(group, refs) {
  const front = new THREE.Group();
  front.name = 'storefront';
  group.add(front);

  const frameMat = toon(0x5f9f9a);
  const sillMat = toon(0xf2e7d0);

  // top and bottom rails
  addBox(front, { w: W - 0.04, h: 0.09, d: 0.12, mat: frameMat, pos: [CX, 2.91, FRONT + 0.02], outline: 0.008 });
  addBox(front, { w: W - 0.04, h: 0.11, d: 0.12, mat: frameMat, pos: [CX, 0.42, FRONT + 0.02], outline: 0.008 });

  // outer posts
  addBox(front, { w: 0.11, h: 2.62, d: 0.12, mat: frameMat, pos: [S.x0 + 0.08, 1.66, FRONT + 0.02], outline: 0.008 });
  addBox(front, { w: 0.11, h: 2.62, d: 0.12, mat: frameMat, pos: [S.x1 - 0.08, 1.66, FRONT + 0.02], outline: 0.008 });

  const mullions = [-4.15, -2.95, -1.92, -0.08, 1.05, 2.18];
  for (const x of mullions) {
    addBox(front, { w: 0.07, h: 2.54, d: 0.11, mat: frameMat, pos: [x, 1.66, FRONT + 0.02], outline: 0.006 });
  }

  // left window: 3 panes; right window: 3 panes
  const glassMat = glass(0xd6eef1, 0.045);
  const leftPanes = [[-5.56, -4.19], [-4.11, -2.99], [-2.91, -1.96]];
  const rightPanes = [[-0.04, 1.01], [1.09, 2.14], [2.22, 3.56]];
  for (const [a, b] of leftPanes.concat(rightPanes)) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 2.45), glassMat);
    mesh.position.set((a + b) / 2, 1.68, FRONT + 0.085);
    mesh.renderOrder = 3;
    front.add(mesh);
  }
  addBox(front, { w: W - 0.25, h: 0.06, d: 0.14, mat: sillMat, pos: [CX, 0.36, FRONT + 0.1], cast: false });

  // subtle glass reflections
  const reflTex = reflectionTexture();
  const reflMat = basic(0xffffff, { map: reflTex, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  for (const [a, b] of [[-5.5, -2.0], [0.0, 3.5]]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(b - a, 2.3), reflMat);
    p.position.set((a + b) / 2, 1.66, FRONT + 0.095);
    p.renderOrder = 4;
    front.add(p);
  }

  // door frame
  addBox(front, { w: 0.1, h: 2.58, d: 0.15, mat: frameMat, pos: [-1.92, 1.66, FRONT + 0.04], outline: 0.008 });
  addBox(front, { w: 0.1, h: 2.58, d: 0.15, mat: frameMat, pos: [-0.08, 1.66, FRONT + 0.04], outline: 0.008 });
  addBox(front, { w: 1.9, h: 0.12, d: 0.16, mat: frameMat, pos: [CX, 2.68, FRONT + 0.04], outline: 0.008 });

  // automatic sliding doors
  const doorRoot = new THREE.Group();
  doorRoot.position.set(CX, 0, FRONT + 0.07);
  front.add(doorRoot);

  function makeDoorPanel(side) {
    const g = new THREE.Group();
    const panel = new THREE.Group();
    const glassM = glass(0xd8eff2, 0.045);
    const frameM = standard(0xc7d7d3, { roughness: 0.3, metalness: 0.5 });
    addBox(panel, { w: 0.84, h: 0.07, d: 0.08, mat: frameM, pos: [0, 2.45, 0], outline: 0.005 });
    addBox(panel, { w: 0.84, h: 0.07, d: 0.08, mat: frameM, pos: [0, 0.43, 0], outline: 0.005 });
    addBox(panel, { w: 0.06, h: 2.1, d: 0.08, mat: frameM, pos: [-0.39, 1.44, 0], outline: 0.005 });
    addBox(panel, { w: 0.06, h: 2.1, d: 0.08, mat: frameM, pos: [0.39, 1.44, 0], outline: 0.005 });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 1.98), glassM);
    pane.position.set(0, 1.44, 0.01); pane.renderOrder = 3; panel.add(pane);
    addBox(panel, { w: 0.045, h: 0.72, d: 0.05, mat: standard(0xc8d1ce, { roughness: 0.22, metalness: 0.7 }), pos: [side * 0.31, 1.35, 0.07], outline: 0.004 });
    // small applied decal stripe
    addBox(panel, { w: 0.72, h: 0.055, d: 0.015, color: 0x8ccfc4, pos: [0, 0.67, 0.05], cast: false });
    panel.position.x = side * 0.44;
    g.add(panel);
    doorRoot.add(g);
    return { g, panel, baseX: side * 0.44 };
  }
  refs.doorLeft = makeDoorPanel(-1);
  refs.doorRight = makeDoorPanel(1);

  // doorway threshold light
  addBox(front, { w: 1.75, h: 0.03, d: 0.25, mat: basic(0xffe0ad, { toneMapped: false, transparent: true, opacity: 0.9 }), pos: [CX, 0.17, FRONT + 0.08], cast: false });
  const spill = addPlane(front, {
    w: 2.4, h: 1.3, mat: basic(0xffd6a2, { transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    pos: [CX, 0.075, FRONT + 1.02], rot: [-Math.PI / 2, 0, 0], receive: false,
  });
  spill.renderOrder = 2;
  refs.spill = spill;

  // 24H sticker
  const stickerTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(245,240,220,0.94)';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, 104, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6aaaa1'; ctx.lineWidth = 9; ctx.stroke();
    ctx.fillStyle = '#2c3d58'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 110px ' + FONT; ctx.fillText('24', w / 2, h / 2 - 8);
    ctx.font = '600 24px ' + FONT; ctx.fillText('H O U R S', w / 2, h / 2 + 73);
  });
  const sticker = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), basic(0xffffff, { map: stickerTex, transparent: true, depthWrite: false }));
  sticker.position.set(-4.95, 2.15, FRONT + 0.105); sticker.renderOrder = 5; front.add(sticker);

  // small summer window stickers / menu decals
  function windowSticker(draw, w, h, px, py, pw, ph) {
    const tex = canvasTexture(w, h, draw);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), basic(0xffffff, { map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    mesh.position.set(px, py, FRONT + 0.105);
    mesh.renderOrder = 5;
    front.add(mesh);
    return mesh;
  }
  windowSticker((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(246,238,215,0.95)';
    roundRectPath(ctx, 10, 10, w - 20, h - 20, 32); ctx.fill();
    ctx.strokeStyle = '#e09a84'; ctx.lineWidth = 7; ctx.stroke();
    ctx.fillStyle = '#49635f'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 50px ' + FONT; ctx.fillText('炸鸡', w / 2, h * 0.38);
    ctx.fillStyle = '#c4705d'; ctx.font = '600 32px ' + FONT; ctx.fillText('现炸', w / 2, h * 0.64);
  }, 340, 240, 1.45, 1.95, 0.25, 0.18);
  windowSticker((ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(161,214,201,0.94)';
    ctx.beginPath(); ctx.arc(w / 2, h / 2, w * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#f6ead4'; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = '#fbf6e8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 58px ' + FONT; ctx.fillText('雪糕', w / 2, h * 0.42);
    ctx.font = '600 26px ' + FONT; ctx.fillText('ICE CREAM', w / 2, h * 0.66);
  }, 300, 300, -4.52, 1.92, 0.26, 0.26);

  // OPEN sign hanging inside
  const openTex = canvasTexture(512, 220, (ctx, w, h) => {
    ctx.fillStyle = '#fbf1d8'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e9a486'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#34435b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 88px ' + FONT; ctx.fillText('OPEN', w / 2, h / 2 - 8);
    ctx.fillStyle = '#78aaa2'; ctx.font = '600 28px ' + FONT; ctx.fillText('欢迎光临', w / 2, h / 2 + 66);
  });
  const open = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.24), basic(0xffffff, { map: openTex, side: THREE.DoubleSide }));
  open.position.set(-0.55, 2.1, 0.02); doorRoot.add(open);

  return { front };
}

/* ---------------------------------------------------------------- *
 *  Interior
 * ---------------------------------------------------------------- */

function buildInterior(group, refs) {
  const inside = new THREE.Group();
  inside.name = 'store-interior';
  group.add(inside);

  const productColors = [0xef7f6d, 0xf2c75d, 0x62c4b3, 0xeacb9f, 0x7fb7de, 0xe38ba0, 0xbdd77e, 0xb18fd0];

  /* back wall drinks cabinet */
  const fridge = new THREE.Group();
  fridge.position.set(0, 0, 0);
  inside.add(fridge);
  const fx0 = -5.12, fx1 = 0.55, fy0 = 0.24, fy1 = 2.6;
  const fw = fx1 - fx0, fcx = (fx0 + fx1) / 2;
  addBox(fridge, { w: fw, h: fy1 - fy0, d: 0.42, color: 0xdfe7dd, pos: [fcx, (fy0 + fy1) / 2, -2.72], outline: 0.016 });
  addBox(fridge, { w: fw - 0.14, h: fy1 - fy0 - 0.14, d: 0.28, color: 0xbfe3e8, pos: [fcx, (fy0 + fy1) / 2, -2.66], cast: false });
  const coldPanel = addPlane(fridge, {
    w: fw - 0.2, h: fy1 - fy0 - 0.18, mat: basic(0xdff6ff, { transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false }),
    pos: [fcx, (fy0 + fy1) / 2, -2.54], rot: [0, 0, 0], receive: false,
  });
  coldPanel.renderOrder = 1;

  // shelves
  const shelfYs = [0.58, 1.08, 1.58, 2.08];
  for (const y of shelfYs) {
    addBox(fridge, { w: fw - 0.24, h: 0.035, d: 0.3, color: 0xc9d6d1, pos: [fcx, y, -2.62], cast: false });
  }
  // bottle instances
  const bottlePositions = [], bottleColors = [], capPositions = [];
  const rand = rng(4);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 18; i++) {
      const x = fx0 + 0.3 + i * ((fw - 0.55) / 17);
      const z = -2.62 + (row % 2) * 0.02;
      bottlePositions.push([x, shelfYs[row] + 0.145, z]);
      bottleColors.push(productColors[(i + row * 3) % productColors.length]);
      capPositions.push([x, shelfYs[row] + 0.29, z]);
    }
  }
  productInstances(fridge, { count: bottlePositions.length, geometry: cylinderGeo(0.052, 0.058, 0.24, 8), colors: bottleColors, positions: bottlePositions });
  productInstances(fridge, { count: capPositions.length, geometry: cylinderGeo(0.045, 0.045, 0.04, 8), colors: [0xf7f1df], positions: capPositions });

  // four glass doors
  const doorFrameMat = standard(0xb9c6c4, { roughness: 0.28, metalness: 0.6 });
  for (let i = 0; i < 4; i++) {
    const x0 = fx0 + 0.1 + i * ((fw - 0.2) / 4);
    const dw = (fw - 0.2) / 4;
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(dw - 0.08, 2.15), glass(0xd3edf0, 0.11));
    pane.position.set(x0 + dw / 2, 1.42, -2.53); pane.renderOrder = 3; fridge.add(pane);
    addBox(fridge, { w: dw - 0.06, h: 0.045, d: 0.05, mat: doorFrameMat, pos: [x0 + dw / 2, 2.48, -2.5], outline: 0.004 });
    addBox(fridge, { w: dw - 0.06, h: 0.045, d: 0.05, mat: doorFrameMat, pos: [x0 + dw / 2, 0.32, -2.5], outline: 0.004 });
    addBox(fridge, { w: 0.045, h: 2.2, d: 0.05, mat: doorFrameMat, pos: [x0 + 0.03, 1.4, -2.5], outline: 0.004 });
  }

  // cold fog billboards
  const fogTex = softFogTexture();
  refs.fog = [];
  for (let i = 0; i < 5; i++) {
    const mat = new THREE.SpriteMaterial({ map: fogTex, color: 0xe6f8ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const s = new THREE.Sprite(mat);
    s.position.set(fx0 + 0.8 + i * 1.1, 0.6, -2.48);
    s.scale.set(0.9, 1.3, 1);
    s.renderOrder = 4;
    fridge.add(s);
    refs.fog.push(s);
  }

  // cold light
  const cold = new THREE.PointLight(0xc8f0ff, 11, 5.5, 2);
  cold.position.set(fcx, 2.1, -2.25);
  inside.add(cold);

  /* bento display along left wall */
  const bento = new THREE.Group();
  inside.add(bento);
  const bx = -5.28, bz0 = -2.3, bz1 = 0.5;
  addBox(bento, { w: 0.36, h: 1.42, d: bz1 - bz0, color: 0xe8e3d2, pos: [bx, 0.88, (bz0 + bz1) / 2], outline: 0.014 });
  for (let i = 0; i < 3; i++) {
    const y = 0.46 + i * 0.4;
    addBox(bento, { w: 0.44, h: 0.03, d: bz1 - bz0 - 0.1, color: 0xcbd4cb, pos: [bx + 0.05, y, (bz0 + bz1) / 2], cast: false });
    for (let j = 0; j < 7; j++) {
      const z = bz0 + 0.2 + j * 0.33;
      const lid = productColors[(j + i) % productColors.length];
      addBox(bento, { w: 0.22, h: 0.07, d: 0.26, color: lid, pos: [bx + 0.09, y + 0.05, z], cast: false });
      addBox(bento, { w: 0.15, h: 0.015, d: 0.16, color: 0xf7edd5, pos: [bx + 0.09, y + 0.09, z], cast: false });
    }
  }
  const bentoGlass = new THREE.Mesh(new THREE.PlaneGeometry(bz1 - bz0 - 0.06, 1.28), glass(0xd9eef0, 0.08));
  bentoGlass.rotation.y = Math.PI / 2;
  bentoGlass.position.set(bx + 0.23, 0.89, (bz0 + bz1) / 2);
  bentoGlass.renderOrder = 3;
  bento.add(bentoGlass);
  addBox(bento, { w: 0.04, h: 0.04, d: bz1 - bz0 - 0.04, color: 0x8fb8ad, pos: [bx + 0.22, 1.57, (bz0 + bz1) / 2], cast: false });

  // onigiri tray at the end of the bento run
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 3), toon(0xf7f1df));
    g.rotation.z = Math.PI / 2;
    g.rotation.y = Math.PI / 6;
    g.position.set(bx + 0.1, 1.55, bz0 + 0.25 + i * 0.24);
    g.castShadow = true;
    bento.add(g);
    addBox(bento, { w: 0.12, h: 0.05, d: 0.08, color: 0x2c4b43, pos: [bx + 0.1, 1.55, bz0 + 0.25 + i * 0.24], cast: false });
  }

  /* gondola shelves */
  function buildGondola(x0, x1, z, seed) {
    const g = new THREE.Group();
    inside.add(g);
    const width = x1 - x0, cx = (x0 + x1) / 2;
    addBox(g, { w: width, h: 0.14, d: 0.92, color: 0xcdc5b1, pos: [cx, 0.29, z], outline: 0.014 });
    addBox(g, { w: width, h: 1.52, d: 0.07, color: 0xf0e7d2, pos: [cx, 1.03, z], outline: 0.008 });
    addBox(g, { w: 0.06, h: 1.46, d: 0.9, color: 0x86c8b8, pos: [x0 + 0.03, 1.02, z], cast: false });
    addBox(g, { w: 0.06, h: 1.46, d: 0.9, color: 0x86c8b8, pos: [x1 - 0.03, 1.02, z], cast: false });
    const levels = [0.56, 1.18];
    for (const y of levels) {
      addBox(g, { w: width, h: 0.045, d: 0.9, color: 0xd7d0be, pos: [cx, y, z], cast: false });
      addBox(g, { w: width, h: 0.045, d: 0.9, color: 0xd7d0be, pos: [cx, y, z], cast: false });
      // products on both sides
      for (const side of [-1, 1]) {
        const pz = z + side * 0.33;
        const count = Math.max(8, Math.floor(width / 0.22));
        const positions = [], colors = [];
        const R = rng(seed + side + Math.round(y * 10));
        for (let i = 0; i < count; i++) {
          positions.push([x0 + 0.16 + i * ((width - 0.32) / (count - 1)), y + 0.12, pz + (R() - 0.5) * 0.04]);
          colors.push(productColors[Math.floor(R() * productColors.length)]);
        }
        productInstances(g, { count, geometry: boxGeo(0.12, 0.16, 0.1), colors, positions });
      }
    }
    // top display
    const R = rng(seed + 99);
    for (let i = 0; i < 5; i++) {
      addBox(g, {
        w: 0.22, h: 0.2 + R() * 0.16, d: 0.28,
        color: productColors[(i + seed) % productColors.length],
        pos: [x0 + 0.3 + i * (width - 0.6) / 4, 1.93, z + (R() - 0.5) * 0.12],
        outline: 0.006,
      });
    }
    return g;
  }
  buildGondola(-4.65, -2.45, -1.95, 2);
  buildGondola(-4.65, -2.45, -0.55, 7);
  buildGondola(-0.05, 1.9, -1.95, 13);

  /* magazine rack near the left window */
  const mag = new THREE.Group();
  inside.add(mag);
  const magX = -4.55, magZ = 1.38;
  addBox(mag, { w: 1.45, h: 0.72, d: 0.42, color: 0xe9dfc9, pos: [magX, 0.53, magZ], outline: 0.012 });
  for (let i = 0; i < 6; i++) {
    const m = addBox(mag, {
      w: 0.19, h: 0.3, d: 0.03, color: productColors[(i + 3) % productColors.length],
      pos: [magX - 0.54 + i * 0.22, 0.9 + (i % 2) * 0.04, magZ + 0.2],
      rot: [0, 0, (i % 2 ? 1 : -1) * 0.03], outline: 0.005,
    });
    addBox(mag, { w: 0.15, h: 0.16, d: 0.006, color: 0xfff6e4, pos: [magX - 0.54 + i * 0.22, 0.92, magZ + 0.218], cast: false });
  }
  addBox(mag, { w: 1.45, h: 0.06, d: 0.44, color: 0x7cad9f, pos: [magX, 0.18, magZ], cast: false });

  /* summer limited display near the left window */
  const summer = new THREE.Group();
  inside.add(summer);
  addBox(summer, { w: 1.55, h: 0.5, d: 0.46, color: 0xf1e7d2, pos: [-2.95, 0.45, 1.42], outline: 0.012 });
  addBox(summer, { w: 1.45, h: 0.05, d: 0.4, color: 0xf7f0de, pos: [-2.95, 0.7, 1.42], cast: false });

  // swim ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.085, 8, 18), toon(0xf09a8b));
  ring.position.set(-2.35, 0.98, 1.47); ring.rotation.x = 0.2; ring.rotation.z = 0.1;
  ring.castShadow = true; summer.add(ring);
  const ringStripe = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.025, 6, 18), toon(0xfff2dc));
  ringStripe.position.copy(ring.position); ringStripe.rotation.copy(ring.rotation); summer.add(ringStripe);

  // fireworks tubes
  for (let i = 0; i < 5; i++) {
    addCyl(summer, { rt: 0.035, rb: 0.035, h: 0.36, color: [0xef8e7f, 0xf3ca7d, 0x7fc9c1, 0xa9c6e0, 0xf0a9b7][i], pos: [-3.55 + i * 0.1, 0.94, 1.36], seg: 8 });
  }
  // sunscreen bottles
  for (let i = 0; i < 3; i++) {
    addCyl(summer, { rt: 0.055, rb: 0.065, h: 0.2, color: [0xf3d590, 0xf0b0a8, 0x9ad2c4][i], pos: [-3.2, 0.86, 1.53], seg: 10 });
  }
  // mosquito coil box + beach ball
  addBox(summer, { w: 0.22, h: 0.08, d: 0.17, color: 0x7fb4a5, pos: [-3.4, 0.8, 1.28], outline: 0.005 });
  const ball = addSphere(summer, { r: 0.16, color: 0xf5d68a, pos: [-2.0, 0.88, 1.33], seg: 12 });
  addSphere(summer, { r: 0.162, color: 0xf09a8b, pos: [-2.0, 0.88, 1.33], seg: 12, scale: [1, 0.35, 1] });
  // little sign
  const summerSign = canvasTexture(420, 210, (ctx, w, h) => {
    ctx.fillStyle = '#faf1db'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e8a48b'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#34435b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 54px ' + FONT; ctx.fillText('夏日微风', w / 2, 70);
    ctx.fillStyle = '#7fa9a1'; ctx.font = '600 24px ' + FONT; ctx.fillText('SUMMER LIMITED', w / 2, 122);
    ctx.fillStyle = '#e8a48b'; ctx.fillRect(70, 158, w - 140, 7);
  });
  addTexturedPlane(summer, { w: 0.5, h: 0.25, tex: summerSign, pos: [-3.42, 0.94, 1.63], rot: [-0.2, 0, 0] });
  addBox(summer, { w: 0.06, h: 0.24, d: 0.04, color: 0x8e7a62, pos: [-3.42, 0.8, 1.62], cast: false });

  /* ice cream chest freezer near the right window */
  const ice = new THREE.Group();
  inside.add(ice);
  const iceX = 1.82, iceZ = 1.4;
  addBox(ice, { w: 1.6, h: 0.62, d: 0.56, color: 0xf3f1e6, pos: [iceX, 0.5, iceZ], outline: 0.014 });
  addBox(ice, { w: 1.52, h: 0.05, d: 0.48, color: 0xc9e3df, pos: [iceX, 0.8, iceZ], cast: false });
  const iceGlass = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.4), glass(0xcfeeed, 0.2));
  iceGlass.rotation.x = -Math.PI / 2;
  iceGlass.position.set(iceX, 0.84, iceZ); iceGlass.renderOrder = 3; ice.add(iceGlass);
  const R = rng(17);
  for (let i = 0; i < 12; i++) {
    addBox(ice, { w: 0.16, h: 0.08, d: 0.15, color: productColors[i % productColors.length], pos: [iceX - 0.6 + (i % 4) * 0.38, 0.82, iceZ - 0.14 + Math.floor(i / 4) * 0.14], cast: false });
  }
  addBox(ice, { w: 0.55, h: 0.06, d: 0.32, color: 0xf5b4a5, pos: [iceX, 0.86, iceZ - 0.16], cast: false });
  const iceSign = canvasTexture(400, 170, (ctx, w, h) => {
    ctx.fillStyle = '#fbf2dc'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#8fc9c0'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#30435b'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 56px ' + FONT; ctx.fillText('冰淇淋', w / 2, 65);
    ctx.fillStyle = '#e58d83'; ctx.font = '600 25px ' + FONT; ctx.fillText('COLD  ·  SWEET  ·  SUMMER', w / 2, 122);
  });
  addTexturedPlane(ice, { w: 0.86, h: 0.36, tex: iceSign, pos: [iceX, 1.03, iceZ + 0.22], rot: [0, 0, 0] });
  addBox(ice, { w: 0.06, h: 0.2, d: 0.05, color: 0xb2bcb4, pos: [iceX, 0.92, iceZ + 0.2], cast: false });

  /* cashier counter */
  const counter = new THREE.Group();
  inside.add(counter);
  addBox(counter, { w: 1.95, h: 0.92, d: 1.0, color: 0xe8e1ce, pos: [2.15, 0.62, -0.45], outline: 0.016 });
  addBox(counter, { w: 1.99, h: 0.075, d: 1.04, color: 0xeedcbb, pos: [2.15, 1.11, -0.45], outline: 0.01 });
  addBox(counter, { w: 1.9, h: 0.7, d: 0.04, color: 0x8ec6b8, pos: [2.15, 0.56, 0.06], cast: false });
  for (let i = 0; i < 5; i++) {
    addBox(counter, { w: 0.05, h: 0.56, d: 0.02, color: 0x6fa99e, pos: [1.33 + i * 0.38, 0.53, 0.085], cast: false });
  }
  // register
  addBox(counter, { w: 0.34, h: 0.08, d: 0.26, color: 0x4a5a64, pos: [1.55, 1.16, -0.3], outline: 0.008 });
  addBox(counter, { w: 0.22, h: 0.23, d: 0.06, color: 0x323f4c, pos: [1.55, 1.3, -0.32], rot: [-0.22, 0, 0], outline: 0.006 });
  addBox(counter, { w: 0.17, h: 0.16, d: 0.012, mat: basic(0x9edbcf, { toneMapped: false }), pos: [1.55, 1.31, -0.28], rot: [-0.22, 0, 0], cast: false });
  addBox(counter, { w: 0.3, h: 0.06, d: 0.2, color: 0x455761, pos: [1.92, 1.17, -0.08], outline: 0.005 });
  addBox(counter, { w: 0.12, h: 0.16, d: 0.1, color: 0x394b55, pos: [1.28, 1.19, -0.05], outline: 0.004 });
  // coffee / iced coffee machine
  addBox(counter, { w: 0.44, h: 0.58, d: 0.36, color: 0xd7d8d0, pos: [2.63, 1.39, -0.42], outline: 0.012 });
  addBox(counter, { w: 0.4, h: 0.16, d: 0.02, mat: basic(0x86c9c9, { toneMapped: false }), pos: [2.63, 1.55, -0.235], cast: false });
  addBox(counter, { w: 0.14, h: 0.11, d: 0.02, color: 0x59696e, pos: [2.63, 1.32, -0.23], cast: false });
  addCyl(counter, { rt: 0.02, rb: 0.02, h: 0.13, color: 0x7f8d8f, pos: [2.63, 1.18, -0.18], seg: 6 });
  addCyl(counter, { rt: 0.045, rb: 0.035, h: 0.09, color: 0xf6efdd, pos: [2.63, 1.08, -0.16], seg: 10 });
  // card reader
  addBox(counter, { w: 0.13, h: 0.1, d: 0.1, color: 0x3a4b56, pos: [1.85, 1.16, 0.0], outline: 0.004 });
  addBox(counter, { w: 0.07, h: 0.02, d: 0.07, mat: basic(0x9adbd0, { toneMapped: false }), pos: [1.85, 1.22, 0.0], cast: false });
  // donation box / small plant
  addBox(counter, { w: 0.18, h: 0.16, d: 0.18, color: 0xe9b686, pos: [2.97, 1.22, -0.2], outline: 0.006 });
  addCyl(counter, { rt: 0.06, rb: 0.05, h: 0.1, color: 0xe9e3d2, pos: [2.35, 1.1, 0.02], seg: 10 });
  addSphere(counter, { r: 0.1, color: 0x7db48e, pos: [2.35, 1.22, 0.02], scale: [0.9, 1.2, 0.9], seg: 8 });

  // small fan on the counter (animated)
  const fan = new THREE.Group();
  fan.position.set(2.95, 1.27, -0.03);
  counter.add(fan);
  addCyl(fan, { rt: 0.1, rb: 0.12, h: 0.05, color: 0xd8d7cb, pos: [0, 0.02, 0], seg: 14 });
  addCyl(fan, { rt: 0.022, rb: 0.022, h: 0.28, color: 0xc6c6b9, pos: [0, 0.15, 0], seg: 8 });
  const fanHead = new THREE.Group(); fanHead.position.set(0, 0.3, 0.02); fan.add(fanHead);
  addCyl(fanHead, { rt: 0.2, rb: 0.2, h: 0.06, color: 0xd4d3c4, pos: [0, 0, 0], rot: [Math.PI / 2, 0, 0], seg: 20 });
  const blades = new THREE.Group(); fanHead.add(blades);
  for (let i = 0; i < 4; i++) {
    addBox(blades, { w: 0.18, h: 0.1, d: 0.015, color: 0xf4e4c9, pos: [0.12, 0, 0.04], rot: [0, 0, i * Math.PI / 2], cast: false });
  }
  refs.fan = blades;
  addCyl(fanHead, { rt: 0.22, rb: 0.22, h: 0.015, color: 0xc4cec9, pos: [0, 0, 0.06], rot: [Math.PI / 2, 0, 0], seg: 20, cast: false });

  // back counter along right wall
  addBox(inside, { w: 0.56, h: 0.9, d: 1.5, color: 0xe5ddc8, pos: [3.1, 0.62, -1.85], outline: 0.012 });
  addBox(inside, { w: 0.6, h: 0.06, d: 1.54, color: 0xefddba, pos: [3.1, 1.08, -1.85], cast: false });
  addBox(inside, { w: 0.3, h: 0.25, d: 0.36, color: 0xd5d4c8, pos: [3.1, 1.24, -2.25], outline: 0.006 });
  addBox(inside, { w: 0.28, h: 0.16, d: 0.02, mat: basic(0xffcf8e, { toneMapped: false }), pos: [3.1, 1.27, -2.065], cast: false });
  addBox(inside, { w: 0.4, h: 0.32, d: 0.38, color: 0x4d5a5f, pos: [3.08, 1.26, -1.5], outline: 0.008 });
  addBox(inside, { w: 0.3, h: 0.1, d: 0.02, mat: basic(0x8fbfc0, { toneMapped: false }), pos: [3.08, 1.33, -1.3], cast: false });
  addCyl(inside, { rt: 0.09, rb: 0.09, h: 0.05, color: 0xb8c3c1, pos: [3.08, 1.12, -1.6], seg: 12 });

  /* back door / storage */
  addBox(inside, { w: 0.95, h: 2.1, d: 0.08, color: 0xd7e8df, pos: [1.8, 1.26, -2.88], outline: 0.012 });
  addBox(inside, { w: 0.56, h: 0.5, d: 0.02, mat: basic(0x7aa8a2, { toneMapped: false }), pos: [1.8, 1.66, -2.83], cast: false });
  const staffTex = canvasTexture(300, 100, (ctx, w, h) => {
    ctx.fillStyle = '#f4efdf'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#45605d'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 30px ' + FONT; ctx.fillText('STAFF ONLY', w / 2, 35);
    ctx.font = '500 20px ' + FONT; ctx.fillText('闲人免进', w / 2, 72);
  });
  addTexturedPlane(inside, { w: 0.6, h: 0.2, tex: staffTex, pos: [1.8, 1.32, -2.82] });
  addBox(inside, { w: 0.06, h: 0.12, d: 0.06, color: 0x8b9a96, pos: [1.5, 1.15, -2.82], cast: false });
  const exitTex = canvasTexture(180, 70, (ctx, w, h) => {
    ctx.fillStyle = '#60b8a0'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f7f1dd'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '600 30px ' + FONT; ctx.fillText('安全出口', w / 2, h / 2 + 2);
  });
  addTexturedPlane(inside, { w: 0.34, h: 0.13, tex: exitTex, pos: [1.8, 2.42, -2.82] });

  // lockers on back wall
  for (let i = 0; i < 2; i++) {
    addBox(inside, { w: 0.38, h: 2.05, d: 0.4, color: 0xbcd8ce, pos: [2.55 + i * 0.42, 1.22, -2.68], outline: 0.01 });
    addBox(inside, { w: 0.29, h: 0.025, d: 0.015, color: 0x5f8e86, pos: [2.55 + i * 0.42, 1.65, -2.47], cast: false });
    addBox(inside, { w: 0.05, h: 0.12, d: 0.03, color: 0x6f8f88, pos: [2.55 + i * 0.42, 1.3, -2.47], cast: false });
  }

  // posters on the interior back wall
  const poster1 = posterTexture({ variant: 'festival', title: '夏日祭', subtitle: '周六 18:00', footer: '梧桐街商会' });
  addTexturedPlane(inside, { w: 0.56, h: 0.78, tex: poster1, pos: [0.85, 2.25, -2.79] });
  const poster2 = posterTexture({ variant: 'fireworks', title: '烟花大会', subtitle: '8.15 沿海路', footer: '燃放 20:00' });
  addTexturedPlane(inside, { w: 0.55, h: 0.77, tex: poster2, pos: [2.85, 2.35, -2.79], rot: [0, 0, 0.02] });
  const poster3 = posterTexture({ variant: 'ice', title: '刨冰', subtitle: '新上市', footer: '夏日限定' });
  addTexturedPlane(inside, { w: 0.5, h: 0.7, tex: poster3, pos: [-3.15, 2.2, -2.77], rot: [0, 0, -0.02] });

  // left wall poster
  const poster4 = posterTexture({ variant: 'beach', title: '海滨浴场', subtitle: '木犀湾沙滩', footer: '开放 9:00-17:00' });
  addTexturedPlane(inside, { w: 0.55, h: 0.77, tex: poster4, pos: [S.x0 + 0.235, 2.25, 0.9], rot: [0, Math.PI / 2, 0] });

  // floor direction decals
  const arrowTex = canvasTexture(300, 300, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(120,185,175,0.8)';
    ctx.beginPath(); ctx.moveTo(w / 2, 40); ctx.lineTo(w - 60, 150); ctx.lineTo(w / 2 + 35, 150); ctx.lineTo(w / 2 + 35, h - 40); ctx.lineTo(w / 2 - 35, h - 40); ctx.lineTo(w / 2 - 35, 150); ctx.lineTo(60, 150); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,248,230,0.8)'; ctx.font = '600 42px ' + FONT; ctx.textAlign = 'center'; ctx.fillText('收银台', w / 2, 250);
  });
  addPlane(inside, { w: 0.6, h: 0.6, mat: basic(0xffffff, { map: arrowTex, transparent: true, depthWrite: false }), pos: [0.8, 0.222, 0.7], rot: [-Math.PI / 2, 0, Math.PI * 0.87] });

  // ceiling details
  for (let i = 0; i < 3; i++) {
    addBox(inside, { w: 0.5, h: 0.04, d: 0.3, color: 0xd9d3c1, pos: [-3.5 + i * 3.1, 2.88, 0.15], cast: false });
  }
  addBox(inside, { w: 0.28, h: 0.12, d: 0.28, color: 0x4f5f63, pos: [-1.5, 2.82, 0.9], cast: false });
  addCyl(inside, { rt: 0.05, rb: 0.05, h: 0.24, color: 0x59686c, pos: [2.6, 2.8, 0.7], rot: [Math.PI / 2, 0, 0], seg: 8 });

  // interior warm light sources
  const warm1 = new THREE.PointLight(0xffd7a0, 21, 9, 2);
  warm1.position.set(-2.4, 2.65, 0.0); inside.add(warm1);
  const warm2 = new THREE.PointLight(0xffd8a8, 13, 6.5, 2);
  warm2.position.set(1.8, 2.5, -0.8); inside.add(warm2);
  const warm3 = new THREE.PointLight(0xffce93, 8, 5.5, 2);
  warm3.position.set(-3.9, 2.3, -1.8); inside.add(warm3);

  /* hanging summer banners near the glass */
  function bannerTexture(title, sub, c1, c2, ink, accent) {
    return canvasTexture(300, 760, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, c1); g.addColorStop(1, c2);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,250,235,0.75)'; ctx.lineWidth = 6; ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 70px ' + FONT;
      for (let i = 0; i < title.length; i++) ctx.fillText(title[i], w / 2, 130 + i * 92);
      ctx.fillStyle = accent; ctx.fillRect(52, 548, w - 104, 7);
      ctx.font = '600 30px ' + FONT;
      ctx.fillText(sub, w / 2, 640);
      ctx.fillStyle = 'rgba(255,250,235,0.9)';
      ctx.beginPath(); ctx.arc(w / 2, 700, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = accent; ctx.beginPath(); ctx.arc(w / 2, 700, 10, 0, Math.PI * 2); ctx.fill();
    });
  }
  refs.banners = [];
  const bannerData = [
    { x: -4.45, z: 1.42, title: '夏日祭', sub: '8.15 沿海路', c1: '#f3a88e', c2: '#e6897f', ink: '#fff8e8', accent: '#ffe3b0' },
    { x: -2.9, z: 1.42, title: '冰咖啡', sub: 'ICE COFFEE', c1: '#93ccbf', c2: '#6aafb0', ink: '#fdf6e4', accent: '#f8dca3' },
    { x: 1.35, z: 1.25, title: '新上市', sub: '刨冰', c1: '#f2cf86', c2: '#e9b176', ink: '#3d4a5e', accent: '#f6ede0' },
  ];
  for (const d of bannerData) {
    const holder = new THREE.Group();
    holder.position.set(d.x, 2.87, d.z);
    inside.add(holder);
    addCyl(holder, { rt: 0.018, rb: 0.018, h: 0.32, color: 0x7f8f88, pos: [0, -0.16, 0], rot: [Math.PI / 2, 0, 0], seg: 6, cast: false });
    addCyl(holder, { rt: 0.018, rb: 0.018, h: 0.34, color: 0x7f8f88, pos: [0, -0.16, 0], rot: [0, 0, Math.PI / 2], seg: 6, cast: false });
    const tex = bannerTexture(d.title, d.sub, d.c1, d.c2, d.ink, d.accent);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.82), basic(0xffffff, { map: tex, side: THREE.DoubleSide }));
    banner.position.set(0, -0.58, 0);
    holder.add(banner);
    const rod = addCyl(holder, { rt: 0.012, rb: 0.012, h: 0.34, color: 0x8e9c96, pos: [0, -0.18, 0.02], rot: [0, 0, Math.PI / 2], seg: 6, cast: false });
    refs.banners.push({ holder, phase: refs.banners.length * 1.4 });
  }

  /* warm menu lightbox above the counter */
  const menuTex = canvasTexture(900, 260, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#fff7e6'); g.addColorStop(1, '#f7e6c7');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d9ad77'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.fillStyle = '#3b4d5e'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '700 52px ' + FONT; ctx.fillText('热食档', 46, 66);
    ctx.fillStyle = '#8f7054'; ctx.font = '500 30px ' + FONT;
    ctx.fillText('炸鸡   ¥180', 46, 132);
    ctx.fillText('热狗     ¥7', 46, 183);
    ctx.fillText('薯条     ¥8', 46, 234);
    ctx.fillStyle = '#e09075'; ctx.textAlign = 'right';
    ctx.font = '600 26px ' + FONT; ctx.fillText('现炸', w - 44, 66);
    ctx.fillStyle = '#e09075'; ctx.beginPath(); ctx.arc(w - 75, 145, 36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff6e3'; ctx.textAlign = 'center'; ctx.font = '700 35px ' + FONT; ctx.fillText('HOT', w - 75, 158);
  });
  const menu = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 0.34), basic(0xffffff, { map: menuTex, toneMapped: true }));
  menu.position.set(2.1, 2.58, -0.22);
  inside.add(menu);
  addBox(inside, { w: 1.22, h: 0.38, d: 0.04, color: 0xd9b17e, pos: [2.1, 2.58, -0.245], cast: false });
  for (const x of [1.65, 2.55]) addCyl(inside, { rt: 0.008, rb: 0.008, h: 0.18, color: 0x84948e, pos: [x, 2.84, -0.23], seg: 4, cast: false });

  /* small shelf POP cards */
  const popTex = canvasTexture(260, 150, (ctx, w, h) => {
    ctx.fillStyle = '#fff4df'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#e78476'; ctx.fillRect(0, 0, w, 48);
    ctx.fillStyle = '#fff8e9'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 30px ' + FONT; ctx.fillText('本周推荐', w / 2, 25);
    ctx.fillStyle = '#3d4f5e'; ctx.font = '600 35px ' + FONT; ctx.fillText('夏季新品', w / 2, 102);
  });
  const pop = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.18), basic(0xffffff, { map: popTex, side: THREE.DoubleSide }));
  pop.position.set(-3.1, 1.46, -0.19);
  inside.add(pop);

  const warm4 = new THREE.PointLight(0xffd2a0, 8, 4.5, 2);
  warm4.position.set(-3.8, 2.35, 1.1); inside.add(warm4);
  const warm5 = new THREE.PointLight(0xffd8b0, 6, 4.2, 2);
  warm5.position.set(1.6, 2.3, 1.0); inside.add(warm5);

  refs.interiorLights = [warm1, warm2, warm3];
  return inside;
}

/* ---------------------------------------------------------------- *
 *  Exterior detail
 * ---------------------------------------------------------------- */

function buildAwning(group, refs) {
  const awning = new THREE.Group();
  awning.position.set(CX, 2.89, FRONT + 0.02);
  group.add(awning);
  const stripe = new THREE.Group();
  stripe.rotation.x = -0.13;
  stripe.position.set(0, 0, 0.5);
  awning.add(stripe);
  const count = 14;
  for (let i = 0; i < count; i++) {
    const color = i % 2 === 0 ? 0xf7eedb : 0xa6d8c6;
    addBox(stripe, { w: (W - 0.25) / count, h: 0.045, d: 1.12, color, pos: [- (W - 0.25) / 2 + (i + 0.5) * (W - 0.25) / count, 0, 0], cast: true, receive: true });
  }
  addBox(awning, { w: W - 0.2, h: 0.04, d: 1.18, color: 0xe4dcc9, pos: [0, -0.06, 0.48], rot: [-0.13, 0, 0], cast: false });
  addBox(awning, { w: W - 0.18, h: 0.12, d: 0.08, color: 0xf7f0dd, pos: [0, -0.1, 1.07], rot: [-0.13, 0, 0], cast: false });
  // under-awning warm strip
  addBox(awning, { w: 3.4, h: 0.03, d: 0.06, mat: basic(0xffc987, { toneMapped: false }), pos: [-1.0, -0.02, 0.82], cast: false });
  const light = new THREE.PointLight(0xffca8d, 9, 5.5, 2);
  light.position.set(CX, 2.65, 2.5);
  group.add(light);
  const frontLight = new THREE.PointLight(0xffc58a, 5.5, 6.5, 2);
  frontLight.position.set(CX, 2.7, 3.15);
  group.add(frontLight);
  const doorGlow = addGlow(group, { color: 0xffd09a, size: 3.6, pos: [CX, 2.35, FRONT + 0.5], opacity: 0.11, scale: [4.4, 1.9] });
  refs.doorGlow = doorGlow;
  return { awning, stripe };
}

function buildExteriorDressing(group, refs) {
  // doormat
  const matTex = matTexture();
  const mat = addPlane(group, {
    w: 1.55, h: 0.76, mat: basic(0xffffff, { map: matTex, transparent: true, depthWrite: false }),
    pos: [CX, 0.095, FRONT + 0.72], rot: [-Math.PI / 2, 0, 0], receive: false,
  });
  mat.renderOrder = 1;

  // sandals
  for (let i = 0; i < 2; i++) {
    addBox(group, { w: 0.17, h: 0.035, d: 0.32, color: i ? 0xf0d2a2 : 0xeac598, pos: [CX - 0.45 + i * 0.36, 0.105, FRONT + 1.18], rot: [0, i ? -0.15 : 0.08, 0], rounded: 0.03, outline: 0.004 });
    addBox(group, { w: 0.11, h: 0.02, d: 0.04, color: 0xd7a27f, pos: [CX - 0.45 + i * 0.36, 0.13, FRONT + 1.28], cast: false });
  }

  // wall sconces
  for (const x of [-2.35, 0.35]) {
    addBox(group, { w: 0.12, h: 0.25, d: 0.12, color: 0x455a60, pos: [x, 2.48, FRONT + 0.16], outline: 0.005 });
    addBox(group, { w: 0.1, h: 0.18, d: 0.04, mat: basic(0xffe1ad, { toneMapped: false }), pos: [x, 2.46, FRONT + 0.23], cast: false });
    addGlow(group, { color: 0xffd096, size: 0.9, pos: [x, 2.45, FRONT + 0.3], opacity: 0.42 });
  }

  // window sill planters / small outdoor items
  addBox(group, { w: 0.55, h: 0.2, d: 0.25, color: 0xc9b391, pos: [-5.0, 0.38, FRONT + 0.2], outline: 0.005 });
  for (let i = 0; i < 3; i++) addSphere(group, { r: 0.13, color: 0x7caa88, pos: [-5.17 + i * 0.17, 0.55, FRONT + 0.2], scale: [0.9, 1.2, 0.9], seg: 8 });
  addBox(group, { w: 0.35, h: 0.16, d: 0.2, color: 0xd0c1a3, pos: [3.1, 0.35, FRONT + 0.2], outline: 0.005 });
  addSphere(group, { r: 0.11, color: 0x8eb58d, pos: [3.1, 0.5, FRONT + 0.2], scale: [0.9, 1.3, 0.9], seg: 8 });

  // wainscot and trim on the exposed side walls
  addBox(group, { w: 0.05, h: 0.34, d: D - 0.1, color: PALETTE.mintDeep, pos: [S.x1 + 0.015, 0.3, CZ], cast: false });
  addBox(group, { w: 0.05, h: 0.34, d: D - 0.1, color: PALETTE.mintDeep, pos: [S.x0 - 0.015, 0.3, CZ], cast: false });
  addBox(group, { w: 0.05, h: 0.07, d: D - 0.2, color: 0xe8ddc6, pos: [S.x1 + 0.02, 2.88, CZ], cast: false });
  addBox(group, { w: 0.05, h: 0.07, d: D - 0.2, color: 0xe8ddc6, pos: [S.x0 - 0.02, 2.88, CZ], cast: false });
  addBox(group, { w: W - 0.5, h: 0.07, d: 0.05, color: 0xe8ddc6, pos: [CX, 2.88, BACK - 0.015], cast: false });

  // right service door + meter box + vent
  addBox(group, { w: 0.07, h: 2.02, d: 0.95, color: 0xdfe8df, pos: [S.x1 + 0.02, 1.33, -1.85], outline: 0.01 });
  addBox(group, { w: 0.03, h: 0.4, d: 0.5, color: 0x5f827d, pos: [S.x1 + 0.07, 1.65, -1.85], cast: false });
  addCyl(group, { rt: 0.025, rb: 0.025, h: 0.2, color: 0x9aa6a1, pos: [S.x1 + 0.09, 1.25, -1.5], rot: [0, 0, Math.PI / 2], seg: 6 });
  addBox(group, { w: 0.14, h: 0.42, d: 0.5, color: 0xb9c1bb, pos: [S.x1 + 0.09, 1.75, -0.55], outline: 0.005 });
  addBox(group, { w: 0.02, h: 0.2, d: 0.26, mat: basic(0x9ecac0, { toneMapped: false }), pos: [S.x1 + 0.165, 1.78, -0.55], cast: false });
  addBox(group, { w: 0.03, h: 0.5, d: 0.7, color: 0x8f9c98, pos: [S.x1 + 0.02, 2.55, -1.05], cast: false });
  for (let i = 0; i < 4; i++) addBox(group, { w: 0.025, h: 0.025, d: 0.62, color: 0x667772, pos: [S.x1 + 0.04, 2.33 + i * 0.11, -1.05], cast: false });
  addBox(group, { w: 0.04, h: 0.5, d: 0.36, color: 0xf2ead8, pos: [S.x1 + 0.04, 1.25, 0.15], cast: false });

  // little side wall lamp
  addBox(group, { w: 0.12, h: 0.18, d: 0.12, color: 0x45595e, pos: [S.x1 + 0.1, 2.6, 0.0], outline: 0.004 });
  addGlow(group, { color: 0xffd29a, size: 0.8, pos: [S.x1 + 0.18, 2.58, 0.0], opacity: 0.4 });

  // a scalloped valance along the awning
  const valanceGeo = new THREE.BufferGeometry();
  valanceGeo.setAttribute('position', new THREE.Float32BufferAttribute([
    -0.19, 0, 0, 0.19, 0, 0, 0, -0.24, 0.02,
  ], 3));
  valanceGeo.computeVertexNormals();
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(valanceGeo, toon(i % 2 ? 0xf6ead2 : 0x9ad3bf, { side: THREE.DoubleSide }));
    m.position.set(CX - (W - 0.4) / 2 + (i + 0.5) * (W - 0.4) / 14, 2.77, FRONT + 1.04);
    group.add(m);
  }

  // wet-pavement reflections of the warm shop windows
  const reflectionTex = canvasTexture(256, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,225,170,0.55)');
    g.addColorStop(0.16, 'rgba(255,205,150,0.28)');
    g.addColorStop(0.5, 'rgba(255,190,135,0.10)');
    g.addColorStop(1, 'rgba(255,185,130,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const r = rng(93);
    for (let i = 0; i < 28; i++) {
      const x = r() * w;
      const ww = 2 + r() * 9;
      ctx.fillStyle = 'rgba(255,235,195,' + (0.03 + r() * 0.08) + ')';
      ctx.fillRect(x, r() * h * 0.7, ww, 20 + r() * 110);
    }
    // a few cool sky streaks to keep the wet surface alive
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = 'rgba(150,200,225,' + (0.02 + r() * 0.04) + ')';
      ctx.fillRect(r() * w, r() * h * 0.6, 3 + r() * 8, 30 + r() * 60);
    }
  });
  const reflMat = basic(0xffffff, { map: reflectionTex, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  refs.reflections = [];
  for (const [x, z, w, h, op] of [[-1.05, 3.55, 2.4, 2.6, 0.22], [-4.1, 3.2, 1.4, 1.8, 0.14], [1.85, 3.35, 1.5, 2.0, 0.16]]) {
    const r = addPlane(group, {
      w, h, mat: basic(0xffffff, { map: reflectionTex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
      pos: [x, 0.102, z], rot: [-Math.PI / 2, 0, Math.PI], receive: false,
    });
    r.renderOrder = 2;
    refs.reflections.push({ mesh: r, base: op, phase: x });
  }

  // parcel box / newspaper box at the left
  addBox(group, { w: 0.45, h: 0.7, d: 0.38, color: 0xe9dfcc, pos: [-5.0, 0.5, FRONT + 0.43], outline: 0.008 });
  addBox(group, { w: 0.26, h: 0.12, d: 0.015, mat: basic(0x8fc6bd, { toneMapped: false }), pos: [-5.0, 0.72, FRONT + 0.625], cast: false });

  // warm light pool from the doors (soft additive decal)
  const poolTex = canvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,220,168,0.9)');
    g.addColorStop(0.4, 'rgba(255,205,150,0.35)');
    g.addColorStop(0.75, 'rgba(255,190,130,0.08)');
    g.addColorStop(1, 'rgba(255,190,130,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const pool = addPlane(group, {
    w: 3.2, h: 1.7, mat: basic(0xffffff, { map: poolTex, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    pos: [CX, 0.14, FRONT + 1.0], rot: [-Math.PI / 2, 0, 0], receive: false,
  });
  pool.renderOrder = 2;
  refs.lightPool = pool;
}

/* ---------------------------------------------------------------- *
 *  Build
 * ---------------------------------------------------------------- */

function buildRoofDetails(group) {
  const roofY = 4.20;
  // two condenser units
  function acUnit(x, z, rot) {
    const g = new THREE.Group();
    g.position.set(x, roofY, z); g.rotation.y = rot;
    group.add(g);
    addBox(g, { w: 0.78, h: 0.48, d: 0.56, color: 0xe7e3d6, pos: [0, 0.24, 0], rounded: 0.03, outline: 0.01 });
    addBox(g, { w: 0.66, h: 0.05, d: 0.48, color: 0xd2d0c4, pos: [0, 0.49, 0], cast: false });
    const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 18), toon(0x59676a));
    fan.rotation.x = Math.PI / 2;
    fan.position.set(0, 0.27, 0.29);
    fan.castShadow = false;
    g.add(fan);
    for (let i = 0; i < 4; i++) {
      addBox(g, { w: 0.57, h: 0.018, d: 0.012, color: 0xbfc4bd, pos: [0, 0.1 + i * 0.1, 0.29], cast: false });
    }
    addBox(g, { w: 0.09, h: 0.09, d: 0.42, color: 0x8d9690, pos: [-0.44, 0.09, 0.02], cast: false });
    addBox(g, { w: 0.12, h: 0.04, d: 0.12, color: 0x7f8b86, pos: [0.25, 0.52, 0.15], cast: false });
    return g;
  }
  acUnit(1.1, -2.15, -0.1);
  acUnit(-4.2, -1.85, 0.12);

  // roof access hatch
  addBox(group, { w: 0.95, h: 0.16, d: 0.75, color: 0xd7d2c4, pos: [-2.75, 4.28, -2.25], outline: 0.012 });
  addBox(group, { w: 1.02, h: 0.04, d: 0.82, color: 0xb6b3a7, pos: [-2.75, 4.37, -2.25], cast: false });
  addBox(group, { w: 0.26, h: 0.04, d: 0.05, color: 0x8f958e, pos: [-2.75, 4.4, -1.86], cast: false });

  // ventilation stacks
  for (const [x, z, h] of [[2.9, -2.4, 0.85], [-0.2, -2.5, 0.55], [3.35, -0.6, 0.32]]) {
    addCyl(group, { rt: 0.11, rb: 0.13, h, color: 0xb8c0ba, pos: [x, 4.2 + h / 2, z], seg: 12, outline: 0.01 });
    addCyl(group, { rt: 0.17, rb: 0.17, h: 0.06, color: 0x87938e, pos: [x, 4.2 + h, z], seg: 12, cast: false });
  }

  // small roof railing on the seaward side (subtle silhouette)
  const railMat = standard(0x8e9b99, { roughness: 0.45, metalness: 0.5 });
  for (let i = 0; i < 6; i++) {
    addCyl(group, { rt: 0.018, rb: 0.018, h: 0.35, color: 0x7d8b89, mat: railMat, pos: [-4.85 + i * 0.9, 4.38, BACK - 0.02], seg: 5, cast: false });
  }
  addBox(group, { w: 5.1, h: 0.035, d: 0.035, mat: railMat, pos: [-2.75, 4.54, BACK - 0.02], cast: false });

  // small warm roof lamp
  addCyl(group, { rt: 0.05, rb: 0.06, h: 0.1, color: 0x4e6064, pos: [2.1, 4.32, 0.5], seg: 8, cast: false });
  addSphere(group, { r: 0.055, mat: basic(0xffc58b, { toneMapped: false }), pos: [2.1, 4.4, 0.5], seg: 8, cast: false });
}

export function createKonbini() {
  const group = new THREE.Group();
  group.name = 'konbini';

  const refs = {};
  const shell = buildShell(group);
  refs.signMat = shell.signMat;
  buildStorefront(group, refs);
  buildInterior(group, refs);
  buildRoofDetails(group);
  const awningRes = buildAwning(group, refs);
  refs.awningStripe = awningRes.stripe;
  buildExteriorDressing(group, refs);

  // a small clock on the right interior wall
  const clockTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f8f1df'; ctx.beginPath(); ctx.arc(w / 2, h / 2, 112, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#506a6c'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(w / 2, h / 2, 112, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#33465c'; ctx.font = '600 28px ' + FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('18:42', w / 2, h / 2);
    ctx.strokeStyle = '#d98d7c'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + 6, h / 2 - 60); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w / 2, h / 2); ctx.lineTo(w / 2 + 46, h / 2 + 20); ctx.stroke();
  });
  const clock = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), basic(0xffffff, { map: clockTex }));
  clock.rotation.y = -Math.PI / 2;
  clock.position.set(S.x1 - 0.22, 2.35, -1.0);
  group.add(clock);

  // roof antenna lamp / tiny warm beacon
  const beacon = addSphere(group, { r: 0.05, mat: basic(0xffa37b, { toneMapped: false }), pos: [3.1, 6.27, -2.4], seg: 8, cast: false });
  refs.beacon = beacon;

  let doorOpen = 0;

  function update(t, dt) {
    // automatic door — calm intervals, slow slide
    const cycle = t % 24;
    let target = 0;
    if (cycle > 8.5 && cycle < 11.0) target = 1;
    else if (cycle > 11.0 && cycle < 14.0) target = 1;
    const smooth = target > doorOpen ? Math.min(1, doorOpen + dt * 0.8) : Math.max(0, doorOpen - dt * 0.65);
    doorOpen = smooth;
    const ease = doorOpen * doorOpen * (3 - 2 * doorOpen);
    if (refs.doorLeft) refs.doorLeft.panel.position.x = refs.doorLeft.baseX - ease * 0.82;
    if (refs.doorRight) refs.doorRight.panel.position.x = refs.doorRight.baseX + ease * 0.82;

    // store sign gentle breathing/flicker
    if (refs.signMat) {
      const f = 0.975 + 0.025 * (0.5 + 0.5 * Math.sin(t * 2.1)) + Math.sin(t * 23.0) * 0.004;
      refs.signMat.color.setScalar(f);
    }

    // counter fan
    if (refs.fan) refs.fan.rotation.z += dt * 1.9;

    // cold cabinet fog
    if (refs.fog) {
      for (let i = 0; i < refs.fog.length; i++) {
        const s = refs.fog[i];
        const cycleF = (t * 0.12 + i * 0.2) % 1;
        s.position.y = 2.35 - cycleF * 1.55;
        s.position.x = -4.1 + i * 1.05 + Math.sin(t * 0.4 + i) * 0.08;
        const op = Math.sin(Math.PI * cycleF) * 0.16;
        s.material.opacity = op;
        s.scale.set(0.9 + cycleF * 0.7, 1.1 + cycleF * 1.2, 1);
      }
    }

    // awning subtle breathing in the sea wind
    if (refs.awningStripe) {
      refs.awningStripe.rotation.z = Math.sin(t * 0.9) * 0.0025;
      refs.awningStripe.rotation.x = -0.13 + Math.sin(t * 1.3 + 1.2) * 0.004;
    }

    // banners stir near the open glass
    if (refs.banners) {
      for (const b of refs.banners) {
        b.holder.rotation.z = Math.sin(t * 1.15 + b.phase) * 0.035;
        b.holder.rotation.x = Math.sin(t * 0.9 + b.phase * 1.7) * 0.025;
      }
    }

    // warm window reflections shimmer on the wet pavement
    if (refs.reflections) {
      for (const r of refs.reflections) {
        r.mesh.material.opacity = r.base + Math.sin(t * 1.6 + r.phase) * 0.025;
      }
    }

    // warm light pool shimmer
    if (refs.lightPool) refs.lightPool.material.opacity = 0.5 + Math.sin(t * 2.2) * 0.035;

    // tiny red beacon pulse
    if (refs.beacon) refs.beacon.material.color.setRGB(0.95 + Math.sin(t * 1.7) * 0.05, 0.52, 0.4);

    // interior lights subtly breathe
    if (refs.interiorLights) {
      refs.interiorLights[0].intensity = 21 + Math.sin(t * 1.3) * 0.35;
      refs.interiorLights[1].intensity = 13 + Math.sin(t * 1.9 + 1.0) * 0.25;
    }
  }

  // global shadow sanity
  group.traverse((o) => {
    if (o.isMesh && o.material === undefined) return;
  });

  return { group, update };
}
