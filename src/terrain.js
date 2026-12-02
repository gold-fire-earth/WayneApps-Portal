
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { addCyl, addBox } from './core.js';

/* ---------------------------------------------------------------- *
 *  晚潮岛 · 地形（高度场）
 *
 *  一座不对称的海岛：左后高地、左侧低台地（便利店）、中部台地、
 *  右侧海岬（旧祠），一条深入陆地的海汊把小岛切成两半，前侧是宽沙滩。
 *  地形用高度场生成，坡面自然；建筑只认 ANCHORS 里的坐标。
 * ---------------------------------------------------------------- */

const BLOBS = [
  { x: -17, z: -16, h: 6.2, r: 14.0 },   // 左后高地
  { x: -2,  z: -11, h: 3.0, r: 9.0  },   // 中部台地
  { x: -16, z: 3,   h: 1.9, r: 11.5 },   // 左前低台地 · 便利店
  { x: 17,  z: -3,  h: 3.4, r: 10.0 },   // 右岸海岬 · 旧祠
  { x: 14,  z: 13,  h: 1.1, r: 7.0  },   // 码头
];

function heightAt(x, z) {
  let h = -0.9;
  for (const b of BLOBS) {
    const d = Math.hypot(x - b.x, z - b.z) / b.r;
    h += b.h * Math.exp(-d * d * 1.35);
  }
  // 海汊：沿 x≈9.5 从南往北切一条沟
  const ch = Math.exp(-Math.pow((x - 9.5) / 2.6, 2)) * Math.exp(-Math.pow((z - 7) / 12, 2));
  h -= ch * 5.0;
  // 前侧大沙滩：压平并抬到水面附近
  const beach = Math.exp(-Math.pow((z - 19.5) / 7.5, 2)) * Math.exp(-Math.pow((x + 1) / 15, 2));
  h = Math.max(h, beach * 1.25 - 0.55);

  // 岸边快速变深：不要留一圈大浅滩，否则海面下会透出一圈轮廓
  if (h < 0.25) h = 0.25 + (h - 0.25) * 2.6;

  // 外圈沉到海床以下，别让方形网格的边露出水面
  const r = Math.hypot(x, z);
  if (r > 34) h -= (r - 34) * 1.8;
  return h;
}

export const ANCHORS = {
  konbini:  { x: -15.5, y: heightAt(-15.5, 3) + 0.02, z: 3,   rotY: -0.5 },
  // 门脸统一朝西南：主镜头在西南方向，门朝北就只能看到后墙
  hall:     { x: -17,   y: heightAt(-17, -16) + 0.02, z: -16, rotY: 2.62 },
  clinic:   { x: -2,    y: heightAt(-2, -11) + 0.02,  z: -11, rotY: 2.48 },
  tax:      { x: 14,    y: heightAt(14, 13) + 0.02,   z: 13,  rotY: 2.72 },
  shrine:   { x: 20,    y: heightAt(20, -4) + 0.02,   z: -4,  rotY: -0.6 },
  torii:    { x: 15.5,  y: heightAt(15.5, 2) + 0.02,  z: 2,   rotY: -0.6 },
  statue:   { x: 22,    y: heightAt(22, -8) + 0.02,   z: -8,  rotY: -0.6 },
  starstone:{ x: 17.5,  y: heightAt(17.5, -9) + 0.02, z: -9,  rotY: -0.6 },
  dock:     { x: 15,    y: 0,                          z: 18,  rotY: 0.2 },
  bridge:   { x: 9.5,   y: 1.2,                        z: 6,   rotY: 0 },
};

const SIZE = 96;
const SEG = 150;

export function createTerrain() {
  const group = new THREE.Group();
  group.name = 'terrain';

  /* 静态小物件按材质合批：几百个独立 mesh 会变成几百次 draw call */
  const batches = new Map();
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  function batchAdd(geo, mat, pos, rot, scale) {
    _p.set(pos[0], pos[1], pos[2] ?? 0);
    _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
    _q.setFromEuler(_e);
    _s.set(scale ? scale[0] : 1, scale ? scale[1] : 1, scale ? scale[2] : 1);
    _m.compose(_p, _q, _s);
    const g2 = geo.clone().applyMatrix4(_m).toNonIndexed();
    g2.deleteAttribute('uv');
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(g2);
  }
  const sway = [];            // 随风轻摆的树冠
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function flushBatches() {
    batches.forEach((geoms, mat) => {
      const merged = mergeGeometries(geoms, false);
      if (!merged) return;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      geoms.forEach((g2) => g2.dispose());
    });
    batches.clear();
  }

  /* ---------- 陆地：高度场 ---------- */
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = [];
  const cSandDry = new THREE.Color(0xe9d9b2);
  const cSandWet = new THREE.Color(0xd8c496);
  const cGrass = new THREE.Color(0x7fa75f);
  const cGrassDeep = new THREE.Color(0x67904f);
  const cRock = new THREE.Color(0x9c9587);
  const cRockDark = new THREE.Color(0x7d766a);
  const cSeabed = new THREE.Color(0x1b4a60);
  const rnd = (() => { let s = 99173; return () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; })();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = heightAt(x, z);
    pos.setY(i, h);

    // 用局部坡度判断岩石
    const hx = heightAt(x + 1.2, z) - heightAt(x - 1.2, z);
    const hz = heightAt(x, z + 1.2) - heightAt(x, z - 1.2);
    const slope = Math.hypot(hx, hz) / 2.4;

    let c;
    // 水线附近做渐变，避免"沙→海底"一条硬边
    if (h < -0.25) c = cSeabed.clone();
    else if (h < 0.05) c = cSeabed.clone().lerp(cSandWet, (h + 0.25) / 0.30);
    else if (h < 0.30) c = cSandWet.clone().lerp(cSandDry, (h - 0.05) / 0.25);
    else if (h < 0.72) c = cSandDry.clone();
    else if (slope > 0.45) c = (rnd() > 0.5 ? cRock : cRockDark).clone();
    else c = cGrass.clone().lerp(cGrassDeep, Math.min(h / 7, 1) * 0.6 + rnd() * 0.25);
    const shade = 0.94 + rnd() * 0.12;
    colors.push(c.r * shade, c.g * shade, c.b * shade);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0, flatShading: false,
  }));
  land.receiveShadow = true;
  land.castShadow = true;
  land.name = 'land';
  group.add(land);

  /* ---------- 海：按水深上色，靠岸浅、外面深 ---------- */
  const seaGeo = new THREE.PlaneGeometry(300, 300, 170, 170);
  seaGeo.rotateX(-Math.PI / 2);
  {
    const sp = seaGeo.attributes.position;
    const cols = [];
    const cShallow = new THREE.Color(0x74cfd2);
    const cMid = new THREE.Color(0x2f9ab4);
    const cDeep = new THREE.Color(0x15516f);
    for (let i = 0; i < sp.count; i++) {
      const x = sp.getX(i), z = sp.getZ(i);
      const ground = heightAt(x, z);          // 海底高度
      const depth = Math.max(-ground, 0);
      const t = Math.min(depth / 5.5, 1);
      const c = t < 0.5
        ? cShallow.clone().lerp(cMid, t / 0.5)
        : cMid.clone().lerp(cDeep, (t - 0.5) / 0.5);
      cols.push(c.r, c.g, c.b);
    }
    seaGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  }
  const sea = new THREE.Mesh(seaGeo, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.22, metalness: 0.2,
  }));
  sea.position.y = -0.05;
  sea.userData.noFit = true;
  sea.name = 'ocean';
  group.add(sea);

  /* ---------- 水面微动：一层缓慢漂移的光纹 ---------- */
  let shimmer = null;
  {
    const cv = document.createElement('canvas');
    cv.width = 256; cv.height = 256;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * 256, y = Math.random() * 256;
      const w = 8 + Math.random() * 46, h = 0.6 + Math.random() * 1.8;
      const a = 0.05 + Math.random() * 0.16;
      const g2 = ctx.createLinearGradient(x, y, x + w, y);
      g2.addColorStop(0, 'rgba(255,255,255,0)');
      g2.addColorStop(0.5, 'rgba(230,248,255,' + a + ')');
      g2.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g2;
      ctx.fillRect(x, y, w, h);
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(22, 22);
    const shimmerMat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.055,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    shimmer = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), shimmerMat);
    shimmer.rotation.x = -Math.PI / 2;
    shimmer.position.y = -0.02;
    shimmer.userData.noFit = true;
    group.add(shimmer);
  }

  /* ---------- 岸边泡沫：沿 0 高度线撒一圈小环 ---------- */
  {
    const foamMat = new THREE.MeshBasicMaterial({
      color: 0xf3f8f4, transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false,
    });
    const ringGeo = new THREE.RingGeometry(0.36, 0.62, 10, 1);
    const placed = [];
    for (let i = 0; i < 2600 && placed.length < 180; i++) {
      const x = (rnd() - 0.5) * 76, z = (rnd() - 0.5) * 76;
      const h = heightAt(x, z);
      if (h > 0.34 || h < -0.28) continue;
      if (placed.some(([px, pz]) => Math.hypot(px - x, pz - z) < 1.5)) continue;
      placed.push([x, z]);
      batchAdd(ringGeo, foamMat, [x, 0.02, z], [-Math.PI / 2, 0, rnd() * 3],
        [0.32 + rnd() * 0.5, 0.22 + rnd() * 0.35, 1]);
    }
  }

  const bed = new THREE.Mesh(
    new THREE.CircleGeometry(340, 64),
    new THREE.MeshBasicMaterial({ color: 0x134257 })
  );
  bed.rotation.x = -Math.PI / 2;
  bed.position.y = -7;
  bed.userData.noFit = true;
  group.add(bed);

  /* ---------- 岩壁：陡坡上撒石块 ---------- */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x9d9689, roughness: 1, flatShading: true });
  const spots = [];
  for (let i = 0; i < 900 && spots.length < 42; i++) {
    const x = (rnd() - 0.5) * 70, z = (rnd() - 0.5) * 70;
    const h = heightAt(x, z);
    if (h < 0.8) continue;
    const slope = Math.hypot(heightAt(x + 1.2, z) - heightAt(x - 1.2, z),
                             heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
    if (slope < 0.5) continue;
    spots.push([x, z, h]);
  }
  spots.forEach(([x, z, h]) => {
    const s = 0.5 + rnd() * 1.3;
    const b = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), rockMat);
    b.position.set(x, h - 0.1, z);
    b.rotation.set(rnd() * 3, rnd() * 3, rnd() * 3);
    b.castShadow = true; b.receiveShadow = true;
    group.add(b);
  });

  /* ---------- 草簇与树 ---------- */
  const tuftMat = new THREE.MeshStandardMaterial({ color: 0x6d9450, roughness: 1, flatShading: true });
  for (let i = 0; i < 260; i++) {
    const x = (rnd() - 0.5) * 62, z = (rnd() - 0.5) * 62;
    const h = heightAt(x, z);
    if (h < 0.7) continue;
    const slope = Math.hypot(heightAt(x + 1.2, z) - heightAt(x - 1.2, z),
                             heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
    if (slope > 0.5) continue;
    const hh = 0.22 + rnd() * 0.4;
    batchAdd(new THREE.ConeGeometry(0.16 + rnd() * 0.16, hh, 5), tuftMat,
      [x, h + hh / 2 - 0.02, z], [0, rnd() * 3, 0]);
  }

  const leafA = new THREE.MeshStandardMaterial({ color: 0x5e8f4e, roughness: 1, flatShading: true });
  const leafB = new THREE.MeshStandardMaterial({ color: 0x6f9c58, roughness: 1, flatShading: true });
  [[-19, -9], [-8, -16], [1, -6], [-13, 9], [12, -12], [19, 4], [-4, 14],
   [-24, -2], [-11, -4], [-6, -20], [-21, -14], [6, -16], [8, 1], [-18, 12],
   [16, -8], [13, 8], [3, -2]].forEach(([x, z], i) => {
    const y = heightAt(x, z);
    const s = 0.9 + (i % 3) * 0.25;
    const trunk = addCyl(group, { rt: 0.14 * s, rb: 0.2 * s, h: 1.4 * s, color: 0x6b5236, pos: [x, y + 0.7 * s, z], seg: 8, outline: 0.01 });
    trunk.castShadow = true;
    for (let k = 0; k < 3; k++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85 * s - k * 0.1, 0), k % 2 ? leafB : leafA);
      crown.position.set(x + (k - 1) * 0.4 * s, y + 1.35 * s + k * 0.26, z + (k - 1) * 0.18);
      crown.castShadow = true;
      group.add(crown);
      sway.push({ obj: crown, base: crown.position.clone(), phase: Math.random() * 6.28, amp: 0.045 + k * 0.015 });
    }
  });

  /* ---------- 灌木：填补林下的空 ---------- */
  const bushMat = new THREE.MeshStandardMaterial({ color: 0x5d8a4c, roughness: 1, flatShading: true });
  for (let i = 0; i < 90; i++) {
    const x = (rnd() - 0.5) * 58, z = (rnd() - 0.5) * 58;
    const h = heightAt(x, z);
    if (h < 0.75) continue;
    const slope = Math.hypot(heightAt(x + 1.2, z) - heightAt(x - 1.2, z),
                             heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
    if (slope > 0.5) continue;
    const s = 0.34 + rnd() * 0.5;
    batchAdd(new THREE.IcosahedronGeometry(s, 0), bushMat,
      [x, h + s * 0.55, z], [0, rnd() * 3, 0], [1, 0.7, 1]);
  }

  /* ---------- 石阶：低台地到中部台地 ---------- */
  const stepMat = new THREE.MeshStandardMaterial({ color: 0xc0b8a6, roughness: 1 });
  for (let i = 0; i < 8; i++) {
    const sx = -8.5 + i * 0.32, sz = 1.2 - i * 1.05;
    const st = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 0.8), stepMat);
    st.position.set(sx, heightAt(sx, sz) + 0.06, sz);
    st.rotation.y = -0.5;
    st.castShadow = true; st.receiveShadow = true;
    group.add(st);
  }

  /* ---------- 岩壁：沿海岸线堆石块，前侧沙滩留空 ---------- */
  {
    const cliffMat = new THREE.MeshStandardMaterial({ color: 0x9d968a, roughness: 1, flatShading: true });
    const cliffDark = new THREE.MeshStandardMaterial({ color: 0x807a6f, roughness: 1, flatShading: true });
    for (let a = 0; a < Math.PI * 2; a += 0.055) {
      // 从前侧沙滩（z 大、x 小）让开
      const cx = Math.cos(a), cz = Math.sin(a);
      if (cz > 0.55 && Math.abs(cx) < 0.75) continue;

      // 从中心向外找到岸线（高度跨过 0.25 的位置）
      let shore = null;
      for (let r = 12; r < 40; r += 0.6) {
        const h = heightAt(cx * r, cz * r);
        if (h < 0.3) { shore = r; break; }
      }
      if (!shore) continue;

      const x = cx * shore, z = cz * shore;
      const h = heightAt(x, z);
      const slope = Math.hypot(heightAt(x + 1.2, z) - heightAt(x - 1.2, z),
                               heightAt(x, z + 1.2) - heightAt(x, z - 1.2)) / 2.4;
      const count = slope > 0.35 ? 3 : 1;
      for (let k = 0; k < count; k++) {
        const s = 0.9 + rnd() * 1.9;
        batchAdd(new THREE.DodecahedronGeometry(s, 0), rnd() > 0.5 ? cliffMat : cliffDark,
          [x + (rnd() - 0.5) * 2.4, h - 0.25 + rnd() * 0.9, z + (rnd() - 0.5) * 2.4],
          [rnd() * 3, rnd() * 3, rnd() * 3],
          [1, 0.7 + rnd() * 0.5, 1]);
      }
    }
  }

  /* ---------- 路径：沿地形铺设的浅色带子 ---------- */
  {
    const pathMat = new THREE.MeshStandardMaterial({
      color: 0xd9cfb4, roughness: 1, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const ribbon = (pts, width) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)));
      const N = 64;
      const pos = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        const p = curve.getPoint(t);
        const tan = curve.getTangent(t);
        const nx = -tan.z, nz = tan.x;
        const len = Math.hypot(nx, nz) || 1;
        const ox = (nx / len) * width / 2, oz = (nz / len) * width / 2;
        pos.push(p.x + ox, heightAt(p.x + ox, p.z + oz) + 0.14, p.z + oz);
        pos.push(p.x - ox, heightAt(p.x - ox, p.z - oz) + 0.14, p.z - oz);
        if (i < N) {
          const a2 = i * 2;
          idx.push(a2, a2 + 1, a2 + 2, a2 + 1, a2 + 3, a2 + 2);
        }
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g2.setIndex(idx);
      g2.computeVertexNormals();
      const m = new THREE.Mesh(g2, pathMat);
      m.receiveShadow = true;
      return m;
    };

    // 沙滩 → 便利店（只走陆地上的一段）
    group.add(ribbon([[-6, 17], [-10, 12], [-13, 8], [-15, 4.5]], 2.0));
    // 便利店 → 高地会馆
    group.add(ribbon([[-14, 1], [-11, -5], [-13.5, -11], [-16.5, -15]], 1.8));
    // 便利店 → 桥 → 旧祠
    group.add(ribbon([[-9, 5], [-2, 7], [5, 7.5], [9.5, 6.5], [13, 4], [16.5, 0], [19.5, -3.5], [21.5, -5.5]], 1.9));
    // 桥 → 码头
    group.add(ribbon([[10, 8], [12, 11], [14, 14]], 1.6));
  }

  /* ---------- 道具：路灯、长椅、花箱、售货机 ---------- */
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0x33403c, roughness: 0.7, metalness: 0.3 });
    const wood = new THREE.MeshStandardMaterial({ color: 0x9d7648, roughness: 0.95 });
    const lampGlow = new THREE.MeshBasicMaterial({ color: 0xffe6bb });

    // 路灯：沿主路和桥头
    [[-13, 7], [-8, 4], [-2, 7], [6, 7.6], [12.5, 3.2], [16, -1]].forEach(([x, z]) => {
      const y = heightAt(x, z);
      addCyl(group, { rt: 0.07, rb: 0.1, h: 2.4, color: 0x33403c, pos: [x, y + 1.2, z], seg: 8, outline: 0.008 });
      addBox(group, { w: 0.34, h: 0.1, d: 0.34, color: 0x33403c, pos: [x, y + 2.45, z], outline: 0.006 });
      const glow = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.26), lampGlow);
      glow.position.set(x, y + 2.35, z);
      group.add(glow);
    });

    // 长椅：巷口与观景点
    [[-11, 9, 0.5], [-4, 6, -0.3], [14, 1, 0.9]].forEach(([x, z, rot]) => {
      const y = heightAt(x, z);
      const g2 = new THREE.Group();
      g2.position.set(x, y, z);
      g2.rotation.y = rot;
      addBox(g2, { w: 1.5, h: 0.09, d: 0.48, color: 0x9d7648, pos: [0, 0.44, 0], rounded: 0.02, outline: 0.006 });
      addBox(g2, { w: 1.5, h: 0.42, d: 0.08, color: 0x9d7648, pos: [0, 0.66, 0.2], rounded: 0.02, outline: 0.006 });
      for (const dx of [-0.6, 0.6]) {
        addBox(g2, { w: 0.08, h: 0.42, d: 0.42, color: 0x33403c, pos: [dx, 0.21, 0], outline: 0.005 });
      }
      group.add(g2);
    });

    // 花箱
    [[-9.5, 2.5], [-1.5, 3.5], [8, 4.5]].forEach(([x, z]) => {
      const y = heightAt(x, z);
      addBox(group, { w: 1.3, h: 0.34, d: 0.6, color: 0xd7d0be, pos: [x, y + 0.17, z], rounded: 0.03, outline: 0.006 });
      addBox(group, { w: 1.1, h: 0.14, d: 0.44, color: 0x6f9550, pos: [x, y + 0.38, z], cast: false });
      for (let k = 0; k < 3; k++) {
        addBox(group, { w: 0.16, h: 0.2, d: 0.16, color: k % 2 ? 0xe8a07a : 0xf0d68a, pos: [x - 0.4 + k * 0.4, y + 0.5, z], cast: false, outline: 0.004 });
      }
    });

    // 自动售货机（便利店门口）
    {
      const x = -13.2, z = 6.2;
      const y = heightAt(x, z);
      addBox(group, { w: 0.9, h: 1.7, d: 0.7, color: 0xe8e4d6, pos: [x, y + 0.85, z], rounded: 0.03, outline: 0.01 });
      addBox(group, { w: 0.72, h: 1.1, d: 0.06, color: 0x2f6f78, pos: [x, y + 1.05, z - 0.38], cast: false, outline: 0.006 });
      addBox(group, { w: 0.72, h: 0.16, d: 0.08, color: 0xf5d18a, pos: [x, y + 1.5, z - 0.4], cast: false });
    }
  }

  flushBatches();

  group.userData.update = () => {};
  return {
    group,
    update: (t) => {
      if (shimmer) {
        shimmer.material.map.offset.x = (t * 0.008) % 1;
        shimmer.material.map.offset.y = (t * 0.0045) % 1;
      }
      // 风：树冠按各自的相位轻摆，减少动态偏好时不动
      if (!reduced) {
        for (let i = 0; i < sway.length; i++) {
          const s = sway[i];
          const w = Math.sin(t * 1.1 + s.phase) + 0.4 * Math.sin(t * 2.3 + s.phase * 1.7);
          s.obj.position.x = s.base.x + w * s.amp;
          s.obj.position.z = s.base.z + w * s.amp * 0.6;
        }
      }
    },
  };
}
