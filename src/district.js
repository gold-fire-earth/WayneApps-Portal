
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, addBox, addCyl, addSphere, addTexturedPlane, signTexture, toon, basic } from './core.js';
import { ANCHORS } from './terrain.js';

/* ---------------------------------------------------------------- *
 *  晚潮岛 · 建筑与地标
 *
 *  只认 terrain.js 导出的 ANCHORS，不自己猜高度。
 *  每个可选中对象都挂 userData.place，与 data/portal.js 的 placeId 对齐。
 * ---------------------------------------------------------------- */

const GLASS = () => new THREE.MeshPhysicalMaterial({
  color: 0xbfe0e6, roughness: 0.08, metalness: 0, transparent: true,
  opacity: 0.42, transmission: 0.35, thickness: 0.2, envMapIntensity: 1.1,
});

function tag(group, place) {
  group.traverse((o) => { if (o.isMesh) o.userData.place = place; });
  return group;
}

/* 把一栋楼里同材质的零件合成一个 mesh：
 * 拾取靠 userData.place，合并后仍挂在这栋楼的所有 mesh 上，行为不变。
 * 透明材质（玻璃、雨棚光带）保持独立，合并会破坏排序。 */
const _inv = new THREE.Matrix4();
function compact(group) {
  group.updateMatrixWorld(true);
  _inv.copy(group.matrixWorld).invert();

  const buckets = new Map();
  const drop = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    const mat = o.material;
    if (Array.isArray(mat) || (mat && mat.transparent)) return;   // 透明件跳过
    if (mat && mat.map) return;                                   // 贴图件跳过：合并会删掉 UV
    if (!buckets.has(mat.uuid)) buckets.set(mat.uuid, { mat, geos: [] });
    const geo = o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(_inv).toNonIndexed();
    geo.deleteAttribute('uv');
    buckets.get(mat.uuid).geos.push(geo);
    drop.push(o);
  });
  if (!drop.length) return group;

  drop.forEach((o) => { if (o.parent) o.parent.remove(o); });
  buckets.forEach(({ mat, geos }) => {
    const merged = mergeGeometries(geos, false);
    if (!merged) return;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    geos.forEach((g2) => g2.dispose());
  });
  return group;
}

/* 现代体量：白墙 + 玻璃 + 木格栅 + 平屋顶 */
function modernBuilding(spec) {
  const { w = 4, h = 3, d = 3.4, body = 0xf3efe4, roof = 0xd9d3c4, wood = 0xb2895c } = spec;
  const g = new THREE.Group();
  addBox(g, { w, h, d, color: body, pos: [0, h / 2, 0], rounded: 0.05, outline: 0.014 });
  addBox(g, { w: w + 0.5, h: 0.22, d: d + 0.5, color: roof, pos: [0, h + 0.11, 0], rounded: 0.03, outline: 0.01 });

  // 屋面：女儿墙 + 瓦楞/接缝 + 滴水檐口
  {
    const rw = w + 0.5, rd = d + 0.5, ry = h + 0.22;
    const parapet = 0xcfc8b6;
    // 女儿墙（四周矮墙）
    addBox(g, { w: rw, h: 0.26, d: 0.14, color: parapet, pos: [0, ry + 0.1, -rd / 2 + 0.07], cast: false, outline: 0.006 });
    addBox(g, { w: rw, h: 0.26, d: 0.14, color: parapet, pos: [0, ry + 0.1, rd / 2 - 0.07], cast: false, outline: 0.006 });
    addBox(g, { w: 0.14, h: 0.26, d: rd, color: parapet, pos: [-rw / 2 + 0.07, ry + 0.1, 0], cast: false, outline: 0.006 });
    addBox(g, { w: 0.14, h: 0.26, d: rd, color: parapet, pos: [rw / 2 - 0.07, ry + 0.1, 0], cast: false, outline: 0.006 });
    // 屋面接缝：深色细线，沿进深方向排开
    for (let i = 0; i < 7; i++) {
      addBox(g, {
        w: 0.045, h: 0.03, d: rd - 0.5, color: 0xb4ad9c,
        pos: [-rw * 0.4 + i * (rw * 0.8 / 6), ry + 0.03, 0], cast: false,
      });
    }
    // 滴水檐：比屋面板再出一小圈的薄边
    addBox(g, { w: rw + 0.16, h: 0.05, d: rd + 0.16, color: 0xa8a08e, pos: [0, h + 0.02, 0], cast: false });
  }
  // 正面玻璃与门
  addBox(g, { w: w * 0.72, h: h * 0.52, d: 0.06, mat: GLASS(), pos: [0, h * 0.42, -d / 2 - 0.03], cast: false, outline: 0.006 });
  addBox(g, { w: 1.0, h: h * 0.62, d: 0.07, color: 0x3d4f5e, pos: [0, h * 0.31, -d / 2 - 0.05], outline: 0.006 });
  // 木格栅
  for (let i = 0; i < 6; i++) {
    addBox(g, { w: 0.08, h: h * 0.9, d: 0.06, color: wood, pos: [-w * 0.42 + i * (w * 0.84 / 5), h * 0.48, -d / 2 - 0.08], cast: false, outline: 0.004 });
  }
  // 暖窗光带：让房子看起来有人用，而不是白盒子
  const warm = new THREE.MeshBasicMaterial({ color: 0xffe2b0 });
  // 正面：四扇透出暖光的窗，而不是一整条光带
  for (let i = 0; i < 4; i++) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(w * 0.14, h * 0.34, 0.04), warm);
    pane.position.set(-w * 0.27 + i * (w * 0.18), h * 0.42, -d / 2 - 0.05);
    g.add(pane);
  }
  for (const side of [-1, 1]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h * 0.22, 0.04), warm);
    band.position.set(side * (w * 0.28), h * 0.5, side * (d / 2 + 0.03));
    g.add(band);
  }
  for (const side of [-1, 1]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.04, h * 0.2, d * 0.34), warm);
    band.position.set(side * (w / 2 + 0.03), h * 0.5, 0);
    g.add(band);
  }

  /* ---- 室内暗示：玻璃后面有台面和背墙，不是空壳 ---- */
  {
    const inner = 0xf0e6d2;
    addBox(g, { w: w * 0.86, h: h * 0.52, d: 0.08, color: 0x6c6558, pos: [0, h * 0.42, -d / 2 + 0.55], cast: false });
    addBox(g, { w: w * 0.62, h: 0.12, d: 0.5, color: inner, pos: [0, 0.98, -d / 2 + 0.72], cast: false, outline: 0.004 });
    addBox(g, { w: w * 0.62, h: 0.5, d: 0.12, color: 0x9c9384, pos: [0, 0.7, -d / 2 + 0.95], cast: false, outline: 0.004 });
    // 天花吊灯的一点暖光
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.5, 0.06, 0.3), new THREE.MeshBasicMaterial({ color: 0xffe9c4 }));
    lamp.position.set(0, h * 0.62, -d / 2 + 0.7);
    g.add(lamp);
  }

  /* ---- 细节：窗框、门斗、台阶、檐口、屋顶设备 ---- */
  const frame = 0xe7e1d2;
  const dark = 0x5c5750;

  // 窗框（正面玻璃四周）
  const gw = w * 0.72, gh = h * 0.52, gy = h * 0.42, gz = -d / 2 - 0.04;
  addBox(g, { w: gw + 0.16, h: 0.1, d: 0.08, color: frame, pos: [0, gy + gh / 2 + 0.05, gz], cast: false });
  addBox(g, { w: gw + 0.16, h: 0.1, d: 0.08, color: frame, pos: [0, gy - gh / 2 - 0.05, gz], cast: false });
  for (let i = 0; i <= 3; i++) {
    addBox(g, { w: 0.07, h: gh, d: 0.08, color: frame, pos: [-gw / 2 + i * (gw / 3), gy, gz], cast: false });
  }
  // 横向窗档：把玻璃分成上下两排，立面才有层次
  addBox(g, { w: gw + 0.1, h: 0.07, d: 0.08, color: frame, pos: [0, gy, gz], cast: false });
  // 玻璃分格里的竖向细分（每格再切一刀）
  for (let i = 0; i < 3; i++) {
    addBox(g, { w: 0.035, h: gh - 0.1, d: 0.07, color: 0xcfc8b6,
      pos: [-gw / 2 + (i + 0.5) * (gw / 3), gy, gz - 0.005], cast: false });
  }

  // 入口门斗：挑板 + 两根柱子
  addBox(g, { w: 1.9, h: 0.12, d: 1.15, color: frame, pos: [0, h * 0.62, -d / 2 - 0.6], outline: 0.008 });
  for (const dx of [-0.8, 0.8]) {
    addBox(g, { w: 0.09, h: h * 0.62, d: 0.09, color: dark, pos: [dx, h * 0.31, -d / 2 - 1.08], outline: 0.005 });
  }
  // 三级台阶
  for (let i = 0; i < 3; i++) {
    addBox(g, {
      w: 1.7 - i * 0.12, h: 0.12, d: 0.34, color: 0xcfc8b6,
      pos: [0, 0.06 + i * 0.11, -d / 2 - 0.28 - (2 - i) * 0.3], rounded: 0.02, outline: 0.005,
    });
  }

  // 门本体 + 门楣 + 门槛 + 门牌：门不再是贴在墙上的洞
  addBox(g, { w: 1.05, h: 2.05, d: 0.08, color: 0x3d4f5e, pos: [0, 1.12, -d / 2 - 0.05], outline: 0.006 });
  addBox(g, { w: 0.09, h: 0.5, d: 0.05, color: 0xe8dcc0, pos: [0.28, 1.15, -d / 2 - 0.11], cast: false });
  addBox(g, { w: 1.3, h: 0.12, d: 0.14, color: frame, pos: [0, 2.2, -d / 2 - 0.06], outline: 0.005 });
  addBox(g, { w: 1.2, h: 0.07, d: 0.18, color: 0xbfb8a6, pos: [0, 0.07, -d / 2 - 0.1], cast: false });
  addBox(g, { w: 0.28, h: 0.18, d: 0.03, color: 0xf2ede0, pos: [-0.72, 1.85, -d / 2 - 0.045], cast: false, outline: 0.004 });

  // 檐口：一圈略深的收边
  addBox(g, { w: w + 0.56, h: 0.07, d: d + 0.56, color: dark, pos: [0, h + 0.03, 0], cast: false });

  // 屋顶设备：空调外机 + 检修口
  addBox(g, { w: 0.8, h: 0.42, d: 0.6, color: 0xb9b3a4, pos: [w * 0.22, h + 0.32, d * 0.12], outline: 0.006 });
  addBox(g, { w: 0.5, h: 0.18, d: 0.5, color: 0xc9c3b3, pos: [-w * 0.2, h + 0.2, -d * 0.15], outline: 0.005 });

  // 背面服务面：后门、落水管、壁挂空调，绕到背后也不空
  addBox(g, { w: 0.9, h: 1.9, d: 0.08, color: 0x4a5560, pos: [w * 0.22, 1.0, d / 2 + 0.04], cast: false, outline: 0.005 });
  addBox(g, { w: 1.0, h: 0.1, d: 0.12, color: frame, pos: [w * 0.22, 2.0, d / 2 + 0.06], cast: false });
  for (const dx of [-w * 0.36, w * 0.42]) {
    addCyl(g, { rt: 0.055, rb: 0.055, h: h * 0.92, color: 0xb8b2a2, pos: [dx, h * 0.46, d / 2 + 0.07], seg: 6, cast: false, outline: 0.004 });
  }
  addBox(g, { w: 0.62, h: 0.42, d: 0.24, color: 0xc6c0b0, pos: [-w * 0.18, h * 0.62, d / 2 + 0.14], outline: 0.005 });

  // 侧墙小窗
  for (const side of [-1, 1]) {
    addBox(g, { w: 0.06, h: 0.7, d: 0.9, color: 0x9fb6c4, pos: [side * (w / 2 + 0.03), h * 0.45, d * 0.12], cast: false, outline: 0.005 });
  }

  // 门口花池
  addBox(g, { w: 1.2, h: 0.3, d: 0.5, color: 0xd7d0be, pos: [w * 0.42, 0.15, -d / 2 - 0.5], rounded: 0.03, outline: 0.006 });
  addBox(g, { w: 1.0, h: 0.12, d: 0.36, color: 0x6f9550, pos: [w * 0.42, 0.34, -d / 2 - 0.5], cast: false });

  // 墙裙：底部一圈略深的踢脚，别让墙脚直接扎进地里
  addBox(g, { w: w + 0.08, h: 0.36, d: d + 0.08, color: 0xc8c1ae, pos: [0, 0.18, 0], cast: false, outline: 0.006 });

  // 雨棚：玻璃上方一条出挑的布篷
  addBox(g, {
    w: w * 0.76, h: 0.1, d: 1.0, color: 0xd8cdb8,
    pos: [0, h * 0.72, -d / 2 - 0.5], rot: [0.24, 0, 0], rounded: 0.02, outline: 0.008,
  });
  addBox(g, { w: w * 0.76, h: 0.05, d: 0.05, color: 0x8a8272, pos: [0, h * 0.72 - 0.13, -d / 2 - 0.95], cast: false });

  // 独立店招：从墙上挑出来的一块小匾 + 两根斜撑
  if (spec.label) {
    const tex = signTexture({
      width: 620, height: 170, bg: '#f3efe2', fg: '#39463f', accent: '#c98a63',
      title: spec.label, subtitle: spec.sub || '', titleSize: 74, subtitleSize: 22, variant: 'plain',
    });
    addBox(g, { w: w * 0.5, h: 0.46, d: 0.1, color: 0x39463f, pos: [w * 0.3, h * 0.86, -d / 2 - 0.55], outline: 0.008 });
    addTexturedPlane(g, {
      w: w * 0.46, h: 0.4, tex,
      pos: [w * 0.3, h * 0.86, -d / 2 - 0.61], rot: [0, Math.PI, 0],
    });
    for (const dx of [-0.5, 0.5]) {
      addBox(g, { w: 0.05, h: 0.05, d: 0.55, color: 0x8a8272, pos: [w * 0.3 + dx * w * 0.22, h * 0.86, -d / 2 - 0.28], cast: false });
    }
  }

  return g;
}

export function createDistrict() {
  const group = new THREE.Group();
  group.name = 'district';
  const places = [];

  /* ---------------- 税务事务所（港湾） ---------------- */
  {
    const a = ANCHORS.tax;
    const g = modernBuilding({ w: 4.4, h: 3.0, d: 3.4, body: 0xf6f2e7, roof: 0xded8c9 });
    g.position.set(a.x, a.y, a.z);
    g.rotation.y = a.rotY;
    g.scale.setScalar(1.55);
    const tex = signTexture({ width: 700, height: 170, bg: '#f6f2e7', fg: '#3a4a44',
      title: '税务事务所', subtitle: 'TAX OFFICE', titleSize: 76, subtitleSize: 24, variant: 'plain' });
    addTexturedPlane(g, { w: 2.4, h: 0.58, tex, pos: [0, 2.35, -1.78], rot: [0, Math.PI, 0] });
    const place = { id: 'tax', title: '税务事务所', sub: 'TAX OFFICE' };
    compact(g);
    tag(g, place);
    group.add(g);
    places.push(place);
  }

  /* ---------------- 诊所（台地） ---------------- */
  {
    const a = ANCHORS.clinic;
    const g = modernBuilding({ w: 3.6, h: 2.8, d: 3.0, body: 0xf2f4ee, roof: 0xd5d9cd, wood: 0x9fb6a8, label: '诊所', sub: 'CLINIC' });
    g.position.set(a.x, a.y, a.z);
    g.rotation.y = a.rotY;
    g.scale.setScalar(1.4);
    addBox(g, { w: 0.5, h: 0.14, d: 0.06, color: 0x4e8f6a, pos: [0.9, 2.05, -1.55], cast: false });
    addBox(g, { w: 0.14, h: 0.5, d: 0.06, color: 0x4e8f6a, pos: [0.9, 2.05, -1.55], cast: false });
    const place = { id: 'clinic', title: '诊所', sub: 'CLINIC' };
    compact(g);
    tag(g, place);
    group.add(g);
    places.push(place);
  }

  /* ---------------- 公共会馆（高地） ---------------- */
  {
    const a = ANCHORS.hall;
    const g = modernBuilding({ w: 6.4, h: 3.6, d: 4.6, body: 0xf0e9d8, roof: 0x6f7d6a, wood: 0x9c7448, label: '公共会馆', sub: 'COMMUNITY HALL' });
    g.position.set(a.x, a.y, a.z);
    g.rotation.y = a.rotY;
    g.scale.setScalar(1.5);
    // 更宽的木格栅檐
    addBox(g, { w: 7.4, h: 0.18, d: 5.6, color: 0x7d6a4e, pos: [0, 3.62, 0], outline: 0.01 });
    const place = { id: 'hall', title: '公共会馆', sub: 'HALL' };
    compact(g);
    tag(g, place);
    group.add(g);
    places.push(place);
  }

  /* ---------------- 海岬旧祠（古迹组） ---------------- */
  {
    const a = ANCHORS.shrine;
    const g = new THREE.Group();
    g.position.set(a.x, a.y, a.z);
    g.rotation.y = a.rotY;
    g.scale.setScalar(1.25);

    // 石台基
    addCyl(g, { rt: 3.4, rb: 3.8, h: 0.5, color: 0xb9b2a2, pos: [0, 0.25, 0], seg: 10, outline: 0.02 });
    // 祠身
    addBox(g, { w: 3.0, h: 2.2, d: 2.4, color: 0x8d6f4f, pos: [0, 1.6, 0], rounded: 0.03, outline: 0.016 });
    addBox(g, { w: 1.4, h: 1.6, d: 0.08, color: 0x4a3a2a, pos: [0, 1.4, -1.22], outline: 0.008 });
    // 双重屋檐（风化木瓦）
    addBox(g, { w: 3.9, h: 0.18, d: 3.3, color: 0x4b463c, pos: [0, 2.78, 0], outline: 0.012 });
    addBox(g, { w: 3.2, h: 0.16, d: 2.7, color: 0x555045, pos: [0, 3.12, 0], outline: 0.01 });
    addBox(g, { w: 1.6, h: 0.5, d: 1.3, color: 0x4b463c, pos: [0, 3.42, 0], outline: 0.01 });
    // 石灯
    addCyl(g, { rt: 0.16, rb: 0.22, h: 1.0, color: 0xb3ab99, pos: [2.6, 1.0, -1.2], seg: 6, outline: 0.008 });
    addBox(g, { w: 0.6, h: 0.5, d: 0.6, color: 0xb3ab99, pos: [2.6, 1.65, -1.2], outline: 0.008 });

    // 风化：柱身深色水痕、檐下阴影、歪一点点的瓦
    const weathered = 0x6b5a44;
    for (const dx of [-1.35, 1.35]) {
      addBox(g, { w: 0.18, h: 1.9, d: 0.05, color: weathered, pos: [dx, 1.6, -1.21], cast: false, outline: 0.004 });
    }
    addBox(g, { w: 2.6, h: 0.12, d: 0.06, color: 0x3f3a31, pos: [0, 2.5, -1.22], cast: false });
    // 瓦面微微歪斜，别像新做的
    g.children.forEach((c) => {
      if (c.position.y > 2.6 && c.position.y < 3.3) c.rotation.z += (Math.random() - 0.5) * 0.03;
    });
    // 散落的旧石
    for (let i = 0; i < 4; i++) {
      const rb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22 + Math.random() * 0.2, 0),
        new THREE.MeshStandardMaterial({ color: 0x9a9384, roughness: 1, flatShading: true }));
      rb.position.set((Math.random() - 0.5) * 5, 0.62, (Math.random() - 0.5) * 5);
      rb.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      rb.castShadow = true;
      g.add(rb);
    }

    // 参道石：从鸟居方向一路铺到祠前
    for (let i = 0; i < 6; i++) {
      addCyl(g, {
        rt: 0.5, rb: 0.56, h: 0.1, color: 0xb9b2a2, seg: 7,
        pos: [-1.1 + i * 0.05, 0.55, 3.6 - i * 0.95], outline: 0.006,
      });
    }
    // 木栅栏：沿参道两侧各三根柱 + 一根横木
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        addCyl(g, {
          rt: 0.09, rb: 0.11, h: 0.95, color: 0x7d6a4e,
          pos: [side * 1.5, 1.0, 3.2 - i * 1.25], seg: 6, outline: 0.006,
        });
      }
      addBox(g, {
        w: 0.07, h: 0.09, d: 2.9, color: 0x8a7554,
        pos: [side * 1.5, 1.32, 1.95], cast: false, outline: 0.004,
      });
    }

    // 石灯一对
    for (const dx of [-2.2, 2.4]) {
      addCyl(g, { rt: 0.16, rb: 0.24, h: 1.1, color: 0xb3ab99, pos: [dx, 0.55, 1.5], seg: 6, outline: 0.008 });
      addBox(g, { w: 0.52, h: 0.42, d: 0.52, color: 0xc0b8a4, pos: [dx, 1.3, 1.5], outline: 0.008 });
      addCyl(g, { rt: 0, rb: 0.42, h: 0.3, seg: 4, color: 0x9a9384, pos: [dx, 1.65, 1.5], rot: [0, Math.PI / 4, 0], outline: 0.006 });
    }
    // 低石栏
    for (let i = 0; i < 7; i++) {
      const a2 = -1.0 + i * 0.34;
      addBox(g, { w: 0.5, h: 0.42, d: 0.24, color: 0xa9a292, pos: [Math.cos(a2) * 3.6, 0.55, Math.sin(a2) * 3.6], outline: 0.006 });
    }
    // 苔藓与碎石
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x5c7d47, roughness: 1 });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(0.5 + Math.random() * 0.6, 8), mossMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((Math.random() - 0.5) * 5, 0.52, (Math.random() - 0.5) * 5);
      g.add(m);
    }

    const place = { id: 'shrine', title: '海岬旧祠', sub: 'MING' };
    compact(g);
    tag(g, place);
    group.add(g);
    places.push(place);

    // 鸟居
    {
      const t = ANCHORS.torii;
      const tg = new THREE.Group();
      tg.position.set(t.x, t.y, t.z);
      tg.rotation.y = t.rotY;
      addCyl(tg, { rt: 0.16, rb: 0.2, h: 3.0, color: 0xa8432f, pos: [-1.3, 1.5, 0], seg: 8, outline: 0.01 });
      addCyl(tg, { rt: 0.16, rb: 0.2, h: 3.0, color: 0xa8432f, pos: [1.3, 1.5, 0], seg: 8, outline: 0.01 });
      addBox(tg, { w: 3.4, h: 0.2, d: 0.28, color: 0xb04a34, pos: [0, 3.05, 0], outline: 0.012 });
      addBox(tg, { w: 2.9, h: 0.16, d: 0.22, color: 0xb04a34, pos: [0, 2.55, 0], outline: 0.01 });
      compact(tg);
      tag(tg, place);
      group.add(tg);
    }

    // 守护石像
    {
      const s = ANCHORS.statue;
      const sg = new THREE.Group();
      sg.position.set(s.x, s.y, s.z);
      sg.rotation.y = s.rotY;
      addBox(sg, { w: 0.9, h: 1.0, d: 0.8, color: 0xa8a08e, pos: [0, 0.5, 0], outline: 0.01 });
      addBox(sg, { w: 0.36, h: 0.4, d: 0.36, color: 0xa8a08e, pos: [-0.2, 1.15, -0.18], outline: 0.008 });
      addBox(sg, { w: 0.36, h: 0.4, d: 0.36, color: 0xa8a08e, pos: [0.2, 1.15, -0.18], outline: 0.008 });
      addBox(sg, { w: 0.7, h: 0.3, d: 0.6, color: 0x9b9384, pos: [0, 1.42, 0], outline: 0.008 });
      compact(sg);
      tag(sg, place);
      group.add(sg);
    }

    // 星盘石台
    {
      const st = ANCHORS.starstone;
      const sg = new THREE.Group();
      sg.position.set(st.x, st.y, st.z);
      sg.rotation.y = st.rotY;
      addCyl(sg, { rt: 1.5, rb: 1.7, h: 0.5, color: 0xa9a292, pos: [0, 0.25, 0], seg: 12, outline: 0.014 });
      const disc = addCyl(sg, { rt: 1.25, rb: 1.25, h: 0.12, color: 0x9a9384, pos: [0, 0.56, 0], seg: 20, outline: 0.01 });
      addCyl(sg, { rt: 1.05, rb: 1.05, h: 0.02, color: 0xd8d2c2, pos: [0, 0.63, 0], seg: 20 });
      compact(sg);
      tag(sg, place);
      group.add(sg);
    }
  }

  /* ---------------- 小桥（跨海汊） ---------------- */
  {
    const a = ANCHORS.bridge;
    const g = new THREE.Group();
    g.position.set(a.x, 2.4, a.z);
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      const y = Math.sin(Math.PI * t) * 1.0;
      addBox(g, { w: 0.42, h: 0.12, d: 4.2, color: 0xb08c5e, pos: [-2.2 + i * 0.44, y, 0], rounded: 0.02, outline: 0.006 });
    }
    for (const dz of [-1.9, 1.9]) {
      for (let i = 0; i <= 4; i++) {
        const x = -2.2 + i * 1.1;
        const y = Math.sin(Math.PI * (i / 4)) * 1.0;
        addBox(g, { w: 0.1, h: 0.9, d: 0.1, color: 0x8d6b46, pos: [x, y + 0.5, dz], outline: 0.005 });
      }
      addBox(g, { w: 4.6, h: 0.09, d: 0.09, color: 0x8d6b46, pos: [0, 1.05, dz], outline: 0.005 });
    }
    group.add(g);
  }

  /* ---------------- 码头与船 ---------------- */
  {
    const a = ANCHORS.dock;
    const g = new THREE.Group();
    g.position.set(a.x, 0.2, a.z);
    g.rotation.y = a.rotY;
    addBox(g, { w: 4.2, h: 0.2, d: 2.6, color: 0xbb9a68, pos: [0, 0.6, 0], rounded: 0.02, outline: 0.01 });
    for (const [dx, dz] of [[-1.8, -1.05], [1.8, -1.05], [-1.8, 1.05], [1.8, 1.05]]) {
      addCyl(g, { rt: 0.12, rb: 0.14, h: 1.6, color: 0x8d6b46, pos: [dx, 0.0, dz], seg: 8, outline: 0.008 });
    }
    // 小船
    addBox(g, { w: 1.3, h: 0.42, d: 3.0, color: 0xf2f0e6, pos: [0.2, 0.35, 2.4], rounded: 0.18, outline: 0.008 });
    addBox(g, { w: 0.9, h: 0.34, d: 1.0, color: 0xe6e2d4, pos: [0.2, 0.6, 2.2], rounded: 0.1, outline: 0.006 });
    group.add(g);
  }

  return { group, places, update: () => {} };
}
