import * as THREE from 'three';
import {
  PALETTE, LAYOUT, toon, standard, basic,
  addBox, addCyl, addSphere, addPlane, addTexturedPlane, addGlow, addBeam,
  addOutline, canvasTexture, rng, FONT,
} from './core.js';

/* ------------------------------------------------------------------ *
 *  NAMIIRO MART - wet street, sidewalk, poles, lamps, traffic light
 * ------------------------------------------------------------------ */

const NL = String.fromCharCode(10);
const TAU = Math.PI * 2;
const HP = Math.PI / 2;
const ROAD_EDGE = 10.85;

const R2D = 180 / Math.PI;

function flatMesh(geo, mat) {
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -HP;
  m.receiveShadow = true;
  m.castShadow = false;
  return m;
}

function setWorldUV(geo, x0, x1, z0, z1) {
  const pos = geo.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - x0) / (x1 - x0);
    uv[i * 2 + 1] = (z1 - pos.getZ(i)) / (z1 - z0);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/* ----------------------------- road paint ------------------------------ */

function makeRoadTexture(rnd) {
  return canvasTexture(2048, 2048, (ctx, W, H) => {
    const px = (x) => ((x + 11) / 22) * W;
    const pz = (z) => ((z + 11) / 22) * H;
    const sx = (v) => (v / 22) * W;
    const sz = (v) => (v / 22) * H;
    const rect = (x0, x1, z0, z1) => ctx.fillRect(px(x0), pz(z0), sx(x1 - x0), sz(z1 - z0));

    // base asphalt
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b3444');
    g.addColorStop(0.55, '#2f394a');
    g.addColorStop(0.82, '#364154');
    g.addColorStop(1, '#2c3546');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // mottled paint patches
    for (let i = 0; i < 560; i++) {
      const wx = -11 + rnd() * 22;
      const wz = -11 + rnd() * 22;
      const rr = 14 + rnd() * 110;
      const light = rnd() > 0.52;
      const rad = ctx.createRadialGradient(px(wx), pz(wz), 0, px(wx), pz(wz), rr);
      rad.addColorStop(0, light ? 'rgba(136,150,172,0.06)' : 'rgba(10,15,24,0.09)');
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(px(wx), pz(wz), rr, 0, TAU);
      ctx.fill();
    }

    // tyre polish bands
    ctx.fillStyle = 'rgba(16,21,31,0.16)';
    rect(-10.5, 10.5, 6.05, 6.62);
    rect(-10.5, 10.5, 9.15, 9.72);
    ctx.fillStyle = 'rgba(150,162,180,0.030)';
    rect(-10.5, 10.5, 7.15, 7.55);
    rect(-10.5, 10.5, 8.55, 8.95);

    // fine grain
    for (let i = 0; i < 4200; i++) {
      const a = 0.02 + rnd() * 0.05;
      ctx.fillStyle = 'rgba(205,216,232,' + a + ')';
      ctx.fillRect(px(-11 + rnd() * 22), pz(-11 + rnd() * 22), 1.6, 1.6);
    }

    // gutter channel along the front curb (interrupted at the crossing)
    ctx.fillStyle = '#7a7c76';
    rect(-7.15, -1.05, 4.99, 5.33);
    rect(3.85, 6.2, 4.99, 5.33);
    ctx.fillStyle = 'rgba(232,228,214,0.5)';
    rect(-7.15, -1.05, 5.02, 5.05);
    rect(3.85, 6.2, 5.02, 5.05);
    ctx.fillStyle = 'rgba(15,20,28,0.55)';
    rect(-7.15, -1.05, 5.30, 5.35);
    rect(3.85, 6.2, 5.30, 5.35);
    // side-street gutter
    ctx.fillStyle = '#777970';
    rect(7.4, 7.73, -10.55, 4.0);
    ctx.fillStyle = 'rgba(232,228,214,0.4)';
    rect(7.43, 7.46, -10.55, 4.0);
    ctx.fillStyle = 'rgba(15,20,28,0.5)';
    rect(7.70, 7.74, -10.55, 4.0);

    // scuffed manhole / patch circles
    ctx.fillStyle = 'rgba(18,24,34,0.22)';
    ctx.beginPath(); ctx.arc(px(-2.7), pz(6.7), sx(0.56), 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(px(6.4), pz(7.8), sx(0.56), 0, TAU); ctx.fill();

    // ----------------------------- markings -----------------------------
    const paint = (x0, x1, z0, z1, a) => {
      ctx.fillStyle = 'rgba(243,240,228,' + a + ')';
      rect(x0, x1, z0, z1);
    };

    // crosswalk bars (walk direction along z)
    const cwX0 = -0.9, cwX1 = 3.7, cwZ0 = 5.18, cwZ1 = 10.6;
    const bar = 0.46;
    const nBars = 5;
    const gap = (cwX1 - cwX0 - nBars * bar) / (nBars - 1);
    for (let i = 0; i < nBars; i++) {
      const x0 = cwX0 + i * (bar + gap);
      paint(x0, x0 + bar, cwZ0, cwZ1, 0.92);
    }

    // stop lines
    paint(-1.66, -1.34, 5.32, 7.56, 0.86);
    paint(4.0, 4.32, 7.98, 10.34, 0.86);
    paint(7.95, 10.4, 4.06, 4.24, 0.84);

    // centre dashes - front road
    for (let x = -10.4; x < 10.3; x += 3.1) {
      const x1 = x + 1.62;
      if (!(x1 < -1.9 || x > 4.6)) continue;
      paint(x, x1, 7.79, 7.91, 0.74);
    }
    // centre dashes - side road
    for (let z = -10.3; z < 3.7; z += 3.0) {
      const z1 = z + 1.55;
      if (z1 > 3.9) break;
      paint(9.02, 9.14, z, z1, 0.7);
    }

    // edge lines
    paint(-10.4, -1.9, 5.38, 5.50, 0.72);
    paint(4.6, 10.4, 5.38, 5.50, 0.72);
    paint(-10.4, 10.4, 10.5, 10.62, 0.72);
    paint(7.8, 7.92, -10.4, 3.8, 0.72);
    paint(10.5, 10.62, -10.4, 10.4, 0.72);

    // crosswalk warning diamonds
    const diamond = (cx, cz, hx, hz) => {
      ctx.strokeStyle = 'rgba(243,240,228,0.8)';
      ctx.lineWidth = Math.max(2, sx(0.1));
      ctx.beginPath();
      ctx.moveTo(px(cx), pz(cz - hz));
      ctx.lineTo(px(cx + hx), pz(cz));
      ctx.lineTo(px(cx), pz(cz + hz));
      ctx.lineTo(px(cx - hx), pz(cz));
      ctx.closePath();
      ctx.stroke();
    };
    diamond(-3.7, 6.3, 0.55, 1.15);
    diamond(5.9, 9.2, 0.55, 1.15);

    // paint wear / scuffs
    for (let i = 0; i < 420; i++) {
      const x = -10.6 + rnd() * 21.2;
      const z = 4.9 + rnd() * 5.7;
      ctx.fillStyle = 'rgba(44,53,66,' + (0.08 + rnd() * 0.3) + ')';
      ctx.beginPath();
      ctx.arc(px(x), pz(z), 1.5 + rnd() * 7, 0, TAU);
      ctx.fill();
    }
    // small cracks
    ctx.strokeStyle = 'rgba(18,23,32,0.25)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const x = -10 + rnd() * 20;
      const z = 5 + rnd() * 5.5;
      ctx.beginPath();
      ctx.moveTo(px(x), pz(z));
      ctx.lineTo(px(x + (rnd() - 0.5) * 1.4), pz(z + (rnd() - 0.5) * 1.0));
      ctx.lineTo(px(x + (rnd() - 0.5) * 2.2), pz(z + (rnd() - 0.5) * 1.8));
      ctx.stroke();
    }

    // warm light pools (wet reflection base)
    const warmPool = (x, z, r, a) => {
      const rr = sx(r);
      const rad = ctx.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rr);
      rad.addColorStop(0, 'rgba(255,205,148,' + a + ')');
      rad.addColorStop(0.5, 'rgba(255,196,138,' + (a * 0.4) + ')');
      rad.addColorStop(1, 'rgba(255,190,130,0)');
      ctx.fillStyle = rad;
      ctx.beginPath();
      ctx.arc(px(x), pz(z), rr, 0, TAU);
      ctx.fill();
    };
    warmPool(0.8, 8.4, 3.6, 0.075);
    warmPool(4.2, 6.0, 2.2, 0.055);
    warmPool(-6.05, 6.0, 2.0, 0.045);
    warmPool(8.45, 6.0, 1.5, 0.03);

    // cool sky sheen on the far (north) part of the road
    const cool = ctx.createLinearGradient(0, pz(4.9), 0, pz(8.6));
    cool.addColorStop(0, 'rgba(148,178,208,0.12)');
    cool.addColorStop(0.55, 'rgba(120,150,185,0.035)');
    cool.addColorStop(1, 'rgba(120,150,185,0)');
    ctx.fillStyle = cool;
    ctx.fillRect(0, pz(4.9), W, sz(3.7));

    // subtle overall grain once more
    ctx.fillStyle = 'rgba(255,255,255,0.012)';
    for (let i = 0; i < 1200; i++) ctx.fillRect(px(-11 + rnd() * 22), pz(-11 + rnd() * 22), 2, 2);
  });
}

/* --------------------------- sidewalk paint --------------------------- */

function makeSidewalkTexture(rnd) {
  return canvasTexture(2048, 448, (ctx, W, H) => {
    const px = (x) => ((x + 7.2) / 14.55) * W;
    const pz = (z) => ((z - 1.9) / 3.05) * H;
    const sx = (v) => (v / 14.55) * W;
    const sz = (v) => (v / 3.05) * H;

    ctx.fillStyle = '#d3d0c2';
    ctx.fillRect(0, 0, W, H);

    const cols = 10;
    const xs = [];
    for (let i = 0; i <= cols; i++) xs.push(-7.2 + (14.55 / cols) * i);
    const zs = [1.9, 3.42, 4.95];
    for (let ci = 0; ci < cols; ci++) {
      for (let ri = 0; ri < 2; ri++) {
        const t = rnd();
        ctx.fillStyle = t > 0.5
          ? 'rgba(255,252,240,' + (0.02 + t * 0.03) + ')'
          : 'rgba(118,116,106,' + (0.02 + (1 - t) * 0.035) + ')';
        ctx.fillRect(px(xs[ci]) + 2, pz(zs[ri]) + 2, sx(xs[ci + 1] - xs[ci]) - 4, sz(zs[ri + 1] - zs[ri]) - 4);
      }
    }

    // expansion joints
    ctx.strokeStyle = 'rgba(110,108,98,0.7)';
    ctx.lineWidth = 4.5;
    for (let i = 1; i < cols; i++) {
      ctx.beginPath(); ctx.moveTo(px(xs[i]), 0); ctx.lineTo(px(xs[i]), H); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(0, pz(3.42)); ctx.lineTo(W, pz(3.42)); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,252,240,0.4)';
    ctx.lineWidth = 1.4;
    for (let i = 1; i < cols; i++) {
      ctx.beginPath(); ctx.moveTo(px(xs[i]) + 3, 0); ctx.lineTo(px(xs[i]) + 3, H); ctx.stroke();
    }

    // aggregate speckles
    for (let i = 0; i < 2600; i++) {
      const a = 0.025 + rnd() * 0.055;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,248,' + a + ')' : 'rgba(90,90,84,' + a + ')';
      ctx.fillRect(px(-7.2 + rnd() * 14.55), pz(1.9 + rnd() * 3.05), 2.2, 2.2);
    }

    // damp stains
    for (let i = 0; i < 26; i++) {
      const x = -7.2 + rnd() * 14.55;
      const z = 2.2 + rnd() * 2.6;
      const rr = 20 + rnd() * 90;
      const rad = ctx.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rr);
      rad.addColorStop(0, rnd() > 0.4 ? 'rgba(92,98,108,0.10)' : 'rgba(255,240,210,0.09)');
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.beginPath(); ctx.arc(px(x), pz(z), rr, 0, TAU); ctx.fill();
    }

    // warm spill from the storefront (top edge of the canvas)
    const warm = ctx.createLinearGradient(0, 0, 0, H * 0.62);
    warm.addColorStop(0, 'rgba(255,222,168,0.16)');
    warm.addColorStop(0.55, 'rgba(255,218,164,0.06)');
    warm.addColorStop(1, 'rgba(255,218,164,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);

    // dampness creeping in from the curb (bottom edge)
    const damp = ctx.createLinearGradient(0, H * 0.5, 0, H);
    damp.addColorStop(0, 'rgba(68,76,92,0)');
    damp.addColorStop(1, 'rgba(68,76,92,0.18)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, H * 0.5, W, H * 0.5);
  });
}

/* --------------------------- parking paint ---------------------------- */

function makeParkingTexture(rnd) {
  return canvasTexture(768, 896, (ctx, W, H) => {
    const px = (x) => ((x - 4.05) / 3.0) * W;
    const pz = (z) => ((z - 1.2) / 3.5) * H;
    const sx = (v) => (v / 3.0) * W;
    const sz = (v) => (v / 3.5) * H;

    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#353e4e');
    g.addColorStop(0.6, '#303949');
    g.addColorStop(1, '#2b3342');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 260; i++) {
      const x = 4.05 + rnd() * 3.0;
      const z = 1.2 + rnd() * 3.5;
      const rr = 6 + rnd() * 40;
      const rad = ctx.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), rr);
      rad.addColorStop(0, rnd() > 0.5 ? 'rgba(150,162,178,0.06)' : 'rgba(12,17,26,0.08)');
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.beginPath(); ctx.arc(px(x), pz(z), rr, 0, TAU); ctx.fill();
    }

    // bay lines
    const line = (x0, x1, z0, z1, a) => {
      ctx.fillStyle = 'rgba(238,235,222,' + a + ')';
      ctx.fillRect(px(x0), pz(z0), sx(x1 - x0), sz(z1 - z0));
    };
    line(4.13, 4.21, 1.38, 4.45, 0.75);
    line(5.48, 5.56, 1.38, 4.45, 0.72);
    line(6.86, 6.94, 1.38, 4.45, 0.75);
    line(4.13, 6.94, 1.38, 1.46, 0.65);

    // wheel-stop shadows + numbers
    ctx.fillStyle = 'rgba(10,14,20,0.32)';
    ctx.fillRect(px(4.35), pz(1.5), sx(1.0), sz(0.3));
    ctx.fillRect(px(5.75), pz(1.5), sx(1.0), sz(0.3));

    ctx.fillStyle = 'rgba(238,235,222,0.82)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 ' + Math.round(H * 0.16) + 'px ' + FONT;
    ctx.fillText('1', px(4.82), pz(2.35));
    ctx.fillText('2', px(6.2), pz(2.35));

    // warm spill from store + wet patches
    const warm = ctx.createRadialGradient(px(4.4), pz(1.3), 0, px(4.4), pz(1.3), sx(2.6));
    warm.addColorStop(0, 'rgba(255,220,170,0.10)');
    warm.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < 90; i++) {
      ctx.fillStyle = 'rgba(200,212,228,' + (0.02 + rnd() * 0.05) + ')';
      ctx.fillRect(px(4.05 + rnd() * 3.0), pz(1.2 + rnd() * 3.5), 2, 2);
    }
  });
}

/* ---------------------------- small textures -------------------------- */

function makeTactileTexture() {
  return canvasTexture(512, 64, (ctx, W, H) => {
    ctx.fillStyle = '#eec867';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(150,110,40,0.3)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, W - 4, H - 4);
    for (let i = 0; i < 16; i++) {
      for (let j = 0; j < 2; j++) {
        const x = 16 + i * 31;
        const y = 16 + j * 32;
        ctx.fillStyle = 'rgba(150,108,36,0.5)';
        ctx.beginPath(); ctx.arc(x + 1.5, y + 2.5, 7.2, 0, TAU); ctx.fill();
        ctx.fillStyle = '#ffdf9a';
        ctx.beginPath(); ctx.arc(x, y, 7.2, 0, TAU); ctx.fill();
      }
    }
  });
}

function makeGrateTexture() {
  return canvasTexture(256, 160, (ctx, W, H) => {
    ctx.fillStyle = '#5b6168';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(210,214,206,0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, W - 6, H - 6);
    ctx.fillStyle = '#141a22';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(26 + i * 36, 22, 14, H - 44);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    for (let i = 0; i < 6; i++) ctx.fillRect(26 + i * 36, 22, 4, H - 44);
  });
}

function makeManholeTexture() {
  return canvasTexture(256, 256, (ctx, W, H) => {
    ctx.fillStyle = '#6c6f6c';
    ctx.beginPath(); ctx.arc(128, 128, 126, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(38,42,44,0.85)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(128, 128, 118, 0, TAU); ctx.stroke();
    ctx.lineWidth = 3;
    for (let r = 34; r < 112; r += 24) {
      ctx.beginPath(); ctx.arc(128, 128, r, 0, TAU); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(40,44,46,0.7)';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 26, 128 + Math.sin(a) * 26);
      ctx.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(220,222,210,0.28)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(128, 128, 108, 0, TAU); ctx.stroke();
  });
}

/* ------------------------------- signs -------------------------------- */

function makeDistrictSign() {
  return canvasTexture(1024, 320, (ctx, W, H) => {
    ctx.fillStyle = '#25395c';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#f5eeda';
    ctx.lineWidth = 9;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    ctx.fillStyle = '#f7f0dd';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 150px ' + FONT;
    ctx.fillText('木犀湾', W * 0.5, H * 0.42);
    ctx.font = '600 33px ' + FONT;
    ctx.fillStyle = 'rgba(247,240,221,0.78)';
    ctx.fillText('K A I F U C H O    S E A S I D E', W * 0.5, H * 0.74);
    ctx.strokeStyle = '#f2a07e';
    ctx.lineWidth = 5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(W * 0.1, H * 0.84 + i * 10);
      ctx.quadraticCurveTo(W * 0.14, H * 0.80 + i * 10, W * 0.18, H * 0.84 + i * 10);
      ctx.stroke();
    }
  });
}

function makeDirectionSign() {
  return canvasTexture(1024, 280, (ctx, W, H) => {
    ctx.fillStyle = '#f5eeda';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#2b3a50';
    ctx.lineWidth = 7;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = '#2b3a50';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 106px ' + FONT;
    ctx.fillText('沿海路', 70, H * 0.45);
    ctx.font = '600 30px ' + FONT;
    ctx.fillStyle = 'rgba(43,58,80,0.72)';
    ctx.fillText('S E A S I D E   R O A D', 74, H * 0.76);
    // arrow
    ctx.strokeStyle = '#ef8f80';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(W * 0.76, H * 0.48);
    ctx.lineTo(W * 0.93, H * 0.48);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(W * 0.86, H * 0.3);
    ctx.lineTo(W * 0.94, H * 0.48);
    ctx.lineTo(W * 0.86, H * 0.66);
    ctx.closePath();
    ctx.fillStyle = '#ef8f80';
    ctx.fill();
  });
}

function makePedSign() {
  return canvasTexture(512, 512, (ctx, W, H) => {
    ctx.fillStyle = '#2c5d97';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#f4f0e2';
    ctx.lineWidth = 16;
    ctx.strokeRect(14, 14, W - 28, H - 28);
    // zebra bars
    ctx.fillStyle = '#f4f0e2';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(70 + i * 100, 356, 62, 34);
    }
    // walking figure
    ctx.strokeStyle = '#f4f0e2';
    ctx.fillStyle = '#f4f0e2';
    ctx.lineCap = 'round';
    ctx.lineWidth = 26;
    ctx.beginPath(); ctx.arc(268, 148, 36, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(262, 196); ctx.lineTo(248, 290); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(255, 222); ctx.lineTo(196, 258); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(255, 222); ctx.lineTo(318, 250); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(248, 290); ctx.lineTo(196, 352); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(248, 290); ctx.lineTo(312, 348); ctx.stroke();
  });
}

function makeSpeedSign() {
  return canvasTexture(512, 512, (ctx, W, H) => {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#f7f2e4';
    ctx.beginPath(); ctx.arc(256, 256, 238, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#d9534f';
    ctx.lineWidth = 52;
    ctx.beginPath(); ctx.arc(256, 256, 202, 0, TAU); ctx.stroke();
    ctx.fillStyle = '#2b3a50';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 230px ' + FONT;
    ctx.fillText('40', 256, 262);
  });
}

function makePSign() {
  return canvasTexture(512, 512, (ctx, W, H) => {
    ctx.fillStyle = '#2f5f9b';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#f4f0e2';
    ctx.lineWidth = 14;
    ctx.strokeRect(12, 12, W - 24, H - 24);
    ctx.fillStyle = '#f4f0e2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 300px ' + FONT;
    ctx.fillText('P', W * 0.5, H * 0.45);
    ctx.font = '600 64px ' + FONT;
    ctx.fillText('停车场', W * 0.5, H * 0.82);
  });
}

/* ====================================================================== */

export function createStreet(ctx) {
  const group = new THREE.Group();
  group.name = 'street';
  const rnd = rng(81921);
  const uTime = { value: 0 };

  const FRONT_Z0 = LAYOUT.roadFront.z0;
  const SIDE_X0 = LAYOUT.roadSide.x0;
  const SW = LAYOUT.sidewalk;
  const PK = LAYOUT.parking;
  const CORNER_X = 6.5;
  const CORNER_Z = 4.1;
  const CORNER_R = 0.85;

  /* ---------------------------- materials ---------------------------- */

  const roadTex = makeRoadTexture(rnd);
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex, roughness: 0.4, metalness: 0.12, envMapIntensity: 1.0,
  });

  const sidewalkTex = makeSidewalkTexture(rnd);
  const sidewalkMat = new THREE.MeshStandardMaterial({
    map: sidewalkTex, roughness: 0.52, metalness: 0.04, envMapIntensity: 0.85,
  });

  const parkingTex = makeParkingTexture(rnd);
  const parkingMat = new THREE.MeshStandardMaterial({
    map: parkingTex, roughness: 0.4, metalness: 0.1, envMapIntensity: 1.0,
  });

  const narrowTex = canvasTexture(128, 1024, (ctx, W, H) => {
    ctx.fillStyle = '#cfccbe';
    ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 10; i++) {
      const a = 0.02 + rnd() * 0.05;
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,252,240,' + a + ')' : 'rgba(100,98,90,' + a + ')';
      ctx.fillRect(0, (i / 10) * H + 8, W, H / 10 - 16);
    }
    ctx.fillStyle = 'rgba(255,222,168,0.12)';
    ctx.fillRect(0, 0, W, H * 0.4);
    ctx.fillStyle = 'rgba(70,78,92,0.16)';
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(110,108,100,0.5)';
      ctx.fillRect(0, 12 + i * 170, W, 4);
    }
    for (let i = 0; i < 400; i++) {
      const a = 0.03 + rnd() * 0.06;
      ctx.fillStyle = 'rgba(255,255,248,' + a + ')';
      ctx.fillRect(rnd() * W, rnd() * H, 2, 2);
    }
  });
  const narrowMat = new THREE.MeshStandardMaterial({
    map: narrowTex, roughness: 0.5, metalness: 0.05, envMapIntensity: 0.9,
  });

  const concreteMat = toon(0xdcd8c9);
  const concreteLowMat = toon(0xb9b6a8);
  const curbFaceMat = toon(0xc8c4b4);
  const darkMetalMat = standard(0x3c4654, { roughness: 0.44, metalness: 0.55, envMapIntensity: 0.9 });
  const poleMetalMat = standard(0x394b4d, { roughness: 0.42, metalness: 0.35, envMapIntensity: 0.9 });
  const creamPaintMat = toon(0xece6d5);

  /* ------------------------------ road ------------------------------- */

  const roadShape = new THREE.Shape();
  roadShape.moveTo(-ROAD_EDGE, -(FRONT_Z0));
  roadShape.lineTo(CORNER_X, -FRONT_Z0);
  roadShape.absarc(CORNER_X, -CORNER_Z, CORNER_R, -HP, 0, false);
  roadShape.lineTo(SIDE_X0, ROAD_EDGE);
  roadShape.lineTo(ROAD_EDGE, ROAD_EDGE);
  roadShape.lineTo(ROAD_EDGE, -ROAD_EDGE);
  roadShape.lineTo(-ROAD_EDGE, -ROAD_EDGE);
  roadShape.closePath();

  const roadGeo = new THREE.ShapeGeometry(roadShape, 16);
  roadGeo.rotateX(-HP);
  roadGeo.translate(0, 0.062, 0);
  setWorldUV(roadGeo, -11, 11, -11, 11);
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = true;
  roadMesh.name = 'road';
  group.add(roadMesh);

  // skirts hiding the raised surface edge at the base rim
  const skirtMat = toon(0x2b3444);
  addBox(group, { w: ROAD_EDGE * 2, h: 0.05, d: 0.06, mat: skirtMat, pos: [0, 0.038, ROAD_EDGE], cast: false, receive: false });
  addBox(group, { w: 0.06, h: 0.05, d: ROAD_EDGE * 2, mat: skirtMat, pos: [ROAD_EDGE, 0.038, 0], cast: false, receive: false });
  addBox(group, { w: 0.06, h: 0.05, d: FRONT_Z0 + ROAD_EDGE, mat: skirtMat, pos: [-ROAD_EDGE, 0.038, (FRONT_Z0 - ROAD_EDGE) / 2], cast: false, receive: false });
  addBox(group, { w: ROAD_EDGE - SIDE_X0 + 0.4, h: 0.05, d: 0.06, mat: skirtMat, pos: [(ROAD_EDGE + SIDE_X0) / 2 - 0.2, 0.038, -ROAD_EDGE], cast: false, receive: false });

  /* ---------------------------- sidewalk ----------------------------- */

  const swShape = new THREE.Shape();
  swShape.moveTo(SW.x0, -SW.z0);
  swShape.lineTo(SW.x1, -SW.z0);
  swShape.lineTo(SW.x1, -CORNER_Z);
  swShape.absarc(CORNER_X, -CORNER_Z, CORNER_R, 0, HP, false);
  swShape.lineTo(SW.x0, -SW.z1);
  swShape.closePath();

  const swGeo = new THREE.ShapeGeometry(swShape, 16);
  swGeo.rotateX(-HP);
  swGeo.translate(0, 0.085, 0);
  setWorldUV(swGeo, SW.x0, SW.x1, SW.z0, SW.z1);
  const swMesh = new THREE.Mesh(swGeo, sidewalkMat);
  swMesh.receiveShadow = true;
  swMesh.name = 'sidewalk';
  group.add(swMesh);

  addBox(group, { w: SW.x1 - SW.x0, h: 0.055, d: 0.05, mat: concreteLowMat, pos: [(SW.x0 + SW.x1) / 2, 0.055, SW.z0], cast: false });

  /* ----------------------- narrow walk (side road) ------------------- */

  const narrowW = 0.4;
  const narrowD = 12.6;
  addBox(group, {
    w: narrowW, h: 0.055, d: narrowD, mat: concreteLowMat,
    pos: [7.15, 0.057, -4.4], cast: false,
  });
  const narrowGeo = new THREE.PlaneGeometry(narrowW, narrowD);
  const narrowMesh = flatMesh(narrowGeo, narrowMat);
  narrowMesh.position.set(7.15, 0.0855, -4.4);
  group.add(narrowMesh);

  /* ----------------------------- parking ----------------------------- */

  const pkW = 3.0;
  const pkD = 3.5;
  addBox(group, {
    w: pkW, h: 0.05, d: pkD, mat: standard(0x2e3746, { roughness: 0.5, metalness: 0.05 }),
    pos: [5.55, 0.058, 2.95], cast: false,
  });
  const pkGeo = new THREE.PlaneGeometry(pkW, pkD);
  const pkMesh = flatMesh(pkGeo, parkingMat);
  pkMesh.position.set(5.55, 0.0842, 2.95);
  pkMesh.name = 'parking';
  group.add(pkMesh);

  // wheel stops
  addBox(group, { w: 1.05, h: 0.13, d: 0.2, color: 0xd6d2c2, pos: [4.82, 0.155, 1.5], rounded: 0.04, outline: 0.006 });
  addBox(group, { w: 1.05, h: 0.13, d: 0.2, color: 0xd6d2c2, pos: [6.25, 0.155, 1.5], rounded: 0.04, outline: 0.006 });

  /* ------------------------------ curbs ------------------------------ */

  const addCurb = (w, d, x, z, h, y) => {
    return addBox(group, {
      w, h: h === undefined ? 0.09 : h, d,
      mat: concreteMat,
      pos: [x, y === undefined ? 0.1 : y, z],
      cast: true,
    });
  };
  addCurb(6.3, 0.22, -4.05, 4.84);
  addCurb(2.8, 0.22, 5.1, 4.84);
  // lowered crossing ramp
  addBox(group, { w: 4.6, h: 0.045, d: 0.24, mat: concreteMat, pos: [1.4, 0.083, 4.83], cast: true });
  // rounded corner curb segments
  const arcSegs = 5;
  for (let i = 0; i < arcSegs; i++) {
    const a0 = HP - (i / arcSegs) * HP;
    const a1 = HP - ((i + 1) / arcSegs) * HP;
    const am = (a0 + a1) * 0.5;
    const rr = CORNER_R - 0.11;
    addCurb(
      CORNER_R * (Math.PI / 2 / arcSegs) + 0.05,
      0.22,
      CORNER_X + Math.cos(am) * rr,
      CORNER_Z + Math.sin(am) * rr,
    );
    const curb = group.children[group.children.length - 1];
    curb.rotation.y = -(am + HP);
  }
  // side-road curb
  addCurb(0.22, 14.8, 7.24, -3.3);
  // beach-side edge
  addBox(group, { w: 0.2, h: 0.075, d: SW.z1 - SW.z0, mat: concreteMat, pos: [-7.29, 0.068, (SW.z0 + SW.z1) / 2], cast: true });

  /* --------------------------- tactile paving ------------------------ */

  const tactileTex = makeTactileTexture();
  const tactileMat = new THREE.MeshStandardMaterial({ map: tactileTex, roughness: 0.55, metalness: 0.03, envMapIntensity: 0.7 });
  const tactileGeo = new THREE.PlaneGeometry(4.2, 0.3);
  const tactile = flatMesh(tactileGeo, tactileMat);
  tactile.position.set(1.4, 0.0925, 4.55);
  group.add(tactile);

  /* ---------------------- drains / manholes -------------------------- */

  const grateTex = makeGrateTexture();
  const grateMat = new THREE.MeshStandardMaterial({ map: grateTex, roughness: 0.45, metalness: 0.5, envMapIntensity: 0.9 });
  const grateGeo = new THREE.PlaneGeometry(0.56, 0.32);
  const grates = [
    [-5.85, 5.14, 0],
    [-3.9, 5.14, 0],
    [4.75, 5.14, 0],
    [7.56, -2.6, HP],
  ];
  for (const item of grates) {
    const m = flatMesh(grateGeo, grateMat);
    m.position.set(item[0], 0.074, item[1]);
    m.rotation.z = item[2];
    group.add(m);
  }

  const manholeTex = makeManholeTexture();
  const manholeMat = new THREE.MeshStandardMaterial({ map: manholeTex, roughness: 0.34, metalness: 0.5, envMapIntensity: 1.0 });
  const manholeGeo = new THREE.CylinderGeometry(0.36, 0.37, 0.03, 18);
  const manholeTopGeo = new THREE.CircleGeometry(0.34, 20);
  const manholes = [[-2.7, 6.7], [6.4, 7.8]];
  for (const mh of manholes) {
    const base = new THREE.Mesh(manholeGeo, standard(0x4f5150, { roughness: 0.4, metalness: 0.5 }));
    base.position.set(mh[0], 0.078, mh[1]);
    base.receiveShadow = true;
    base.castShadow = false;
    group.add(base);
    const topGeo = new THREE.CircleGeometry(0.34, 20);
    const top = new THREE.Mesh(topGeo, manholeMat);
    top.rotation.x = -HP;
    top.position.set(mh[0], 0.0945, mh[1]);
    group.add(top);
  }

  /* --------------------------- wheel stop paint ---------------------- */

  /* ------------------------------ poles ------------------------------ */

  const poleMat = toon(0xb8b4a5);
  const armMat = standard(0x39414f, { roughness: 0.46, metalness: 0.5 });

  function buildPole(x, z, h, arms, transformers) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.name = 'utility-pole';
    group.add(g);
    addCyl(g, { rt: 0.36, rb: 0.4, h: 0.14, seg: 14, color: 0xa9a79b, pos: [0, 0.08, 0], cast: false });
    addCyl(g, { rt: 0.115, rb: 0.19, h, seg: 12, mat: poleMat, pos: [0, h / 2 + 0.1, 0], outline: 0.012 });
    for (let i = 0; i < 3; i++) {
      addCyl(g, { rt: 0.175, rb: 0.175, h: 0.045, seg: 12, color: 0x8b887d, pos: [0, 1.2 + i * 1.35, 0], cast: false });
    }
    for (const arm of arms) {
      const ag = new THREE.Group();
      ag.position.y = arm.y;
      ag.rotation.y = arm.rot || 0;
      g.add(ag);
      addBox(ag, { w: arm.w, h: 0.13, d: 0.15, mat: armMat, pos: [0, 0, 0], outline: 0.006 });
      const n = arm.w > 1.6 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const ix = n === 3 ? (i - 1) * arm.w * 0.34 : (i === 0 ? -arm.w * 0.3 : arm.w * 0.3);
        addCyl(ag, { rt: 0.055, rb: 0.075, h: 0.15, seg: 8, color: 0xe9e1cf, pos: [ix, 0.14, 0], cast: false });
      }
    }
    for (const tr of transformers) {
      addCyl(g, { rt: 0.27, rb: 0.27, h: 0.7, seg: 12, color: 0x6f7784, pos: [tr[0], tr[1], tr[2]], outline: 0.008 });
      addCyl(g, { rt: 0.08, rb: 0.08, h: 0.16, seg: 8, color: 0x545b66, pos: [tr[0], tr[1] + 0.43, tr[2]], cast: false });
    }
    addBox(g, { w: 0.24, h: 0.34, d: 0.14, mat: darkMetalMat, pos: [0.2, 3.15, 0.09], outline: 0.005 });
    addBox(g, { w: 0.16, h: 0.22, d: 0.1, mat: darkMetalMat, pos: [-0.18, 2.6, -0.05] });
    return g;
  }

  buildPole(-9.2, 5.6, 9.3,
    [{ y: 7.6, w: 2.0 }, { y: 8.28, w: 2.5 }, { y: 8.9, w: 2.3 }],
    [[0.34, 7.5, 0.08], [0.34, 6.55, 0.08]]);
  buildPole(10.3, 4.45, 9.5,
    [{ y: 8.4, w: 2.3, rot: HP }, { y: 9.0, w: 2.4, rot: HP }, { y: 9.3, w: 1.1 }],
    [[0.3, 7.7, 0.02]]);
  buildPole(10.3, -5.3, 8.9,
    [{ y: 8.0, w: 1.2 }, { y: 8.55, w: 1.2 }],
    []);
  // concrete shoulders on the road poles + yellow/black guard on the corner pole
  addBox(group, { w: 1.15, h: 0.07, d: 1.15, mat: concreteLowMat, pos: [-9.2, 0.055, 5.6], cast: false });
  addBox(group, { w: 1.15, h: 0.07, d: 1.15, mat: concreteLowMat, pos: [10.3, 0.055, 4.45], cast: false });
  addBox(group, { w: 1.15, h: 0.07, d: 1.15, mat: concreteLowMat, pos: [10.3, 0.055, -5.3], cast: false });
  addCyl(group, { rt: 0.205, rb: 0.21, h: 1.15, seg: 12, color: 0xf0cf78, pos: [10.3, 0.84, 4.45], cast: false });
  addCyl(group, { rt: 0.214, rb: 0.214, h: 0.1, seg: 12, color: 0x2b3546, pos: [10.3, 0.52, 4.45], cast: false });
  addCyl(group, { rt: 0.214, rb: 0.214, h: 0.1, seg: 12, color: 0x2b3546, pos: [10.3, 1.12, 4.45], cast: false });

  /* ---------------------------- pole wires --------------------------- */

  const wireMat = new THREE.MeshLambertMaterial({ color: 0x1b2333 });
  wireMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>' + NL +
        'uniform float uTime;' + NL +
        'attribute float aSway;' + NL +
        'attribute float aPhase;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>' + NL +
        'transformed.y += sin(uTime * 0.7 + aPhase) * 0.028 * aSway;' + NL +
        'transformed.x += cos(uTime * 0.55 + aPhase * 1.3) * 0.012 * aSway;');
  };

  const wirePoints = [
    [-9.2, 8.62, 5.6, 10.3, 9.02, 4.45, 0.5, 0.013],
    [-10.2, 8.34, 5.6, 10.3, 8.86, 3.95, 0.55, 0.0115],
    [-8.2, 8.34, 5.6, 10.3, 8.86, 4.95, 0.55, 0.0115],
    [-9.2, 7.62, 5.6, 10.3, 8.26, 4.45, 0.6, 0.02],
    [-9.2, 8.62, 5.6, -10.6, 8.52, 5.55, 0.22, 0.011],
    [-9.2, 8.62, 5.6, 10.3, 8.68, -5.3, 0.8, 0.015],
    [-8.2, 8.34, 5.6, 10.3, 8.46, -5.9, 0.9, 0.0115],
    [10.3, 9.02, 4.45, 10.3, 8.68, -5.3, 0.45, 0.015],
    [10.3, 8.86, 4.45, 10.3, 8.8, 10.6, 0.38, 0.0115],
  ];

  function addWire(p) {
    const p0 = new THREE.Vector3(p[0], p[1], p[2]);
    const p1 = new THREE.Vector3(p[3], p[4], p[5]);
    const sag = p[6];
    const radius = p[7];
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const ctrl = mid.clone();
    ctrl.y -= sag * 2;
    const curve = new THREE.QuadraticBezierCurve3(p0, ctrl, p1);
    const geo = new THREE.TubeGeometry(curve, 22, radius, 4, false);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const count = pos.count;
    const sway = new Float32Array(count);
    const phase = new Float32Array(count);
    const seed = (p[0] + p[3]) * 0.37 + (p[2] + p[5]) * 0.53;
    for (let i = 0; i < count; i++) {
      sway[i] = Math.sin(uv.getX(i) * Math.PI);
      phase[i] = pos.getX(i) * 0.55 + pos.getZ(i) * 0.42 + seed;
    }
    geo.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
    const mesh = new THREE.Mesh(geo, wireMat);
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    group.add(mesh);
  }
  for (const p of wirePoints) addWire(p);

  /* --------------------------- street lamps -------------------------- */

  const lampGlobeMat = basic(0xffe6b8, { toneMapped: false });
  const tmpFlicker = { a: 1, b: 1 };

  function buildLamp(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.name = 'street-lamp';
    group.add(g);
    addCyl(g, { rt: 0.14, rb: 0.165, h: 0.07, seg: 12, color: 0x96948a, pos: [0, 0.12, 0], cast: false });
    addCyl(g, { rt: 0.05, rb: 0.088, h: 4.0, seg: 10, mat: poleMetalMat, pos: [0, 2.05, 0], outline: 0.012 });
    addCyl(g, { rt: 0.042, rb: 0.042, h: 0.85, seg: 8, mat: poleMetalMat, pos: [0, 3.97, 0.4], rot: [HP, 0, 0] });
    addCyl(g, { rt: 0.045, rb: 0.05, h: 0.12, seg: 10, color: 0x2f403f, pos: [0, 4.0, 0.82], cast: false });
    addSphere(g, { r: 0.235, mat: lampGlobeMat, pos: [0, 3.86, 0.82], cast: false });
    addCyl(g, { rt: 0.075, rb: 0.14, h: 0.07, seg: 12, color: 0x2f403f, pos: [0, 4.045, 0.82], cast: false });
    addSphere(g, { r: 0.045, color: 0x2f403f, pos: [0, 4.1, 0.82], cast: false });
    const glow = addGlow(g, { color: 0xffbe76, size: 2.1, pos: [0, 3.82, 0.82], opacity: 0.62 });
    const light = new THREE.PointLight(0xffc07a, 9.5, 11, 2);
    light.position.set(x, 3.72, z + 0.82);
    group.add(light);
    const pool = addBeam(group, {
      color: 0xffc489, length: 3.6, width: 1.9,
      pos: [x, 0.078, z + 1.35], rot: [-HP, 0, HP], opacity: 0.13,
    });
    return { g, glow, light, pool };
  }

  const lampR = buildLamp(4.2, 4.62);
  const lampL = buildLamp(-6.05, 4.7);

  /* --------------------------- traffic light ------------------------- */

  const sigGroup = new THREE.Group();
  sigGroup.position.set(7.02, 0, 4.4);
  sigGroup.name = 'traffic-signal';
  group.add(sigGroup);
  addCyl(sigGroup, { rt: 0.16, rb: 0.19, h: 0.09, seg: 12, color: 0x96948a, pos: [0, 0.12, 0], cast: false });
  addCyl(sigGroup, { rt: 0.075, rb: 0.105, h: 3.85, seg: 10, mat: darkMetalMat, pos: [0, 1.98, 0], outline: 0.012 });
  addCyl(sigGroup, { rt: 0.045, rb: 0.055, h: 1.75, seg: 8, mat: darkMetalMat, pos: [0.86, 3.62, 0], rot: [0, 0, HP] });
  addBox(sigGroup, { w: 0.09, h: 0.55, d: 0.09, mat: darkMetalMat, pos: [1.72, 3.42, 0], rot: [0, 0, 0.35] });

  const head = new THREE.Group();
  head.position.set(1.62, 3.34, 0);
  head.scale.setScalar(0.8);
  sigGroup.add(head);
  addBox(head, { w: 1.2, h: 0.44, d: 0.26, color: 0x2b3546, pos: [0, 0, 0], outline: 0.008, rounded: 0.05 });

  const lampDim = {
    red: new THREE.Color(0x4a2830),
    amber: new THREE.Color(0x4a3d24),
    green: new THREE.Color(0x21423a),
  };
  const lampBright = {
    red: new THREE.Color(0xff6368),
    amber: new THREE.Color(0xffc063),
    green: new THREE.Color(0x7ff0c6),
  };
  const sigLampMats = {
    red: new THREE.MeshBasicMaterial({ color: 0x4a2830, toneMapped: false }),
    amber: new THREE.MeshBasicMaterial({ color: 0x4a3d24, toneMapped: false }),
    green: new THREE.MeshBasicMaterial({ color: 0x21423a, toneMapped: false }),
  };
  const sigGlows = {};
  const sigCircles = {};
  const sigPos = { red: -0.4, amber: 0, green: 0.4 };
  const lampGeo = new THREE.CylinderGeometry(0.115, 0.115, 0.05, 14);
  for (const key of ['red', 'amber', 'green']) {
    const lamp = new THREE.Mesh(lampGeo, sigLampMats[key]);
    lamp.rotation.x = HP;
    lamp.position.set(sigPos[key], 0, 0.145);
    lamp.castShadow = false;
    head.add(lamp);
    const glow = addGlow(head, { color: lampBright[key].getHex(), size: 0.85, pos: [sigPos[key], 0, 0.28], opacity: 0.0 });
    sigGlows[key] = glow;
    sigCircles[key] = lamp;
  }

  const sigLight = new THREE.PointLight(0x7ff0c6, 1.2, 6.0, 2);
  sigLight.position.set(8.64, 3.28, 4.7);
  group.add(sigLight);
  const sigBeam = addBeam(group, {
    color: 0x7ff0c6, length: 3.6, width: 1.1,
    pos: [8.64, 0.076, 6.05], rot: [-HP, 0, HP], opacity: 0.12,
  });

  /* ------------------------------ signs ------------------------------ */

  function board(o) {
    const g = new THREE.Group();
    g.position.set(o.x, o.y, o.z);
    g.rotation.y = o.rotY || 0;
    group.add(g);
    if (!o.noBacking) {
      addBox(g, { w: o.w + 0.05, h: o.h + 0.05, d: 0.035, color: o.frame === undefined ? 0x2b3a50 : o.frame, pos: [0, 0, 0], cast: true });
    }
    addTexturedPlane(g, {
      w: o.w, h: o.h, tex: o.tex,
      pos: [0, 0, 0.023],
      side: THREE.DoubleSide,
      transparent: !!o.transparent,
    });
    return g;
  }

  // district sign on the left utility pole
  const districtTex = makeDistrictSign();
  board({ x: -9.05, y: 5.15, z: 5.82, w: 1.55, h: 0.48, tex: districtTex, rotY: 0.16 });

  // direction sign on two posts
  const directionTex = makeDirectionSign();
  const dirGroup = new THREE.Group();
  dirGroup.position.set(-4.55, 0.085, 4.74);
  dirGroup.rotation.y = 0.1;
  group.add(dirGroup);
  addCyl(dirGroup, { rt: 0.028, rb: 0.032, h: 1.78, seg: 6, color: 0x9a988c, pos: [-0.46, 0.89, 0], cast: true });
  addCyl(dirGroup, { rt: 0.028, rb: 0.032, h: 1.78, seg: 6, color: 0x9a988c, pos: [0.46, 0.89, 0], cast: true });
  // direction sign plate (posts belong to dirGroup, plate sits just in front)
  board({ x: -4.55, y: 1.7, z: 4.8, w: 1.3, h: 0.36, tex: directionTex, rotY: 0.1, frame: 0x9a988c });

  // pedestrian + speed signs on the signal pole
  const pedTex = makePedSign();
  board({ x: 7.02, y: 2.5, z: 4.56, w: 0.55, h: 0.55, tex: pedTex, rotY: 0.06 });
  const speedTex = makeSpeedSign();
  const speed = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: speedTex, transparent: true, side: THREE.DoubleSide }));
  speed.position.set(7.02, 1.84, 4.56);
  speed.rotation.y = 0.06;
  group.add(speed);

  // P sign near the parking entrance
  const pTex = makePSign();
  const pPost = new THREE.Group();
  pPost.position.set(7.13, 0.085, 1.0);
  pPost.rotation.y = HP;
  group.add(pPost);
  addCyl(pPost, { rt: 0.028, rb: 0.035, h: 2.45, seg: 6, color: 0x9a988c, pos: [0, 1.225, 0], cast: true });
  addBox(pPost, { w: 0.54, h: 0.62, d: 0.035, color: 0x2b3a50, pos: [0, 2.16, 0], cast: true });
  addTexturedPlane(pPost, { w: 0.5, h: 0.58, tex: pTex, pos: [0, 2.16, 0.023] });

  /* ---------------------------- guardrail ---------------------------- */

  const grPostGeo = new THREE.CylinderGeometry(0.055, 0.062, 0.78, 8);
  const grPostMat = toon(0xe6e0d0);
  const grRailMat = toon(0xece7d8);
  function guardrail(x0, x1, z, rotY) {
    const len = x1 - x0;
    const n = Math.max(2, Math.round(len / 1.25) + 1);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const post = new THREE.Mesh(grPostGeo, grPostMat);
      post.position.set(x0 + len * t, 0.44, z);
      post.castShadow = true;
      post.receiveShadow = true;
      if (rotY) post.rotation.y = rotY;
      group.add(post);
    }
    addBox(group, { w: len, h: 0.07, d: 0.055, mat: grRailMat, pos: [(x0 + x1) / 2, 0.74, z], cast: true });
    addBox(group, { w: len, h: 0.055, d: 0.045, mat: grRailMat, pos: [(x0 + x1) / 2, 0.5, z], cast: true });
  }
  guardrail(4.9, 10.35, 10.62);
  // short return along the corner
  for (let i = 0; i < 3; i++) {
    const post = new THREE.Mesh(grPostGeo, grPostMat);
    post.position.set(10.55, 0.44, 7.0 + i * 1.3);
    post.castShadow = true;
    group.add(post);
  }
  addBox(group, { w: 0.055, h: 0.07, d: 3.0, mat: grRailMat, pos: [10.55, 0.74, 8.2], cast: true });
  addBox(group, { w: 0.045, h: 0.055, d: 3.0, mat: grRailMat, pos: [10.55, 0.5, 8.2], cast: true });

  /* ----------------------------- bollards ---------------------------- */

  const bollardGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.72, 10);
  const bollardMat = toon(0xf0ead8);
  const bandGeo = new THREE.CylinderGeometry(0.079, 0.079, 0.09, 10);
  const bandMat = toon(0xef8f80);
  for (const bx of [-1.32, 4.9]) {
    const b = new THREE.Mesh(bollardGeo, bollardMat);
    b.position.set(bx, 0.44, 4.5);
    b.castShadow = true;
    b.receiveShadow = true;
    group.add(b);
    addOutline(b, 0.012);
    const band = new THREE.Mesh(bandGeo, bandMat);
    band.position.set(bx, 0.6, 4.5);
    band.castShadow = false;
    group.add(band);
    addSphere(group, { r: 0.068, color: 0xd9d3c2, pos: [bx, 0.8, 4.5], cast: false });
  }

  /* --------------------------- puddles ------------------------------- */

  const puddleVert = [
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    'void main() {',
    '  vUv = uv;',
    '  vec4 wp = modelMatrix * vec4(position, 1.0);',
    '  vWorld = wp.xyz;',
    '  gl_Position = projectionMatrix * viewMatrix * wp;',
    '}',
  ].join(NL);

  const puddleFrag = [
    'uniform float uTime;',
    'varying vec2 vUv;',
    'varying vec3 vWorld;',
    'void main() {',
    '  vec2 p = (vUv - 0.5) * 2.0;',
    '  float seed = dot(vWorld.xz, vec2(1.7, 2.3));',
    '  float ang = atan(p.y, p.x);',
    '  float rr = length(p * vec2(1.0, 1.08));',
    '  float lob = 0.03 * sin(ang * 2.0 + seed) + 0.02 * sin(ang * 3.0 - seed * 1.3);',
    '  float mask = smoothstep(0.9 + lob, 0.42 + lob, rr);',
    '  float rip = sin(rr * 16.0 - uTime * 0.9 + seed + sin(ang * 3.0 + uTime * 0.3) * 1.1);',
    '  float rip2 = sin(rr * 9.0 + uTime * 0.5 + seed * 1.7);',
    '  float up = smoothstep(-0.5, 1.0, p.y);',
    '  vec3 col = vec3(0.014, 0.02, 0.035);',
    '  col += vec3(0.24, 0.145, 0.075) * smoothstep(0.1, 1.0, up) * 0.85;',
    '  col += vec3(0.06, 0.085, 0.115) * smoothstep(0.6, 0.99, rip) * 0.9;',
    '  col += vec3(0.03, 0.04, 0.055) * smoothstep(0.7, 1.0, rip2);',
    '  float rim = smoothstep(0.55, 0.9, rr);',
    '  col *= 1.0 - rim * 0.35;',
    '  gl_FragColor = vec4(col, mask * 0.75);',
    '}',
  ].join(NL);

  const puddleMat = new THREE.ShaderMaterial({
    uniforms: { uTime },
    vertexShader: puddleVert,
    fragmentShader: puddleFrag,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  const puddleGeo = new THREE.PlaneGeometry(1, 1);
  const puddleDefs = [
    [1.0, 3.35, 2.0, 1.05, 0.093],
    [-3.4, 4.2, 1.35, 0.78, 0.093],
    [-3.3, 8.9, 2.5, 1.5, 0.075],
    [6.1, 6.2, 2.1, 1.35, 0.075],
    [9.15, -2.6, 1.4, 2.2, 0.075],
  ];
  for (const pd of puddleDefs) {
    const p = new THREE.Mesh(puddleGeo, puddleMat);
    p.rotation.set(-HP, 0, rnd() * TAU);
    p.scale.set(pd[2], pd[3], 1);
    p.position.set(pd[0], pd[4], pd[1]);
    p.renderOrder = 2;
    group.add(p);
  }

  /* ------------------------ wet warm reflections --------------------- */

  const spill = addBeam(group, {
    color: 0xffc98f, length: 5.4, width: 5.6,
    pos: [0.6, 0.079, 8.0], rot: [-HP, 0, HP], opacity: 0.075,
  });
  addBeam(group, {
    color: 0xffd6a4, length: 3.0, width: 6.4,
    pos: [-1.0, 0.0985, 3.0], rot: [-HP, 0, HP], opacity: 0.10,
  });
  addBeam(group, { color: 0xffd0a0, length: 2.6, width: 1.0, pos: [-3.2, 0.0985, 3.1], rot: [-HP, 0, HP], opacity: 0.11 });
  addBeam(group, { color: 0xffd0a0, length: 2.6, width: 1.0, pos: [1.6, 0.0985, 3.1], rot: [-HP, 0, HP], opacity: 0.10 });
  addBeam(group, { color: 0xffd8a8, length: 1.8, width: 1.3, pos: [3.0, 0.0985, 2.7], rot: [-HP, 0, HP], opacity: 0.12 });

  // wet sky reflection across the crossing + soft warm streaks
  addBeam(group, { color: 0xb9d3e8, length: 6.4, width: 4.8, pos: [1.4, 0.0735, 8.0], rot: [-HP, 0, HP], opacity: 0.07 });
  addBeam(group, { color: 0xffcf9c, length: 4.6, width: 1.2, pos: [0.2, 0.0745, 8.2], rot: [-HP, 0, HP], opacity: 0.10 });
  addBeam(group, { color: 0xffc894, length: 3.8, width: 0.95, pos: [2.9, 0.0745, 8.4], rot: [-HP, 0, HP], opacity: 0.085 });
  addBeam(group, { color: 0xffc894, length: 3.0, width: 0.85, pos: [-1.9, 0.0745, 8.8], rot: [-HP, 0, HP], opacity: 0.07 });
  addBeam(group, { color: 0xa9c6e0, length: 16.0, width: 1.4, pos: [0, 0.071, 5.55], rot: [-HP, 0, 0], opacity: 0.06 });

  /* ------------------------------ update ----------------------------- */

  const sigState = { red: 0, amber: 0, green: 1 };
  const tmpColor = new THREE.Color();
  const mixed = new THREE.Color();
  const redDim = lampDim.red, redBright = lampBright.red;
  const amberDim = lampDim.amber, amberBright = lampBright.amber;
  const greenDim = lampDim.green, greenBright = lampBright.green;

  function update(t, dt) {
    uTime.value = t;

    // traffic light cycle
    const cyc = t % 15;
    const tr = cyc >= 8.5 ? 1 : 0;
    const ta = cyc >= 6.5 && cyc < 8.5 ? 1 : 0;
    const tg = cyc < 6.5 ? 1 : 0;
    const k = Math.min(1, (dt || 0.016) * 8);
    sigState.red += (tr - sigState.red) * k;
    sigState.amber += (ta - sigState.amber) * k;
    sigState.green += (tg - sigState.green) * k;

    sigLampMats.red.color.copy(redDim).lerp(redBright, sigState.red);
    sigLampMats.amber.color.copy(amberDim).lerp(amberBright, sigState.amber);
    sigLampMats.green.color.copy(greenDim).lerp(greenBright, sigState.green);
    sigGlows.red.material.opacity = sigState.red * 0.58;
    sigGlows.amber.material.opacity = sigState.amber * 0.52;
    sigGlows.green.material.opacity = sigState.green * 0.56;

    const total = sigState.red + sigState.amber + sigState.green;
    if (total > 0.001) {
      mixed.setRGB(
        (redBright.r * sigState.red + amberBright.r * sigState.amber + greenBright.r * sigState.green) / total,
        (redBright.g * sigState.red + amberBright.g * sigState.amber + greenBright.g * sigState.green) / total,
        (redBright.b * sigState.red + amberBright.b * sigState.amber + greenBright.b * sigState.green) / total
      );
      sigBeam.material.color.copy(mixed);
      sigLight.color.copy(mixed);
      sigLight.intensity = 0.8 + 1.3 * Math.max(sigState.red, sigState.amber, sigState.green);
      sigBeam.material.opacity = 0.07 + 0.1 * Math.max(sigState.red, Math.max(sigState.amber, sigState.green));
    }

    // tiny lamp flicker
    const f1 = 1 + Math.sin(t * 6.1) * 0.022 + Math.sin(t * 11.7 + 2.1) * 0.012;
    const f2 = 1 + Math.sin(t * 5.3 + 1.3) * 0.018 + Math.sin(t * 9.1 + 0.7) * 0.014;
    lampR.glow.material.opacity = 0.62 * f1;
    lampL.glow.material.opacity = 0.62 * f2;
    lampR.light.intensity = 9.5 * f1;
    lampL.light.intensity = 9.5 * f2;
    lampR.pool.material.opacity = 0.13 * f1;
    lampL.pool.material.opacity = 0.13 * f2;
    spill.material.opacity = 0.075 + Math.sin(t * 0.8) * 0.006;
  }

  return { group, update };
}
