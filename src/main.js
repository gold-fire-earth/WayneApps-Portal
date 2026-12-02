
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ToonOutlinePass } from './outline.js';

import { PALETTE, LAYOUT, setMaxAnisotropy, canvasTexture } from './core.js';
import { createTerrain, ANCHORS } from './terrain.js';
import { createDistrict } from './district.js';
import { createKonbini } from './konbini.js';
import { createEnvironment } from './environment.js';
import { createStreet } from './street.js';
import { createProps } from './props.js';
import { createShops } from './blocks.js';

const app = document.getElementById('app');
const isLow = new URLSearchParams(location.search).get('low') === '1';

/* ----------------------------- renderer ----------------------------- */

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.setPixelRatio(isLow ? 1 : Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.shadowMap.enabled = !isLow;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x1a2440, 1);
app.appendChild(renderer.domElement);
setMaxAnisotropy(Math.min(renderer.capabilities.getMaxAnisotropy(), 8));

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x8b97ae, 0.0042);

// 注意：宽高比必须取画布容器，不是 window —— 封面模式下画布只占屏幕右侧一块
// far 要够大：竖屏时算出来的机位距离会到 200 以上，夹在 180 会把整座岛裁掉
const camera = new THREE.PerspectiveCamera(34.5, app.clientWidth / app.clientHeight, 0.1, 900);
// 俯角约 46°，和改造文档要求的 50–55° 接近；再高就看不清建筑立面了
const HERO = new THREE.Vector3(-15.0, 31.0, 26.0);
const HERO_TARGET = new THREE.Vector3(0.0, 1.65, 0.1);
camera.position.copy(HERO);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(HERO_TARGET);

// optional camera presets for internal QA (no visible UI)
const debugView = new URLSearchParams(location.search).get('view');
if (debugView === 'shops') {
  camera.position.set(1.5, 7.5, 27);
  HERO_TARGET.set(11, 2.2, 12.5);
  controls.target.copy(HERO_TARGET);
}
if (debugView === 'store') {
  camera.position.set(8.2, 5.4, 10.2);
  HERO_TARGET.set(-1.0, 2.05, 0.2);
  controls.target.copy(HERO_TARGET);
}
if (debugView === 'front') {
  camera.position.set(9.5, 6.0, 12.5);
  HERO_TARGET.set(-0.4, 2.0, 0.1);
  controls.target.copy(HERO_TARGET);
}
if (debugView === 'left') {
  camera.position.set(-14.5, 10.0, 18.5);
  HERO_TARGET.set(-0.5, 1.9, 0.2);
  controls.target.copy(HERO_TARGET);
}
if (debugView === 'center') {
  camera.position.set(-3.5, 9.8, 21.5);
  HERO_TARGET.set(0.0, 1.8, 0.4);
  controls.target.copy(HERO_TARGET);
}
if (debugView === 'hero2') {
  camera.position.set(-15.8, 13.2, 23.5);
  HERO_TARGET.set(0.0, 1.7, 0.1);
  controls.target.copy(HERO_TARGET);
}
if (debugView === 'hero3') {
  camera.position.set(-11.0, 12.0, 22.0);
  HERO_TARGET.set(0.0, 1.8, 0.1);
  controls.target.copy(HERO_TARGET);
}
if (debugView === 'hero4') {
  camera.position.set(-13.8, 11.2, 21.8);
  HERO_TARGET.set(0.0, 1.85, 0.1);
  controls.target.copy(HERO_TARGET);
}
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.enablePan = false;
controls.minDistance = 8.5;
controls.maxDistance = 42;
controls.minPolarAngle = 0.12;
controls.maxPolarAngle = Math.PI * 0.455;
controls.rotateSpeed = 0.62;
controls.zoomSpeed = 0.7;
controls.autoRotate = false;
controls.autoRotateSpeed = 0.28;
let lastInteraction = performance.now() / 1000;
controls.addEventListener('start', () => { lastInteraction = performance.now() / 1000; controls.autoRotate = false; });
controls.addEventListener('end', () => { lastInteraction = performance.now() / 1000; });

/* ------------------------- environment map -------------------------- */

function makeEnvironmentMap() {
  const tex = canvasTexture(1024, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#24345c');
    g.addColorStop(0.30, '#526f9a');
    g.addColorStop(0.46, '#a9b4c6');
    g.addColorStop(0.50, '#ffc09a');
    g.addColorStop(0.54, '#f0a394');
    g.addColorStop(0.62, '#4f7791');
    g.addColorStop(1.00, '#263a4c');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    const sun = ctx.createRadialGradient(w * 0.24, h * 0.50, 2, w * 0.24, h * 0.50, 180);
    sun.addColorStop(0, 'rgba(255,245,216,1)');
    sun.addColorStop(0.12, 'rgba(255,213,160,0.9)');
    sun.addColorStop(0.45, 'rgba(255,160,130,0.25)');
    sun.addColorStop(1, 'rgba(255,160,130,0)');
    ctx.fillStyle = sun; ctx.fillRect(0, 0, w, h);
    // soft horizontal cloud bands
    for (let i = 0; i < 14; i++) {
      const y = h * (0.2 + i * 0.025);
      ctx.fillStyle = 'rgba(250,220,205,' + (0.025 + (i % 3) * 0.012) + ')';
      ctx.beginPath();
      ctx.ellipse(w * (0.15 + (i * 0.137) % 0.8), y, w * (0.08 + (i % 4) * 0.03), 8 + (i % 5) * 3, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(tex);
  pmrem.dispose();
  tex.dispose();
  return rt.texture;
}
scene.environment = makeEnvironmentMap();
scene.environmentIntensity = 0.55;

/* ------------------------------ lights ------------------------------ */

const hemi = new THREE.HemisphereLight(0xa7c9e8, 0x3b3347, 1.05);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffb58b, 2.0);
sun.position.set(-13, 7.6, -10.5);
sun.target.position.set(0, 0, 0);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -15.5;
sun.shadow.camera.right = 15.5;
sun.shadow.camera.top = 15.5;
sun.shadow.camera.bottom = -15.5;
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 45;
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.035;
sun.shadow.radius = 2.0;
scene.add(sun, sun.target);

const fill = new THREE.DirectionalLight(0x8fb8dd, 0.55);
fill.position.set(12, 8, 13);
scene.add(fill);

const rim = new THREE.DirectionalLight(0xffc7a8, 0.32);
rim.position.set(4, 4, -14);
scene.add(rim);

// 浮空岛的"反照光"：从岛下方向上打，照亮岩体，否则底部会糊成一块黑
const bounce = new THREE.DirectionalLight(0xffb07a, 0.55);
bounce.position.set(-6, -10, 16);
bounce.target.position.set(0, -2, 0);
scene.add(bounce, bounce.target);

/* ------------------------------ scene ------------------------------- */

// 默认就是扩大版（带商铺）；?grow=0 回到最初的便利店街角
const growMode = new URLSearchParams(location.search).get('grow') !== '0';
const BASE0 = 22;                                  // 原始底板边长
if (growMode) { LAYOUT.base.size = 34; LAYOUT.base.half = 17; }
const GROW = LAYOUT.base.half - BASE0 / 2;         // 向外扩出的距离（默认 0）

// 底板单独一组，不参与位移；旧街区在 content 里，整体往西北挪
const world = new THREE.Group();
scene.add(world);

const base = createTerrain();
world.add(base.group);

const content = new THREE.Group();
world.add(content);

const environment = createEnvironment({ scene, renderer, camera, controls, roundIsland: true });

// 圆形岛模式：用一张晚霞渐变当天空（天球会盖住它，所以关掉）
const skyDome = environment.group.getObjectByName('sky');
if (skyDome) skyDome.visible = false;
{
  const c = document.createElement('canvas');
  c.width = 8; c.height = 512;
  const g2 = c.getContext('2d');
  const gr = g2.createLinearGradient(0, 0, 0, 512);
  gr.addColorStop(0.00, '#0f2c44');
  gr.addColorStop(0.30, '#356f8e');
  gr.addColorStop(0.48, '#89b0bb');
  gr.addColorStop(0.60, '#efb184');
  gr.addColorStop(0.74, '#f8d7b2');
  gr.addColorStop(1.00, '#f9ecd9');
  g2.fillStyle = gr; g2.fillRect(0, 0, 8, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  scene.background = tex;
  scene.fog = null;
}
content.add(environment.group);

// 旧方形街区（街道/道具）锚在已废弃的方形布局上，先停用
const street = { update: () => {}, group: new THREE.Group() };
const props = { update: () => {}, group: new THREE.Group() };

const konbini = createKonbini({ scene });
// 便利店模型建在原点附近，搬到左前低台地
const KONBINI_CENTER = { x: -1.0, z: -0.55 };
konbini.group.position.set(
  ANCHORS.konbini.x - KONBINI_CENTER.x,
  ANCHORS.konbini.y,
  ANCHORS.konbini.z - KONBINI_CENTER.z
);
konbini.group.rotation.y = ANCHORS.konbini.rotY;
content.add(konbini.group);

// 东南角的新街区用绝对世界坐标，放在 scene 上（不跟随位移）
// 新地形上的建筑、旧祠、桥与码头
const shops = createDistrict();
scene.add(shops.group);

/* ----------------------------- framing ------------------------------ */

// 按底板包围盒的 8 个角做投影拟合，不再写死机位
// 只统计"岛本身"，海面那几块超大平面要排除，否则相机会被推到几百米外
function islandBox(root) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    if (!o.isMesh || o.userData.noFit) return;
    tmp.setFromObject(o);
    if (isFinite(tmp.min.x)) box.union(tmp);
  });
  return box;
}

function fitHero(fill = 0.92) {
  if (new URLSearchParams(location.search).get('nofit') === '1') return;
  const box = islandBox(base.group);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());

  // 岛在平面上近似圆形，用"半径 + 视野"直接算距离，比投影迭代稳
  // 地形网格是 96×96 的方图，但真正露出水面只有中间一块：
  // 取景半径要按"岛"来算，不能按网格来算
  const radius = Math.min(0.5 * Math.max(size.x, size.z), 31);
  // 竖屏：用更陡的俯角，并把岛整体缩进画面（横向视野窄，平视会切掉两侧）
  const portrait = camera.aspect < 1.05;
  const dir = portrait
    ? new THREE.Vector3(-0.30, 1.05, 0.52).normalize()   // 俯视更陡
    : HERO.clone().sub(HERO_TARGET).normalize();
  const target = new THREE.Vector3(center.x, 0.4, center.z);
  const vFov = (camera.fov * Math.PI) / 180;
  const limiting = Math.min(1, camera.aspect) * Math.tan(vFov / 2);
  const dist = Math.min((radius / limiting) * (1 / fill) * (portrait ? 0.98 : 0.82), 260);

  const pos = target.clone().add(dir.multiplyScalar(dist));
  controls.minDistance = dist * 0.3;
  controls.maxDistance = dist * 2.2;
  camera.position.copy(pos);
  controls.target.copy(target);
  controls.update();
  HERO.copy(pos);
  HERO_TARGET.copy(target);
}

if (!debugView) fitHero();

/* --------------------------- interaction ---------------------------- */

// 鼠标移上去点亮那栋楼，点一下把信息交给页面上的 HTML 覆盖层
// 便利店是全场细节最足的一栋，也给它一个可点的身份
const STORE_PLACE = {
  id: 'store', title: '木犀便利店', sub: 'MUXI MART',
  note: '岛上唯一一家开着门的店', live: false, url: ''
};
konbini.group.traverse((o) => { if (o.isMesh) o.userData.place = STORE_PLACE; });

const places = (shops.places || []).slice();
places.push(STORE_PLACE);

// 用门户数据补上应用名与状态，3D 与目录读同一份事实
import('../data/portal.js').then((data) => {
  places.forEach((p) => {
    const meta = data.placeById[p.id];
    const app = meta && meta.appId ? data.appById[meta.appId] : null;
    p.appName = app ? app.name : '';
    p.statusLabel = app
      ? (app.status === 'live' ? '营业中' : (app.statusNote || '筹备中'))
      : (meta ? '岛上的地方' : '未配置');
  });
  window.__portalData = data;
}).catch(() => {});

const pickTargets = [shops.group, konbini.group];
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let hovered = null;

function meshesOf(place) {
  const out = [];
  const scan = (root) => root && root.traverse((o) => {
    if (o.isMesh && o.userData.place === place) out.push(o);
  });
  scan(shops.group);
  scan(konbini.group);        // 便利店也在拾取目标里，高亮必须一致
  return out;
}

function setLit(place, k) {
  if (!place) return;
  meshesOf(place).forEach((m) => {
    if (!m.userData._baseMat) m.userData._baseMat = m.material;
    if (!m.userData._litMat) {
      const lm = m.material.clone();
      lm.userData = {};
      m.userData._litMat = lm;
    }
    if (k <= 0) {
      m.material = m.userData._baseMat;
    } else {
      const lm = m.userData._litMat;
      if (lm.emissive) {
        lm.emissive.setHex(0xff9a5c);
        lm.emissiveIntensity = k;
      }
      m.material = lm;
    }
  });
}

function pickPlace(ev) {
  if (!places.length) return null;
  const r = renderer.domElement.getBoundingClientRect();
  pointer.x = ((ev.clientX - r.left) / r.width) * 2 - 1;
  pointer.y = -((ev.clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(pickTargets, true);
  if (!hits.length) return null;
  let o = hits[0].object;
  while (o) {
    if (o.userData && o.userData.place) return o.userData.place;
    o = o.parent;
  }
  return null;
}

renderer.domElement.addEventListener('pointermove', (ev) => {
  const p = pickPlace(ev);
  if (p === hovered) return;
  if (hovered) setLit(hovered, 0);
  hovered = p;
  if (p) setLit(p, 0.55);
  renderer.domElement.style.cursor = p ? 'pointer' : 'grab';
  if (window.islandHover) window.islandHover(p);
});

renderer.domElement.addEventListener('pointerleave', () => {
  if (hovered) setLit(hovered, 0);
  hovered = null;
  if (window.islandHover) window.islandHover(null);
});

// 区分拖动与点击：按下到抬起的位移超过阈值就当拖动，不选中
let downAt = null;
renderer.domElement.addEventListener('pointerdown', (ev) => {
  downAt = { x: ev.clientX, y: ev.clientY, t: performance.now() };
});
renderer.domElement.addEventListener('pointerup', (ev) => {
  if (!downAt) return;
  const moved = Math.hypot(ev.clientX - downAt.x, ev.clientY - downAt.y);
  const quick = performance.now() - downAt.t < 700;
  downAt = null;
  if (moved > 6 || !quick) return;          // 拖动或长按，不算点击
  const p = pickPlace(ev);
  if (p && window.islandSelect) window.islandSelect(p);
});

// 幕布模式：整岛缓慢自转、不可缩放；漫游模式：交还控制权
let userMode = 'cover';
window.islandRefit = () => fitHero();

// 视口变化时，封面状态下重新取景（漫游状态保持用户自己的视角）
window.addEventListener('resize', () => { if (!document.body.classList.contains('is-explore')) fitHero(); });
window.addEventListener('load', () => fitHero());

window.islandMode = (mode) => {
  userMode = mode;
  controls.autoRotate = mode === 'cover';
  controls.autoRotateSpeed = 0.22;
  controls.enableZoom = mode !== 'cover';
  controls.enableRotate = mode !== 'cover';
  if (mode === 'cover') controls.distance = undefined;
};

window.islandHighlight = (place) => {
  places.forEach((p) => setLit(p, p === place ? 0.55 : 0));
};
window.islandPlaces = places;

// 深链：?place=<id> 打开对应建筑
// 把这栋楼框进画面：保留当前视角方向，只移动目标与距离
let flyToken = null;
function focusOn(place, done) {
  const meshes = meshesOf(place);
  if (!meshes.length) return false;
  const box = new THREE.Box3();
  meshes.forEach((m) => box.expandByObject(m));
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const dist = Math.max(size.length() * 2.1, 16);
  // 聚焦时压低视角：总览看格局（46°），看单栋要看立面（约 28°）
  const dir = new THREE.Vector3(-0.52, 0.53, 0.67).normalize();
  const toPos = center.clone().add(dir.multiplyScalar(dist));

  const fromT = controls.target.clone();
  const fromP = camera.position.clone();
  const t0 = performance.now();
  const dur = 900;
  if (flyToken) cancelAnimationFrame(flyToken);
  (function step() {
    const k = Math.min((performance.now() - t0) / dur, 1);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    controls.target.lerpVectors(fromT, center, e);
    camera.position.lerpVectors(fromP, toPos, e);
    controls.update();
    if (k < 1) flyToken = requestAnimationFrame(step);
    else { flyToken = null; if (done) done(); }
  })();
  return true;
}

window.islandFocus = (id) => {
  const p = places.find((x) => x.id === id);
  if (!p) return false;
  focusOn(p);
  if (window.islandSelect) window.islandSelect(p);
  return true;
};

window.islandOpen = (id) => window.islandFocus(id);

// 页面隐藏时停渲染
let running = true;
window.islandSetRunning = (flag) => { running = !!flag; };

/* ---------------------------- WASD 平移 ----------------------------- */

const held = new Set();
window.addEventListener('keydown', (e) => {
  if (userMode !== 'explore') return;
  const tag = (document.activeElement && document.activeElement.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
  const k = e.key.toLowerCase();
  if ('wasd'.includes(k) && k.length === 1) { held.add(k); e.preventDefault(); }
});
window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => held.clear());

let lastPan = performance.now();
function panStep() {
  const now = performance.now();
  const dt = Math.min((now - lastPan) / 1000, 0.06);
  lastPan = now;
  if (held.size === 0) return;

  // 只在 XZ 平面平移，保持视角与高度不变
  const fwd = new THREE.Vector3();
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) return;
  fwd.normalize();
  const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();

  const speed = 26 * dt;
  const move = new THREE.Vector3();
  if (held.has('w')) move.addScaledVector(fwd, speed);
  if (held.has('s')) move.addScaledVector(fwd, -speed);
  if (held.has('d')) move.addScaledVector(right, speed);
  if (held.has('a')) move.addScaledVector(right, -speed);
  if (move.lengthSq() === 0) return;

  // 别把视角推离岛太远
  const next = controls.target.clone().add(move);
  if (Math.hypot(next.x, next.z) > 42) return;
  controls.target.add(move);
  camera.position.add(move);
  controls.update();
}

/* --------------------------- postprocess ---------------------------- */

const composer = new EffectComposer(renderer);
composer.setPixelRatio(isLow ? 1 : Math.min(window.devicePixelRatio || 1, 1.75));
composer.setSize(window.innerWidth, window.innerHeight);
if (composer.renderTarget1) composer.renderTarget1.samples = 4;
if (composer.renderTarget2) composer.renderTarget2.samples = 4;

const renderPass = new RenderPass(scene, camera);
composer.addPass(renderPass);

const outlinePass = new ToonOutlinePass(scene, camera, { scale: 0.75, strength: 0.72, thickness: 0.85, color: 0x1a2236 });
composer.addPass(outlinePass);
outlinePass.enabled = !isLow;

const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.18, 0.5, 1.0);
composer.addPass(bloom);
bloom.enabled = !isLow;

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec3 col = c.rgb;
      float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(l), col, 1.1);
      col = (col - 0.5) * 1.035 + 0.5;
      // gentle teal shadows, peach highlights
      col = mix(col, col * vec3(0.94, 0.99, 1.06), (1.0 - smoothstep(0.05, 0.55, l)) * 0.55);
      col = mix(col, col * vec3(1.045, 1.012, 0.965), smoothstep(0.55, 1.0, l) * 0.5);
      // soft vignette
      vec2 p = vUv - 0.5;
      float v = smoothstep(0.72, 0.18, dot(p, p) * 1.72);
      col *= mix(0.82, 1.0, v);
      // subtle dithering to keep gradients banding-free
      float n = fract(sin(dot(vUv * vec2(1024.0, 768.0), vec2(12.9898, 78.233)) + uTime) * 43758.5453);
      col += (n - 0.5) / 255.0;
      gl_FragColor = vec4(col, c.a);
    }
  `,
};
const grade = new ShaderPass(GradeShader);
composer.addPass(grade);
composer.addPass(new OutputPass());

outlinePass.setSize(window.innerWidth, window.innerHeight);
outlinePass.refreshExclusions();

/* ------------------------------ loop -------------------------------- */

const clock = new THREE.Clock();
let elapsed = 0;
let firstFrame = true;
let warmFrames = 0;

function onResize() {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloom.setSize(w, h);
}
window.addEventListener('resize', onResize);

window.islandBoot = new Promise((resolve) => {
  requestAnimationFrame(() => requestAnimationFrame(resolve));
});

/* ----------------------------- 性能面板 ----------------------------- */
const showStats = new URLSearchParams(location.search).get('stats') === '1';
let statsEl = null;
if (showStats) {
  statsEl = document.createElement('div');
  statsEl.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:999;' +
    'font:12px/1.6 ui-monospace,monospace;color:#0f0;background:rgba(0,0,0,.72);' +
    'padding:8px 10px;border-radius:6px;white-space:pre;pointer-events:none';
  document.body.appendChild(statsEl);
}
let statFrames = 0, statLast = performance.now();
// composer 会多次渲染，默认 autoReset 只留下最后一个 pass 的数字，必须手动累计
renderer.info.autoReset = false;

function animate() {
  requestAnimationFrame(animate);
  if (!running) return;              // 返回首页或页面隐藏时不再渲染
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;

  // resume a very slow orbit after the visitor has been still for a while
  const now = performance.now() / 1000;
  panStep();
  controls.update();

  if (environment.update) environment.update(elapsed, dt);
  if (street.update) street.update(elapsed, dt);
  if (props.update) props.update(elapsed, dt);
  if (konbini.update) konbini.update(elapsed, dt);
  if (base.update) base.update(elapsed, dt);
  if (shops.update) shops.update(elapsed, dt);

  grade.uniforms.uTime.value = elapsed;
  renderer.info.reset();
  composer.render();

  if (statsEl) {
    statFrames++;
    const nowMs = performance.now();
    if (nowMs - statLast > 500) {
      const fps = (statFrames * 1000) / (nowMs - statLast);
      const info = renderer.info;
      statsEl.textContent =
        'fps      ' + fps.toFixed(0) + '\n' +
        'calls    ' + info.render.calls + '\n' +
        'tris     ' + (info.render.triangles / 1000).toFixed(1) + 'k\n' +
        'geoms    ' + info.memory.geometries + ' / tex ' + info.memory.textures;
      statFrames = 0;
      statLast = nowMs;
    }
  }
  warmFrames += 1;
  if (warmFrames === 3) renderer.shadowMap.autoUpdate = false;

  if (firstFrame) {
    firstFrame = false;
    const veil = document.getElementById('veil');
    if (veil) { veil.style.opacity = '0'; setTimeout(() => veil.remove(), 900); }
  }
}

animate();
