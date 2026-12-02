
import * as THREE from 'three';
import { addCyl } from './core.js';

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
  hall:     { x: -17,   y: heightAt(-17, -16) + 0.02, z: -16, rotY: 0.2 },
  clinic:   { x: -2,    y: heightAt(-2, -11) + 0.02,  z: -11, rotY: -0.2 },
  tax:      { x: 14,    y: heightAt(14, 13) + 0.02,   z: 13,  rotY: 0.55 },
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
    if (h < -0.25) c = cSeabed.clone();      // 水下部分压成海底色，别透出方形网格
    else if (h < 0.05) c = cSandWet.clone();
    else if (h < 0.55) c = cSandDry.clone();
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

  /* ---------- 海 ---------- */
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(340, 96),
    new THREE.MeshStandardMaterial({
      color: 0x2f8098, roughness: 0.14, metalness: 0.4,
    })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.05;
  sea.userData.noFit = true;
  sea.name = 'ocean';
  group.add(sea);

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
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.16 + rnd() * 0.16, hh, 5), tuftMat);
    t.position.set(x, h + hh / 2 - 0.02, z);
    t.rotation.y = rnd() * 3;
    t.castShadow = true;
    group.add(t);
  }

  const leafA = new THREE.MeshStandardMaterial({ color: 0x5e8f4e, roughness: 1, flatShading: true });
  const leafB = new THREE.MeshStandardMaterial({ color: 0x6f9c58, roughness: 1, flatShading: true });
  [[-19, -9], [-8, -16], [1, -6], [-13, 9], [12, -12], [19, 4], [-4, 14]].forEach(([x, z], i) => {
    const y = heightAt(x, z);
    const s = 0.9 + (i % 3) * 0.25;
    const trunk = addCyl(group, { rt: 0.14 * s, rb: 0.2 * s, h: 1.4 * s, color: 0x6b5236, pos: [x, y + 0.7 * s, z], seg: 8, outline: 0.01 });
    trunk.castShadow = true;
    for (let k = 0; k < 3; k++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85 * s - k * 0.1, 0), k % 2 ? leafB : leafA);
      crown.position.set(x + (k - 1) * 0.4 * s, y + 1.35 * s + k * 0.26, z + (k - 1) * 0.18);
      crown.castShadow = true;
      group.add(crown);
    }
  });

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

  group.userData.update = () => {};
  return { group, update: () => {} };
}
