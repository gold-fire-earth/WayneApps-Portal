
import * as THREE from 'three';
import { PALETTE, LAYOUT, addBox, addCyl, addPlane, addTexturedPlane, signTexture } from './core.js';

/* ---------------------------------------------------------------- *
 *  新街区（?grow=1）
 *
 *  构图原则：相机在岛的南侧，所以新建筑要「面朝观众」。
 *  于是南岸做成一条临街/临海的商铺带：店面朝南（+z），
 *  门面贴着板子前沿，顾客广场在它与旧街区之间。
 *
 *  旧街区被整体向西北挪了 GROW，占 world [-H, 11-GROW] 的方形。
 *  这里的一切都是绝对世界坐标，挂在 scene 上（不跟随位移）。
 * ---------------------------------------------------------------- */

const OLD_HALF = 11;

export function createShops({ grow = 6 } = {}) {
  const group = new THREE.Group();
  group.name = 'shops';

  const H = OLD_HALF + grow;        // 板边
  const ROAD_Z0 = 4.95 - grow;
  const ROAD_Z1 = 10.8 - grow;
  const MID_Z = (ROAD_Z0 + ROAD_Z1) / 2;
  const PLAZA_Z0 = ROAD_Z1 + 1.8;   // 广场起点
  const FRONT_Z = H - 1.2;          // 店面门脸
  const BODY_D = 4.2;

  /* ================= 路面：东段延伸 ================= */
  addPlane(group, {
    w: H - (OLD_HALF - grow) + 0.4, h: ROAD_Z1 - ROAD_Z0, color: PALETTE.asphalt,
    pos: [(H + OLD_HALF - grow) / 2 + 0.2, 0.012, MID_Z], name: 'road-east'
  });
  for (let x = OLD_HALF - grow + 0.6; x < H - 0.8; x += 2.3) {
    addBox(group, { w: 1.1, h: 0.012, d: 0.16, color: PALETTE.lineWhite, pos: [x, 0.028, MID_Z], cast: false });
  }
  for (const cx of [OLD_HALF - grow + 3.0]) {
    for (let i = 0; i < 6; i++) {
      addBox(group, {
        w: 0.52, h: 0.012, d: ROAD_Z1 - ROAD_Z0 - 0.6, color: PALETTE.lineWhite,
        pos: [cx + i * 0.85, 0.03, MID_Z], cast: false
      });
    }
  }

  /* ================= 广场：整条南岸 ================= */
  const plazaW = H + 5.2;
  const plazaD = H - 1.2 - PLAZA_Z0;
  addBox(group, {
    w: plazaW, h: 0.14, d: plazaD, color: PALETTE.concreteHi,
    pos: [5.2 - plazaW / 2, 0.07, PLAZA_Z0 + plazaD / 2], receive: true, outline: 0.008, name: 'plaza'
  });
  // 广场铺装分格
  for (let i = 0; i < 7; i++) {
    addBox(group, {
      w: 0.06, h: 0.15, d: plazaD, color: 0xbdb8a6,
      pos: [-12 + i * 4, 0.075, PLAZA_Z0 + plazaD / 2], cast: false
    });
  }
  // 路缘
  addBox(group, {
    w: plazaW, h: 0.2, d: 0.24, color: PALETTE.concreteHi,
    pos: [0, 0.1, PLAZA_Z0 - 0.12], receive: true, outline: 0.006
  });

  /* ================= 南岸商铺：面朝观众 ================= */
  const places = [];
  const mount = (spec, meta) => {
    const wrap = placeShop(spec);
    wrap.traverse((o) => { if (o.isMesh) o.userData.place = meta; });
    group.add(wrap);
    places.push(meta);
    return wrap;
  };

  const ROW = [
    { id: 'tax',    x: 6.4,  h: 3.4, roofType: 'flat', style: 'portico', title: '税务所', sub: 'TAX OFFICE', note: '发票盒',
      url: '//fapiaohe.wayne-apps.online', live: true,
      body: 0xf5ead2, roof: 0xc9c3ae, awning: PALETTE.coral, bg: '#f8f1df', fg: '#26324c' },
    { id: 'clinic', x: 11.0, h: 4.6, roofType: 'flat', style: 'balcony', title: '诊所',   sub: 'CLINIC', note: 'Health Tracker',
      body: 0xeef1e6, roof: 0xb9bdad, awning: PALETTE.teal, bg: '#f2f7f0', fg: '#2b4a44' },
    { id: 'tea',    x: 15.0, h: 3.0, roofType: 'flat', style: 'awning-deep', title: '茶馆',   sub: 'TEA HOUSE', note: 'AiCoding4Why',
      body: 0xefe9db, roof: 0xc8c2ad, awning: 0xa8c4b0, bg: '#f4f6ef', fg: '#33463c' }
  ];
  ROW.forEach(s => mount({ ...s, w: 3.9, d: BODY_D, frontZ: FRONT_Z, face: 's' }, s));

  // 东侧竖排：面向广场，朝西
  const EAST = [
    { id: 'hall', z: 7.0,  h: 4.2, roofType: 'flat', style: 'gable-hall', title: '公会堂', sub: 'COMMUNITY', note: 'QislandPlus',
      body: 0xf3e7d8, roof: 0xbfae95, awning: PALETTE.butter, bg: '#fbf3e4', fg: '#4a3a26' },
    { id: 'bath', z: 12.0, h: 3.6, roofType: 'flat', style: 'pylon', title: '澡堂',  sub: 'BATH', note: 'ming',
      body: 0xf6ece2, roof: 0xcdbba6, awning: 0xd8b48c, bg: '#faf0e2', fg: '#4a3a2c' }
  ];
  EAST.forEach(s => mount({ ...s, w: 4.2, d: BODY_D, x: 12.6, z: s.z, face: 'w' }, s));

  /* ================= 广场上的树、灯、长椅 ================= */
  const plazaMid = PLAZA_Z0 + plazaD / 2;
  for (let i = 0; i < 7; i++) {
    const x = -13.2 + i * 4.4;
    addCyl(group, { rt: 0.1, rb: 0.14, h: 1.05, color: PALETTE.woodDeep, pos: [x, 0.52, plazaMid], seg: 8, outline: 0.008 });
    addCyl(group, { rt: 0, rb: 0.72, h: 1.9, color: i % 2 ? PALETTE.green : PALETTE.greenDeep, pos: [x, 2.05, plazaMid], seg: 8, outline: 0.014 });
  }
  // 长椅
  for (let i = 0; i < 4; i++) {
    const x = -8.8 + i * 5.6;
    addBox(group, { w: 1.9, h: 0.1, d: 0.5, color: PALETTE.wood, pos: [x, 0.46, plazaMid + 1.5], rounded: 0.03, outline: 0.008 });
    addBox(group, { w: 1.9, h: 0.5, d: 0.1, color: PALETTE.wood, pos: [x, 0.72, plazaMid + 1.75], rounded: 0.03, outline: 0.008 });
    for (const dx of [-0.7, 0.7]) {
      addBox(group, { w: 0.1, h: 0.44, d: 0.44, color: PALETTE.ink, pos: [x + dx, 0.22, plazaMid + 1.6], outline: 0.006 });
    }
  }
  // 花池（沿广场中线交替布置）
  for (let i = 0; i < 6; i++) {
    const x = -14.4 + i * 4.0;
    addBox(group, {
      w: 1.5, h: 0.42, d: 1.5, color: PALETTE.concreteHi,
      pos: [x, 0.21, plazaMid + 1.9], rounded: 0.04, outline: 0.01
    });
    addBox(group, { w: 1.24, h: 0.12, d: 1.24, color: 0x6d8a63, pos: [x, 0.46, plazaMid + 1.9], cast: false });
    for (const [dx, dz] of [[-0.34, -0.3], [0.3, -0.34], [0, 0.34]]) {
      addCyl(group, { rt: 0, rb: 0.2, h: 0.34, color: i % 2 ? PALETTE.pink : PALETTE.yellow, pos: [x + dx, 0.62, plazaMid + 1.9 + dz], seg: 6, outline: 0.006 });
    }
  }

  // 报刊亭
  const kx = -3.2, kz = plazaMid - 1.6;
  addBox(group, { w: 2.0, h: 2.1, d: 1.5, color: 0xe9dcc4, pos: [kx, 1.05, kz], rounded: 0.04, outline: 0.014 });
  addBox(group, { w: 2.3, h: 0.12, d: 1.8, color: PALETTE.teal, pos: [kx, 2.16, kz], rounded: 0.03, outline: 0.01 });
  addBox(group, { w: 1.5, h: 0.7, d: 0.08, color: 0x3d4f5e, pos: [kx, 1.35, kz - 0.78], outline: 0.008 });
  addBox(group, { w: 1.7, h: 0.1, d: 0.4, color: PALETTE.wood, pos: [kx, 1.02, kz - 0.95], rounded: 0.02 });

  // 两张摊位（伞 + 台面）
  [[6.0, plazaMid + 0.6], [11.5, plazaMid + 0.6]].forEach(([sx, sz], i) => {
    addCyl(group, { rt: 0.05, rb: 0.05, h: 2.2, color: PALETTE.woodDeep, pos: [sx, 1.1, sz], seg: 6, outline: 0.006 });
    addCyl(group, { rt: 0, rb: 1.15, h: 0.5, seg: 8, color: i ? PALETTE.coralSoft : PALETTE.butter, pos: [sx, 2.35, sz], outline: 0.012 });
    addBox(group, { w: 1.5, h: 0.12, d: 0.85, color: PALETTE.wood, pos: [sx, 0.92, sz], rounded: 0.02, outline: 0.008 });
    addBox(group, { w: 0.12, h: 0.86, d: 0.12, color: PALETTE.woodDeep, pos: [sx - 0.6, 0.45, sz], outline: 0.006 });
    addBox(group, { w: 0.12, h: 0.86, d: 0.12, color: PALETTE.woodDeep, pos: [sx + 0.6, 0.45, sz], outline: 0.006 });
  });

  // 护柱
  for (let i = 0; i < 9; i++) {
    addCyl(group, {
      rt: 0.07, rb: 0.09, h: 0.62, color: PALETTE.ink,
      pos: [-15.2 + i * 3.8, 0.31, PLAZA_Z0 + 0.35], seg: 8, outline: 0.006
    });
  }

  // 广场灯
  for (let i = 0; i < 4; i++) {
    const x = -10.6 + i * 7.0;
    addCyl(group, { rt: 0.07, rb: 0.1, h: 3.4, color: PALETTE.ink, pos: [x, 1.7, PLAZA_Z0 + 0.9], seg: 8, outline: 0.01 });
    addBox(group, { w: 0.42, h: 0.16, d: 0.42, color: PALETTE.warmLight, pos: [x, 3.5, PLAZA_Z0 + 0.9], cast: false });
  }

  /* ================= 电线杆 + 电线（沿广场北缘） ================= */
  const poleZ = PLAZA_Z0 - 0.9;
  const poleX = [];
  for (let x = -H + 1.5; x < H - 1.0; x += 4.9) poleX.push(x);
  poleX.forEach((x) => {
    addCyl(group, { rt: 0.11, rb: 0.15, h: 6.2, color: PALETTE.wood, pos: [x, 3.1, poleZ], seg: 10, outline: 0.012 });
    addBox(group, { w: 1.5, h: 0.08, d: 0.1, color: PALETTE.woodDeep, pos: [x, 5.6, poleZ], outline: 0.008 });
    addBox(group, { w: 0.9, h: 0.07, d: 0.09, color: PALETTE.woodDeep, pos: [x, 5.0, poleZ], outline: 0.006 });
    addCyl(group, { rt: 0.2, rb: 0.2, h: 0.6, color: 0x9aa3ae, pos: [x + 0.32, 4.5, poleZ], seg: 10, outline: 0.01 });
  });
  const wireMat = new THREE.LineBasicMaterial({ color: 0x2b3344, transparent: true, opacity: 0.85 });
  for (let p = 0; p < poleX.length - 1; p++) {
    for (const [dy, sag] of [[5.55, 0.55], [4.95, 0.45], [4.35, 0.38]]) {
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const t = i / 12;
        const x = poleX[p] + (poleX[p + 1] - poleX[p]) * t;
        const y = dy - Math.sin(Math.PI * t) * sag;
        pts.push(new THREE.Vector3(x, y, poleZ + (t - 0.5) * 0.3));
      }
      group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }
  }

  /* ================= 施工围挡（下一个作品） ================= */
  const siteX = H - 3.6, siteZ = plazaMid + 0.4;
  addBox(group, { w: 4.6, h: 1.5, d: 0.16, color: 0xd8cbb0, pos: [siteX, 0.78, siteZ], rounded: 0.03, outline: 0.012 });
  const siteTex = signTexture({
    width: 800, height: 300, bg: '#e8dcc2', fg: '#4a4335', accent: '#d2a25f',
    title: '施工中', subtitle: 'COMING SOON', titleSize: 96, subtitleSize: 32, variant: 'plain'
  });
  addTexturedPlane(group, { w: 3.6, h: 1.35, tex: siteTex, pos: [siteX, 0.8, siteZ + 0.1] });

  return { group, update: () => {}, places };
}

/* ---------------- 把店面摆到世界坐标，并转向 ---------------- */
const YAW = { n: 0, s: Math.PI, w: Math.PI / 2, e: -Math.PI / 2 };

function placeShop(spec) {
  const wrap = new THREE.Group();
  wrap.add(shopUnit(spec));
  wrap.rotation.y = YAW[spec.face || 's'];
  wrap.position.set(spec.x ?? 0, 0, spec.z ?? spec.frontZ);
  return wrap;
}

/* ---------------------------------------------------------------- *
 *  局部坐标：门脸在 z = 0，主体向 +z 延伸，朝向 -z
 * ---------------------------------------------------------------- */
function shopUnit(spec) {
  const { w = 3.6, d = 5.0, h = 4.2, body = 0xf3e6cc, roof = 0xcdc7b3,
          awning = PALETTE.coral, title = '', sub = '', note = '',
          fg = '#26324c', bg = '#f8f1df', style = 'plain' } = spec;
  const g = new THREE.Group();
  const zc = d / 2;
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xbfe6f0, roughness: 0.1, metalness: 0, transparent: true, opacity: 0.35,
    transmission: 0.4, thickness: 0.2, envMapIntensity: 1.2
  });
  const sign = (yy, ww, hh) => {
    const tex = signTexture({
      width: 1000, height: 260, bg, fg, accent: '#e0996f',
      title, subtitle: sub, note, titleSize: 112, subtitleSize: 32, noteSize: 26, variant: 'plain'
    });
    addBox(g, { w: ww, h: hh, d: 0.1, color: fg, pos: [0, yy, -0.06], outline: 0.008 });
    addTexturedPlane(g, { w: ww * 0.94, h: hh * 0.74, tex, pos: [0, yy, -0.115], rot: [0, Math.PI, 0] });
  };

  /* ── 主体 ── */
  addBox(g, { w, h, d, color: body, pos: [0, h / 2, zc], rounded: 0.06, outline: 0.018 });

  /* ── 屋顶 ── */
  if (spec.roofType === 'hip') {
    addBox(g, { w: w + 0.3, h: 0.16, d: d + 0.3, color: roof, pos: [0, h + 0.08, zc], rounded: 0.03, outline: 0.012 });
    addCyl(g, { rt: 0, rb: Math.max(w, d) * 0.78, h: 1.15, seg: 4, color: roof,
      pos: [0, h + 0.72, zc], rot: [0, Math.PI / 4, 0], outline: 0.014 });
    addBox(g, { w: 0.18, h: 0.5, d: 0.18, color: 0xb9b3a2, pos: [w * 0.24, h + 1.6, zc], outline: 0.006 });
  } else {
    addBox(g, { w: w + 0.24, h: 0.2, d: d + 0.24, color: roof, pos: [0, h + 0.1, zc], rounded: 0.03, outline: 0.012 });
  }

  /* ── 制式 A：门廊柱式（税务所）── */
  if (style === 'portico') {
    for (const dx of [-w * 0.3, w * 0.3]) {
      addCyl(g, { rt: 0.16, rb: 0.19, h: h * 0.66, color: 0xf3eee0, pos: [dx, h * 0.33, -0.62], seg: 10, outline: 0.012 });
      addBox(g, { w: 0.44, h: 0.1, d: 0.44, color: 0xe4dccb, pos: [dx, h * 0.66 + 0.05, -0.62], outline: 0.008 });
    }
    // 山花：两块斜板拼三角形
    addBox(g, { w: w * 1.05, h: 0.52, d: 0.12, color: 0xf6f1e4, pos: [0, h * 0.74, -0.66], rot: [0, 0, 0], outline: 0.01 });
    addBox(g, { w: w * 0.72, h: 0.1, d: 0.5, color: 0xe4dccb, pos: [0, h * 0.74 + 0.3, -0.4], outline: 0.008 });
    // 三级台阶
    for (let i = 0; i < 3; i++) {
      addBox(g, { w: w * (0.72 - i * 0.06), h: 0.13, d: 0.34, color: 0xded7c4,
        pos: [0, 0.065 + i * 0.12, -0.3 - (2 - i) * 0.3], rounded: 0.02, outline: 0.006 });
    }
    sign(h * 0.86, w * 0.74, 0.52);
  }

  /* ── 制式 B：二层阳台 + 十字（诊所）── */
  if (style === 'balcony') {
    addBox(g, { w: w * 0.94, h: 0.14, d: 1.0, color: 0xe7e2d4, pos: [0, h * 0.62, -0.5], rounded: 0.02, outline: 0.01 });
    addBox(g, { w: w * 0.94, h: 0.09, d: 0.09, color: 0x6f8a7a, pos: [0, h * 0.62 + 0.42, -0.98], outline: 0.006 });
    for (let i = 0; i < 6; i++) {
      addBox(g, { w: 0.05, h: 0.42, d: 0.05, color: 0x6f8a7a,
        pos: [-w * 0.4 + i * (w * 0.8 / 5), h * 0.62 + 0.22, -0.98], outline: 0.004 });
    }
    for (const dx of [-1.0, 1.0]) {
      addBox(g, { w: 1.05, h: 1.15, d: 0.07, color: 0x9fb6c4, pos: [dx, h * 0.79, -0.02], outline: 0.008 });
    }
    // 绿十字
    addBox(g, { w: 0.5, h: 0.14, d: 0.06, color: 0x4e8f6a, pos: [w * 0.28, h * 0.4, -0.05], cast: false, outline: 0.004 });
    addBox(g, { w: 0.14, h: 0.5, d: 0.06, color: 0x4e8f6a, pos: [w * 0.28, h * 0.4, -0.05], cast: false, outline: 0.004 });
    sign(h * 0.46, w * 0.6, 0.5);
  }

  /* ── 制式 C：深出挑雨棚 + 檐下灯（茶馆）── */
  if (style === 'awning-deep') {
    addBox(g, { w: w * 0.98, h: 0.09, d: 1.9, color: awning,
      pos: [0, h * 0.5, -0.95], rot: [0.18, 0, 0], rounded: 0.03, outline: 0.01 });
    for (const dx of [-w * 0.34, w * 0.34]) {
      addBox(g, { w: 0.07, h: 0.9, d: 0.07, color: 0x7d6a52, pos: [dx, h * 0.5 - 0.5, -1.72], outline: 0.005 });
    }
    for (const dx of [-w * 0.26, 0, w * 0.26]) {
      addCyl(g, { rt: 0.13, rb: 0.13, h: 0.26, color: 0xe9b06a, pos: [dx, h * 0.5 - 0.28, -1.5], seg: 10, outline: 0.006 });
      addCyl(g, { rt: 0.02, rb: 0.02, h: 0.2, color: 0x6b5a44, pos: [dx, h * 0.5 - 0.05, -1.5], seg: 4 });
    }
    // 竹帘
    for (let i = 0; i < 7; i++) {
      addBox(g, { w: 0.04, h: 1.3, d: 0.04, color: 0xcbb083,
        pos: [-w * 0.36 + i * (w * 0.72 / 6), 1.75, -0.12], cast: false, outline: 0.003 });
    }
    sign(h * 0.72, w * 0.7, 0.5);
  }

  /* ── 制式 D：山墙 + 拱门 + 钟楼（公会堂）── */
  if (style === 'gable-hall') {
    addBox(g, { w: w * 1.02, h: 0.16, d: d * 0.9, color: roof, pos: [0, h + 0.08, zc], outline: 0.01 });
    // 正面三角山墙
    addBox(g, { w: w * 0.98, h: 0.16, d: 0.16, color: 0xf1ead9, pos: [0, h + 0.42, -0.02], rot: [0, 0, 0], outline: 0.01 });
    addBox(g, { w: w * 0.58, h: 0.14, d: 0.16, color: 0xf1ead9, pos: [0, h + 0.62, -0.02], outline: 0.01 });
    addBox(g, { w: w * 0.26, h: 0.12, d: 0.16, color: 0xf1ead9, pos: [0, h + 0.78, -0.02], outline: 0.01 });
    // 拱门
    addBox(g, { w: 1.5, h: 1.7, d: 0.1, color: 0x3d4f5e, pos: [0, 0.95, -0.06], outline: 0.008 });
    addCyl(g, { rt: 0.75, rb: 0.75, h: 0.12, color: 0x3d4f5e, pos: [0, 1.8, -0.06], rot: [Math.PI / 2, 0, 0], seg: 16, outline: 0.006 });
    // 钟楼
    addBox(g, { w: 0.8, h: 0.9, d: 0.8, color: 0xf1ead9, pos: [0, h + 1.1, zc], outline: 0.01 });
    addCyl(g, { rt: 0, rb: 0.62, h: 0.7, seg: 4, color: roof, pos: [0, h + 1.9, zc], rot: [0, Math.PI / 4, 0], outline: 0.01 });
    sign(h * 0.86, w * 0.66, 0.5);
  }

  /* ── 制式 E：独立招牌塔 + 烟囱 + 暖帘（澡堂）── */
  if (style === 'pylon') {
    // 招牌塔
    const px = w * 0.5 + 0.35;
    addBox(g, { w: 0.22, h: h + 1.5, d: 0.22, color: 0xe3d9c4, pos: [px, (h + 1.5) / 2, -0.35], outline: 0.01 });
    addBox(g, { w: 0.7, h: 1.15, d: 0.16, color: fg, pos: [px, h + 0.75, -0.35], outline: 0.008 });
    const tex = signTexture({ width: 300, height: 520, bg, fg, accent: '#e0996f',
      title: title.slice(0, 2), subtitle: '', titleSize: 150, variant: 'plain', border: false });
    addTexturedPlane(g, { w: 0.6, h: 1.02, tex, pos: [px, h + 0.75, -0.44], rot: [0, Math.PI, 0] });
    // 烟囱
    addCyl(g, { rt: 0.26, rb: 0.3, h: 2.2, color: 0xb8ac96, pos: [-w * 0.3, h + 1.0, zc + 0.6], seg: 12, outline: 0.012 });
    addBox(g, { w: 0.66, h: 0.12, d: 0.66, color: 0x9b9080, pos: [-w * 0.3, h + 2.14, zc + 0.6], outline: 0.008 });
    // 暖帘
    for (let i = 0; i < 4; i++) {
      addBox(g, { w: 0.28, h: 0.62, d: 0.05, color: 0x2f4a52,
        pos: [-0.48 + i * 0.32, 2.15, -0.16], cast: false, outline: 0.004 });
    }
    sign(h * 0.7, w * 0.62, 0.48);
  }

  /* ── 通用：平制式时的招牌、雨棚、门窗 ── */
  if (style === 'plain') {
    sign(h * 0.63, w * 0.96, 0.82);
    addBox(g, { w: w * 0.96, h: 0.08, d: 1.15, color: awning,
      pos: [0, h * 0.44, -0.62], rot: [0.2, 0, 0], rounded: 0.03, outline: 0.01 });
    addBox(g, { w: w * 0.96, h: 0.07, d: 0.07, color: PALETTE.ink, pos: [0, h * 0.44 - 0.16, -1.14], outline: 0.006 });
  }

  /* ── 门 ── */
  if (style !== 'gable-hall') {
    addBox(g, { w: 1.05, h: 2.1, d: 0.09, color: 0x3d4f5e, pos: [0, 1.15, -0.05], outline: 0.008 });
    addBox(g, { w: 0.1, h: 1.0, d: 0.06, color: 0xe8dcc0, pos: [0.3, 1.35, -0.11], outline: 0.004 });
  }

  /* ── 橱窗 ── */
  if (style !== 'portico') {
    for (const dx of [-1.05, 1.05]) {
      addBox(g, { w: 1.1, h: 1.5, d: 0.06, mat: glassMat,
        pos: [dx * (w / 3.6), 1.5, -0.04], cast: false, outline: 0.006 });
    }
  }

  /* ── 门口灯 + 台阶 ── */
  addBox(g, { w: 0.22, h: 0.1, d: 0.22, color: PALETTE.warmLight, pos: [0, 2.55, -0.14], cast: false });
  if (style !== 'portico') {
    addBox(g, { w: w * 0.45, h: 0.14, d: 0.5, color: 0xd9d2bd, pos: [0, 0.07, -0.28], rounded: 0.02 });
  }

  return g;
}
