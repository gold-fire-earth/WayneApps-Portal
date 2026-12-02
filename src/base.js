
import * as THREE from 'three';
import { PALETTE, LAYOUT, addBox, addCyl, canvasTexture, addTexturedPlane, FONT } from './core.js';

/* ---------------------------------------------------------------- *
 *  海上的一座岛
 *
 *  圆形岛台（草皮 + 沙岸）+ 倒圆锥岩体 + 环绕海面。
 *  街区仍然坐在 y = 0 的平面上，所以上层模块完全不用改。
 * ---------------------------------------------------------------- */

function rand(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* 倒圆锥岩体：上宽下尖，表面加噪声 */
function buildRock(R, depth) {
  const geo = new THREE.CylinderGeometry(R * 0.99, R * 0.06, depth, 72, 16, false);
  geo.translate(0, -depth / 2, 0);

  const pos = geo.attributes.position;
  const rnd = rand(90210);
  const colors = [];
  const cSoil = new THREE.Color(0x8f7048);
  const cRock = new THREE.Color(0x9a8a74);
  const cDeep = new THREE.Color(0x4e4740);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = Math.min(Math.max(-y / depth, 0), 1);
    const ang = Math.atan2(z, x);
    // 沿圆周的起伏 + 随深度增大的锯齿
    const wob = Math.sin(ang * 7 + t * 4) * 0.5 + Math.sin(ang * 13 - t * 9) * 0.3;
    const jitter = (rnd() - 0.5) * 1.5 * Math.pow(t, 0.7);
    const k = 1 + wob * 0.035 * Math.pow(t, 0.5) + jitter * 0.01;
    pos.setX(i, x * k);
    pos.setZ(i, z * k);
    pos.setY(i, y - Math.pow(t, 3) * 1.4 + jitter * 0.35);

    let c;
    if (t < 0.05) c = cSoil.clone().lerp(cRock, t / 0.05);
    else c = cRock.clone().lerp(cDeep, Math.min((t - 0.05) / 1.1, 1));
    const shade = 0.93 + rnd() * 0.14;
    colors.push(c.r * shade, c.g * shade, c.b * shade);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.97, metalness: 0.0
  }));
}

export function createBase() {
  const group = new THREE.Group();
  group.name = 'base';

  const S = LAYOUT.base.size;
  const R = S * 0.92;          // 岛台半径；街区半对角 24，留出自然边缘
  const DEPTH = 18;

  /* ---------- 岛台（草地顶面） ---------- */
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(R * 1.02, R * 0.98, 0.6, 96, 1),
    new THREE.MeshStandardMaterial({ color: 0x7d9a5e, roughness: 1, flatShading: false })
  );
  top.position.y = -0.30;
  top.receiveShadow = true;
  top.castShadow = true;
  group.add(top);

  /* ---------- 街区地面（方形，街区坐在上面） ---------- */
  const ground = addBox(group, {
    w: S, h: 0.06, d: S, color: 0xcdc7b3, pos: [0, 0.0, 0], receive: true, cast: false
  });
  ground.name = 'ground';

  /* ---------- 沙岸：岛缘一圈 ---------- */
  const sand = new THREE.Mesh(
    new THREE.RingGeometry(R * 0.93, R * 1.03, 96),
    new THREE.MeshStandardMaterial({ color: 0xe3d2a8, roughness: 1 })
  );
  sand.rotation.x = -Math.PI / 2;
  sand.position.y = -0.06;
  sand.receiveShadow = true;
  group.add(sand);

  /* ---------- 岩体 ---------- */
  const rock = buildRock(R, DEPTH);
  rock.position.y = -0.14;          // 让草皮顶盖盖住岩体的顶面
  rock.castShadow = true;
  rock.receiveShadow = true;
  rock.name = 'rock';
  group.add(rock);

  /* ---------- 草簇与灌木 ---------- */
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x6d9155, roughness: 1, flatShading: true });
  for (let i = 0; i < 150; i++) {
    const a = rand(i * 7 + 3)() * Math.PI * 2;
    const rr = R * (0.9 + rand(i * 11)() * 0.08);
    const h = 0.16 + rand(i * 29)() * 0.5;
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.18 + rand(i * 31)() * 0.22, h, 5), rimMat);
    m.position.set(Math.cos(a) * rr, h / 2 - 0.02, Math.sin(a) * rr);
    m.rotation.y = rand(i * 17)() * 3.14;
    m.castShadow = true;
    group.add(m);
  }

  /* ---------- 岩壁上的石块 ---------- */
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0x6b6156, roughness: 1, flatShading: true });
  for (let i = 0; i < 14; i++) {
    const a = rand(i * 41)() * Math.PI * 2;
    const y = -2 - rand(i * 59)() * 8;
    const r = R * (0.72 - (-y / DEPTH) * 0.5);
    const sc = 0.5 + rand(i * 61)() * 1.4;
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(sc, 0), boulderMat);
    b.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    b.rotation.set(rand(i)() * 3, rand(i * 3)() * 3, rand(i * 5)() * 3);
    b.castShadow = true;
    group.add(b);
  }

  /* ---------- 深海床：挡在透水下面，避免透出页面背景 ---------- */
  const bed = new THREE.Mesh(
    new THREE.CircleGeometry(260, 96),
    new THREE.MeshBasicMaterial({ color: 0x18445c })
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = -1.6;
  bed.userData.noFit = true;
  group.add(bed);

  /* ---------- 环绕海面 ---------- */
  // 半透明浅海：让岛下的倒圆锥能透出来，才会"浮在海里"而不是"漂在水面上"
  const seaMat = new THREE.MeshStandardMaterial({
    color: 0x2f7f9c, roughness: 0.14, metalness: 0.42,
    transparent: true, opacity: 0.62, depthWrite: false
  });
  const sea = new THREE.Mesh(new THREE.RingGeometry(R * 1.0, 250, 128, 1), seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.32;
  sea.receiveShadow = true;
  sea.name = 'ocean';
  sea.userData.noFit = true;
  group.add(sea);

  // 远处更深的一圈
  const far = new THREE.Mesh(
    new THREE.RingGeometry(250, 1500, 96, 1),
    new THREE.MeshStandardMaterial({ color: 0x1f4a63, roughness: 0.3, metalness: 0.2 })
  );
  far.rotation.x = -Math.PI / 2;
  far.position.y = -0.6;
  far.userData.noFit = true;
  group.add(far);

  // 岸边白沫
  const foam = new THREE.Mesh(
    new THREE.RingGeometry(R * 0.995, R * 1.045, 128),
    new THREE.MeshBasicMaterial({ color: 0xf2f6ef, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
  );
  foam.rotation.x = -Math.PI / 2;
  foam.position.y = -0.09;
  group.add(foam);

  /* ---------- 南面崖壁上的岛名 ---------- */
  const plaqueTex = canvasTexture(900, 220, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e8dcc0';
    ctx.font = '600 84px ' + FONT;
    ctx.fillText('晚潮岛', w / 2, h * 0.42);
    ctx.fillStyle = 'rgba(232,220,192,.62)';
    ctx.font = '500 26px ' + FONT;
    ctx.fillText('E V E N T I D E', w / 2, h * 0.76);
  });
  const plaque = addTexturedPlane(group, {
    w: 3.0, h: 0.73, tex: plaqueTex, transparent: true,
    pos: [0, -2.2, R * 0.93], rot: [0, 0, 0]
  });
  plaque.rotation.x = -0.1;

  group.userData.update = () => {};
  return { group, update: () => {} };
}
