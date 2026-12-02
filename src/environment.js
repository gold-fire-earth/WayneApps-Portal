import * as THREE from 'three';
import {
  PALETTE, LAYOUT, FONT,
  toon, basic, standard, glass,
  addBox, addCyl, addSphere, addPlane, addTexturedPlane, addGlow,
  addOutline, canvasTexture, signTexture, rng,
} from './core.js';

/* ------------------------------------------------------------------ *
 *  ENVIRONMENT — summer dusk sea, beach, lighthouse and painted sky
 * ------------------------------------------------------------------ */

const TAU = Math.PI * 2;

const SEA = {
  edgeX: -11,
  edgeZ: -11,
  shoreX: -7.45,
  shoreZ: -7.2,
  frontZ: 4.95,
  rightX: 4.0,
  waterY: 0.075,
  bedY: 0.036,
  cutTop: 0.078,
  cutBottom: -0.165,
  rightBankX: 4.0,
  bankX: 6.9,
};

const SAND_LOW = 0.042;
const SAND_GROUND = 0.036;
const SAND_CREST = 0.118;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
function smoothstep(a, b, x) {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

/* distance to the shoreline: positive inland, negative out into the water */
function shoreDist(x, z) {
  if (x > SEA.rightX) return z < SEA.shoreZ ? x - SEA.rightX : 99;
  const dL = x - SEA.shoreX;
  const dB = z - SEA.shoreZ;
  if (dL < 0 && dB < 0) return Math.max(dL, dB);
  return Math.min(dL, dB);
}

/* hand-painted organic wobble of the shoreline (mirrored in the sea shader) */
function shoreWobble(x, z) {
  return 0.075 * Math.sin(z * 1.85 + x * 0.55 + 0.7)
       + 0.045 * Math.sin(z * 4.3 - x * 1.35 + 2.1)
       + 0.028 * Math.sin(x * 6.1 + z * 2.7 + 0.4);
}

function sandProfile(w) {
  if (w < -0.85) return SAND_LOW;
  if (w < 0.3) return mix(SAND_LOW, 0.096, smoothstep(-0.85, 0.3, w));
  if (w < 1.5) return mix(0.096, SAND_CREST, smoothstep(0.3, 1.5, w));
  return mix(SAND_CREST, SAND_GROUND, smoothstep(1.5, 2.35, w));
}

function beachHeight(x, z) {
  return sandProfile(shoreDist(x, z) + shoreWobble(x, z));
}

/* ------------------------------------------------------------------ *
 *  textures
 * ------------------------------------------------------------------ */

function makeSandTexture() {
  return canvasTexture(64, 512, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, '#e9c98d');
    g.addColorStop(0.34, '#e0bc80');
    g.addColorStop(0.52, '#d3ab72');
    g.addColorStop(0.63, '#c19a6c');
    g.addColorStop(0.71, '#a58763');
    g.addColorStop(0.78, '#8f9078');
    g.addColorStop(0.86, '#7d998f');
    g.addColorStop(1.00, '#6b8d86');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const r = rng(9);
    ctx.globalAlpha = 0.06;
    for (let i = 0; i < 30; i++) {
      ctx.fillStyle = i % 2 ? '#ffffff' : '#6b7f74';
      ctx.fillRect(0, h * (0.28 + r() * 0.7), w, 1 + r() * 2);
    }
    ctx.globalAlpha = 1;
  });
}

function makeCutFaceTexture() {
  return canvasTexture(1024, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.00, 'rgba(247,255,251,0.96)');
    g.addColorStop(0.07, 'rgba(191,238,232,0.92)');
    g.addColorStop(0.24, 'rgba(127,206,206,0.88)');
    g.addColorStop(0.55, 'rgba(74,158,178,0.90)');
    g.addColorStop(0.82, 'rgba(45,108,136,0.95)');
    g.addColorStop(1.00, 'rgba(33,80,104,1.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const r = rng(31);
    ctx.strokeStyle = 'rgba(236,252,246,0.35)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 5; i++) {
      const y = h * (0.14 + i * 0.16);
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 32) ctx.lineTo(x, y + Math.sin(x * 0.011 + i * 1.7) * 7);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(246,255,252,0.55)';
    for (let i = 0; i < 46; i++) {
      const x = r() * w;
      const y = h * (0.16 + r() * 0.76);
      ctx.beginPath();
      ctx.arc(x, y, 0.6 + r() * 1.9, 0, TAU);
      ctx.fill();
    }
  });
}

function makeBeamTexture() {
  return canvasTexture(256, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, 0, w, 0);
    g.addColorStop(0.00, 'rgba(255,247,228,1)');
    g.addColorStop(0.16, 'rgba(255,233,192,0.88)');
    g.addColorStop(0.55, 'rgba(255,214,158,0.38)');
    g.addColorStop(1.00, 'rgba(255,205,150,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'destination-in';
    const v = ctx.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0.0, 'rgba(255,255,255,0)');
    v.addColorStop(0.28, 'rgba(255,255,255,1)');
    v.addColorStop(0.72, 'rgba(255,255,255,1)');
    v.addColorStop(1.0, 'rgba(255,255,255,0)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  });
}

function makeCloudTexture(seed) {
  const r = rng(seed);
  return canvasTexture(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 18; i++) {
      const x = 26 + r() * (w - 52);
      const y = h * (0.3 + r() * 0.4);
      const rx = 26 + r() * 56;
      const ry = 6 + r() * 13;
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, 'rgba(255,243,229,0.62)');
      g.addColorStop(0.55, 'rgba(255,211,188,0.30)');
      g.addColorStop(1, 'rgba(255,205,180,0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      ctx.translate(-x, -y);
      ctx.beginPath();
      ctx.arc(x, y, rx, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  });
}

/* ------------------------------------------------------------------ *
 *  sky
 * ------------------------------------------------------------------ */

function createSky() {
  const uniforms = {
    uTime: { value: 0 },
    uHorizon: { value: -0.3 },
    uRange: { value: 0.21 },
    uSunAz: { value: new THREE.Vector2(-0.781, -0.625) },
    uTop: { value: new THREE.Color(0x23345e) },
    uIndigo: { value: new THREE.Color(0x314a78) },
    uSalt: { value: new THREE.Color(0x7ba6c8) },
    uCoral: { value: new THREE.Color(0xef8478) },
    uPeach: { value: new THREE.Color(0xffb078) },
    uGlow: { value: new THREE.Color(0xffddaa) },
    uHaze: { value: new THREE.Color(0x30456b) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uHorizon;
      uniform float uRange;
      uniform vec2 uSunAz;
      uniform vec3 uTop, uIndigo, uSalt, uCoral, uPeach, uGlow, uHaze;
      varying vec3 vDir;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 d = normalize(vDir);
        float e = d.y;
        float t = clamp((e - uHorizon) / uRange, 0.0, 1.0);

        vec3 col = uPeach;
        col = mix(col, uCoral, smoothstep(0.04, 0.17, t));
        col = mix(col, uSalt, smoothstep(0.16, 0.4, t));
        col = mix(col, uIndigo, smoothstep(0.38, 0.64, t));
        col = mix(col, uTop, smoothstep(0.64, 0.95, t));

        float h = e - uHorizon;
        col = mix(uHaze, col, smoothstep(-0.3, -0.055, h));

        vec2 daz = normalize(d.xz + vec2(1e-5));
        float az = max(dot(daz, uSunAz), 0.0);

        // soft sunset glow sitting on the horizon
        float band = exp(-pow((h - 0.012) / 0.045, 2.0));
        float glow = pow(az, 5.0) * band;
        col += uGlow * glow * 0.5;
        float core = pow(az, 26.0) * exp(-pow((h - 0.022) / 0.024, 2.0));
        col += vec3(1.0, 0.8, 0.6) * core * 0.9;

        // painted horizontal cloud bands
        float cloud = 0.0;
        cloud += exp(-pow((h - 0.062) / 0.018, 2.0)) * (0.5 + 0.5 * sin(daz.x * 7.0 + daz.y * 4.0 + uTime * 0.05));
        cloud += exp(-pow((h - 0.118) / 0.015, 2.0)) * (0.5 + 0.5 * sin(daz.x * 5.0 - daz.y * 6.3 + 1.7 + uTime * 0.04));
        cloud += exp(-pow((h - 0.180) / 0.020, 2.0)) * (0.5 + 0.5 * sin(daz.x * 9.0 + daz.y * 2.2 + 3.1 + uTime * 0.03));
        cloud = smoothstep(0.22, 0.85, cloud) * smoothstep(0.75, 0.2, t);
        col = mix(col, uGlow, cloud * 0.18);

        // a few early stars high up
        float stars = smoothstep(0.62, 0.86, t) * smoothstep(0.12, 0.35, h);
        vec2 cell = floor(d.xz * 190.0 + floor(d.y * 60.0));
        float n = hash21(cell);
        float tw = 0.55 + 0.45 * sin(uTime * 1.6 + n * 31.0);
        col += vec3(0.86, 0.91, 1.0) * smoothstep(0.994, 1.0, n) * stars * tw * 1.2;

        col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 1.12);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1600, 48, 28), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -1000;
  mesh.name = 'sky';
  return { mesh, uniforms };
}

function createClouds(parent, anim) {
  const texA = makeCloudTexture(5);
  const texB = makeCloudTexture(23);
  const defs = [
    { az: -2.62, r: 60, y: -0.9, w: 15, h: 4.0, tex: texA, op: 0.32 },
    { az: -2.3, r: 66, y: -1.7, w: 19, h: 4.6, tex: texB, op: 0.26 },
    { az: -2.04, r: 62, y: 0.1, w: 13, h: 3.4, tex: texA, op: 0.3 },
  ];
  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    const mat = new THREE.MeshBasicMaterial({
      map: d.tex, transparent: true, opacity: d.op,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), mat);
    m.position.set(Math.sin(d.az) * d.r, d.y, Math.cos(d.az) * d.r);
    m.rotation.y = d.az + Math.PI;
    m.renderOrder = 0;
    parent.add(m);
    anim.clouds.push({ mesh: m, az: d.az, r: d.r });
  }
}

/* ------------------------------------------------------------------ *
 *  sea
 * ------------------------------------------------------------------ */

function makeWaterGeometry() {
  const pts = [
    [SEA.edgeX, SEA.frontZ],
    [SEA.shoreX, SEA.frontZ],
    [SEA.shoreX, SEA.shoreZ],
    [SEA.rightX, SEA.shoreZ],
    [SEA.rightX, SEA.edgeZ],
    [SEA.edgeX, SEA.edgeZ],
  ].map(([x, z]) => new THREE.Vector2(x, -z));
  const shape = new THREE.Shape(pts);
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function createSea(parent, anim) {
  const uniforms = {
    uTime: { value: 0 },
    uSunDir: { value: new THREE.Vector3(-0.713, 0.417, -0.576).normalize() },
    uShallow: { value: new THREE.Color(0x5fa8a6) },
    uMid: { value: new THREE.Color(0x327d94) },
    uDeep: { value: new THREE.Color(0x214d68) },
    uIndigo: { value: new THREE.Color(0x1d314e) },
    uSunPath: { value: new THREE.Color(0xffb47c) },
    uFoam: { value: new THREE.Color(0xf4f6ea) },
    uGlow: { value: new THREE.Color(0xffe9c8) },
    uSky: { value: new THREE.Color(0x7fa6bd) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uShallow, uMid, uDeep, uIndigo, uSunPath, uFoam, uGlow, uSky;
      varying vec3 vWorld;

      float hash21(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec2 p = vWorld.xz;
        float dL = -7.45 - p.x;
        float dB = -7.20 - p.y;
        float w = 1e6;
        if (dL > 0.0) w = dL;
        if (dB > 0.0) w = min(w, dB);

        float wob = 0.075 * sin(p.y * 1.85 + p.x * 0.55 + 0.7)
                  + 0.045 * sin(p.y * 4.3 - p.x * 1.35 + 2.1)
                  + 0.028 * sin(p.x * 6.1 + p.y * 2.7 + 0.4);
        float wv = w + wob + 0.167;

        // slow painted ripples drive the specular so the glare breaks up
        float rx = sin(p.x * 3.2 + p.y * 2.1 - uTime * 0.55) * 0.55
                 + sin(p.x * 7.3 - p.y * 4.6 + uTime * 0.95) * 0.22
                 + sin(p.y * 9.1 + p.x * 1.3 - uTime * 1.3) * 0.12;
        float rz = cos(p.x * 2.6 - p.y * 3.4 - uTime * 0.47) * 0.55
                 + cos(p.x * 5.4 + p.y * 6.2 + uTime * 1.1) * 0.22
                 + cos(p.y * 8.3 - p.x * 2.2 + uTime * 1.4) * 0.12;
        float rippleMask = smoothstep(0.0, 0.5, wv);
        vec3 N = normalize(vec3(rx * 0.16 * rippleMask, 1.0, rz * 0.16 * rippleMask));

        vec3 col = mix(uShallow, uMid, smoothstep(0.0, 0.95, wv));
        col = mix(col, uDeep, smoothstep(0.95, 2.4, wv));
        // painterly currents
        float swirl = sin(p.x * 0.85 + p.y * 0.62 + uTime * 0.06) * sin(p.x * 0.55 - p.y * 1.05 - uTime * 0.05);
        col = mix(col, uMid, clamp(swirl, 0.0, 1.0) * 0.22);
        col *= 0.955 + 0.07 * sin(p.x * 1.25 + p.y * 0.85 + uTime * 0.07);
        // deepen to indigo toward the far water / horizon
        float farM = smoothstep(8.0, 32.0, length(cameraPosition.xz - p));
        col = mix(col, uIndigo, farM * smoothstep(0.3, 1.8, wv) * 0.8);

        vec3 V = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - clamp(dot(V, N), 0.0, 1.0), 3.0);
        col = mix(col, uSky, clamp(fres * 0.5 + smoothstep(0.6, 3.0, wv) * 0.16, 0.0, 0.5));

        // warm peach sunset reflection path
        vec3 R = reflect(-V, N);
        float sd = max(dot(R, uSunDir), 0.0);
        float glint = pow(sd, 7.0);
        float spec = pow(sd, 130.0);
        float deepMask = smoothstep(0.25, 1.3, wv);
        col = mix(col, uSunPath, clamp(glint, 0.0, 1.0) * 0.5 * deepMask);
        vec2 cell = floor(p * 40.0);
        float hsh = hash21(cell);
        float twinkle = 0.5 + 0.5 * sin(uTime * 2.1 + hsh * 44.0);
        float spark = smoothstep(0.945, 1.0, hsh) * smoothstep(0.1, 0.9, twinkle) * pow(sd, 20.0);
        col += uGlow * (spec * 0.55 + spark * 1.1);

        // painted swell lines
        float s1 = sin(wv * 5.2 - uTime * 0.42 + sin(p.x * 1.5 + p.y * 1.1) * 0.9);
        float s2 = sin(wv * 11.0 - uTime * 0.75 + sin(p.x * 2.7 - p.y * 2.1 + uTime * 0.14) * 1.3);
        float lines = (smoothstep(0.70, 0.98, s1) * 0.5 + smoothstep(0.82, 0.995, s2) * 0.3) * smoothstep(0.05, 0.4, wv);
        col = mix(col, uFoam, lines * 0.065);

        // foam hugging the sand
        float advance = 0.5 + 0.5 * sin(uTime * 0.33);
        float foam = smoothstep(0.22, 0.0, wv - 0.02 - 0.08 * advance) * 0.8;
        for (int i = 0; i < 3; i++) {
          float fi = float(i);
          float c = 0.55 + fi * 0.6 + 0.3 * sin(uTime * 0.26 + fi * 2.1);
          float band = smoothstep(0.06, 0.0, abs(wv - c));
          band *= (0.14 - fi * 0.03) * (0.5 + 0.5 * sin(uTime * 0.45 + fi * 1.7));
          foam = max(foam, band);
        }
        foam *= smoothstep(-0.12, 0.04, wv);
        col = mix(col, uFoam, clamp(foam, 0.0, 1.0));

        float alpha = mix(0.62, 0.92, smoothstep(0.0, 1.9, wv));
        alpha = max(alpha, clamp(foam, 0.0, 1.0) * 0.62);

        gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    fog: false,
  });

  const geometry = makeWaterGeometry();

  const water = new THREE.Mesh(geometry, material);
  water.position.y = SEA.waterY;
  water.renderOrder = 2;
  water.receiveShadow = false;
  water.castShadow = false;
  water.name = 'sea';
  parent.add(water);

  /* translucent resin cut-faces where the sea meets the rim */
  const cutTex = makeCutFaceTexture();
  const cutMat = new THREE.MeshBasicMaterial({
    map: cutTex, transparent: true, depthWrite: false,
    side: THREE.DoubleSide, fog: false,
  });
  const cutH = SEA.cutTop - SEA.cutBottom;
  const cutY = (SEA.cutTop + SEA.cutBottom) * 0.5;

  const cutX = new THREE.Mesh(new THREE.PlaneGeometry(SEA.frontZ - SEA.edgeZ, cutH), cutMat);
  cutX.position.set(SEA.edgeX - 0.006, cutY, (SEA.frontZ + SEA.edgeZ) * 0.5);
  cutX.rotation.y = -Math.PI / 2;
  cutX.renderOrder = 1;
  parent.add(cutX);

  const cutZ = new THREE.Mesh(new THREE.PlaneGeometry(SEA.rightX - SEA.edgeX, cutH), cutMat);
  cutZ.position.set((SEA.rightX + SEA.edgeX) * 0.5, cutY, SEA.edgeZ - 0.006);
  cutZ.rotation.y = Math.PI;
  cutZ.renderOrder = 1;
  parent.add(cutZ);

  /* seabed visible through the translucent water */
  const seabed = new THREE.Mesh(geometry, basic(0x6b8d86, { fog: false }));
  seabed.position.y = SEA.bedY;
  seabed.receiveShadow = true;
  parent.add(seabed);

  /* a couple of dark rocks / weed patches on the seabed near the shore */
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x4b6f70, roughness: 0.92, metalness: 0.0, flatShading: true });
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);
  const spots = [
    [-8.55, -4.2, 0.28], [-9.15, 0.8, 0.2], [-8.8, 3.4, 0.24],
    [-8.2, -6.2, 0.18], [-6.4, 3.9, 0.16],
  ];
  for (let i = 0; i < spots.length; i++) {
    const [x, z, s] = spots[i];
    const m = new THREE.Mesh(rockGeo, rockMat);
    m.position.set(x, SEA.bedY + s * 0.22, z);
    m.scale.set(s * 1.5, s * 0.55, s * 1.2);
    m.rotation.y = i * 1.4;
    m.castShadow = false;
    m.receiveShadow = true;
    parent.add(m);
  }

  anim.seaUniforms = uniforms;
}

/* ------------------------------------------------------------------ *
 *  beach
 * ------------------------------------------------------------------ */

function createBeach(parent) {
  const x0 = -8.44;
  const x1 = SEA.bankX;
  const z0 = -7.81;
  const z1 = 1.85;
  const step = 0.17;
  const nx = Math.round((x1 - x0) / step) + 1;
  const nz = Math.round((z1 - z0) / step) + 1;

  const positions = [];
  const uvs = [];
  const indices = [];
  const vIndex = new Int32Array(nx * nz).fill(-1);
  const key = (ix, iz) => iz * nx + ix;

  const inside = (x, z) => {
    if (z > 1.84) return false;
    if (z > -3.06 && x > -5.72) return false; // stay outside the store footprint
    return true;
  };

  const vertex = (ix, iz) => {
    const k = key(ix, iz);
    if (vIndex[k] >= 0) return vIndex[k];
    const x = x0 + ix * step;
    const z = z0 + iz * step;
    const wn = shoreDist(x, z) + shoreWobble(x, z);
    let h = sandProfile(wn);
    const fadeN = smoothstep(1.9, 1.32, z);
    const fadeE = smoothstep(x1 + 0.02, x1 - 0.7, x);
    h = SAND_GROUND + (h - SAND_GROUND) * Math.min(fadeN, fadeE);
    vIndex[k] = positions.length / 3;
    positions.push(x, h, z);
    uvs.push(x * 0.35 + z * 0.2, clamp((wn + 0.95) / 3.3, 0, 1));
    return vIndex[k];
  };

  for (let iz = 0; iz < nz - 1; iz++) {
    for (let ix = 0; ix < nx - 1; ix++) {
      const cx = x0 + (ix + 0.5) * step;
      const cz = z0 + (iz + 0.5) * step;
      if (!inside(cx, cz)) continue;
      const a = vertex(ix, iz);
      const b = vertex(ix + 1, iz);
      const c = vertex(ix + 1, iz + 1);
      const d = vertex(ix, iz + 1);
      indices.push(a, d, c, a, c, b);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = toon(0xffffff, { map: makeSandTexture() });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  mesh.name = 'beach';
  parent.add(mesh);
}

/* ------------------------------------------------------------------ *
 *  lighthouse
 * ------------------------------------------------------------------ */

function createLighthouse(parent, anim) {
  const g = new THREE.Group();
  g.name = 'lighthouse';
  g.position.set(LAYOUT.lighthouse.x, 0, LAYOUT.lighthouse.z);
  g.scale.setScalar(0.92);
  parent.add(g);

  const rr = rng(77);
  const rockMats = [
    new THREE.MeshStandardMaterial({ color: 0x8d8d84, roughness: 0.92, metalness: 0.0, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0x6e7480, roughness: 0.92, metalness: 0.0, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: 0xa39d8d, roughness: 0.92, metalness: 0.0, flatShading: true }),
  ];
  const rockGeo = new THREE.IcosahedronGeometry(1, 0);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.35;
    const rad = 0.3 + rr() * 0.52;
    const s = 0.26 + rr() * 0.26;
    const m = new THREE.Mesh(rockGeo, rockMats[i % 3]);
    m.position.set(Math.cos(a) * rad, 0.12 + rr() * 0.16, Math.sin(a) * rad);
    m.scale.set(s * (1.0 + rr() * 0.5), s * (0.65 + rr() * 0.5), s * (1.0 + rr() * 0.4));
    m.rotation.set(rr() * TAU, rr() * TAU, rr() * TAU);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
  }

  // concrete pad on the islet
  addCyl(g, { rt: 0.42, rb: 0.5, h: 0.14, color: PALETTE.concrete, pos: [0, 0.47, 0], seg: 14, cast: true, receive: true, outline: 0.012 });

  const baseY = 0.54;
  const towerH = 3.05;
  const tower = addCyl(g, {
    rt: 0.19, rb: 0.33, h: towerH, color: PALETTE.cream,
    pos: [0, baseY + towerH / 2, 0], seg: 18, outline: 0.016, cast: true, receive: true,
  });
  tower.name = 'lighthouse-tower';

  // coral bands + mint door
  addCyl(g, { rt: 0.238, rb: 0.253, h: 0.26, color: PALETTE.coral, pos: [0, 1.28, 0], seg: 18, cast: true, receive: true });
  addCyl(g, { rt: 0.2, rb: 0.214, h: 0.22, color: PALETTE.coral, pos: [0, 2.62, 0], seg: 18, cast: true, receive: true });
  addBox(g, { w: 0.16, h: 0.32, d: 0.04, color: PALETTE.mintDeep, pos: [0.29, 0.78, 0.14], rot: [0, 0.74, 0], cast: true, receive: true });
  addBox(g, { w: 0.085, h: 0.13, d: 0.03, color: PALETTE.ink, pos: [0.2, 2.05, 0.18], rot: [0, 0.75, 0], cast: false, receive: false });

  // gallery deck
  addCyl(g, { rt: 0.34, rb: 0.3, h: 0.08, color: PALETTE.concreteLo, pos: [0, 3.64, 0], seg: 16, cast: true, receive: true });
  const railY = 3.8;
  const railMat = toon(PALETTE.ink);
  const railRing = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.014, 5, 18), railMat);
  railRing.rotation.x = Math.PI / 2;
  railRing.position.y = 3.82;
  railRing.castShadow = false;
  g.add(railRing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    addBox(g, {
      w: 0.018, h: 0.18, d: 0.018, color: PALETTE.ink,
      pos: [Math.cos(a) * 0.29, 3.73, Math.sin(a) * 0.29],
      cast: false, receive: false,
    });
  }

  // lantern room
  addCyl(g, { rt: 0.235, rb: 0.25, h: 0.05, color: PALETTE.ink, pos: [0, 3.69, 0], seg: 16, cast: false, receive: false });
  const lanternGlow = addCyl(g, {
    rt: 0.17, rb: 0.175, h: 0.27, color: 0xffd9a0,
    mat: basic(0xffd9a0, { toneMapped: false }),
    pos: [0, 3.86, 0], seg: 14, cast: false, receive: false,
  });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + 0.2;
    addBox(g, {
      w: 0.03, h: 0.3, d: 0.03, color: PALETTE.ink,
      pos: [Math.cos(a) * 0.185, 3.86, Math.sin(a) * 0.185],
      rot: [0, -a, 0], cast: false, receive: false,
    });
  }
  addCyl(g, { rt: 0.255, rb: 0.2, h: 0.055, color: PALETTE.ink, pos: [0, 4.02, 0], seg: 16, cast: true, receive: true });
  addCyl(g, { rt: 0.02, rb: 0.26, h: 0.3, color: PALETTE.coral, pos: [0, 4.2, 0], seg: 16, cast: true, receive: true, outline: 0.012 });
  addSphere(g, { r: 0.045, color: PALETTE.cream, pos: [0, 4.38, 0], cast: false, receive: false });

  // warm lantern glow sprite + light
  const glow = addGlow(g, { color: 0xffcf9a, size: 1.5, pos: [0, 3.88, 0], opacity: 0.5 });
  anim.lanternGlow = glow.material;

  const L = new THREE.PointLight(0xffc98a, 1.6, 5.2, 2);
  L.position.set(0, 3.85, 0);
  g.add(L);

  // rotating / sweeping beam (kept inside the base footprint)
  const beamTex = makeBeamTexture();
  const beamMat = new THREE.MeshBasicMaterial({
    map: beamTex, color: 0xffdcaa, transparent: true, opacity: 0.1,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    toneMapped: false, fog: false,
  });
  const beamGroup = new THREE.Group();
  beamGroup.position.y = 3.88;
  g.add(beamGroup);

  const beamA = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.32), beamMat);
  beamA.position.x = 1.3;
  beamA.renderOrder = 4;
  beamGroup.add(beamA);

  const beamB = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.32), beamMat);
  beamB.position.x = 1.3;
  beamB.rotation.x = Math.PI / 2;
  beamB.renderOrder = 4;
  beamGroup.add(beamB);

  anim.beam = beamGroup;
}

/* ------------------------------------------------------------------ *
 *  shore structures
 * ------------------------------------------------------------------ */

function tetrapodGeometry() {
  const dirs = [
    new THREE.Vector3(1, 1, 1).normalize(),
    new THREE.Vector3(-1, -1, 1).normalize(),
    new THREE.Vector3(-1, 1, -1).normalize(),
    new THREE.Vector3(1, -1, -1).normalize(),
  ];
  const up = new THREE.Vector3(0, 1, 0);
  const q = new THREE.Quaternion();
  const m = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const pos = [];
  const nor = [];
  for (let i = 0; i < 4; i++) {
    const d = dirs[i];
    let g = new THREE.CylinderGeometry(0.032, 0.082, 0.44, 5, 1);
    g = g.toNonIndexed();
    q.setFromUnitVectors(up, d);
    m.compose(d.clone().multiplyScalar(0.17), q, one);
    g.applyMatrix4(m);
    const p = g.attributes.position.array;
    const n = g.attributes.normal.array;
    for (let k = 0; k < p.length; k++) pos.push(p[k]);
    for (let k = 0; k < n.length; k++) nor.push(n[k]);
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}

function createShoreStructures(parent) {
  const concrete = new THREE.MeshStandardMaterial({ color: 0xbdb9ab, roughness: 0.9, metalness: 0.0, flatShading: true });
  const concreteDark = new THREE.MeshStandardMaterial({ color: 0x8f8d84, roughness: 0.9, metalness: 0.0, flatShading: true });

  /* quay at the north end of the beach */
  addBox(parent, {
    w: 0.78, h: 0.12, d: 3.13, color: PALETTE.concrete,
    pos: [-7.56, 0.11, 3.39], rounded: 0.02, cast: true, receive: true,
  });
  // low parapet along the water edge of the quay
  addBox(parent, {
    w: 0.17, h: 0.3, d: 3.13, color: PALETTE.concreteHi,
    pos: [-7.6, 0.32, 3.39], rounded: 0.02, outline: 0.008, cast: true, receive: true,
  });
  // road-side seawall (hides the water / road junction at the front-left corner)
  addBox(parent, {
    w: 3.5, h: 0.34, d: 0.2, color: PALETTE.concrete,
    pos: [-9.15, 0.2, 4.85], rounded: 0.02, outline: 0.008, cast: true, receive: true,
  });
  addBox(parent, {
    w: 3.5, h: 0.045, d: 0.24, color: PALETTE.creamShade,
    pos: [-9.15, 0.385, 4.85], cast: false, receive: true,
  });
  // bollards on the quay
  for (let i = 0; i < 3; i++) {
    addCyl(parent, {
      rt: 0.032, rb: 0.038, h: 0.14, color: PALETTE.ink,
      pos: [-7.55, 0.25, 2.3 + i * 1.0], seg: 8, cast: true, receive: true,
    });
  }
  // wooden steps from the quay down to the sand
  for (let i = 0; i < 3; i++) {
    addBox(parent, {
      w: 0.6, h: 0.055, d: 0.26, color: PALETTE.wood,
      pos: [-7.56, 0.135 - i * 0.036, 1.67 - i * 0.26], rot: [0, 0.02, 0],
      cast: true, receive: true,
    });
  }

  /* small breakwater in the water near the beach */
  const bx = [-7.85, -8.55, -9.25];
  for (let i = 0; i < 3; i++) {
    addBox(parent, {
      w: 0.72, h: 0.28, d: 0.42, color: i % 2 ? PALETTE.concrete : PALETTE.concreteLo,
      pos: [bx[i], 0.19, 0.98 + (i % 2 ? 0.04 : -0.03)], rot: [0, (i - 1) * 0.07, 0],
      rounded: 0.03, outline: 0.008, cast: true, receive: true,
    });
  }
  addBox(parent, {
    w: 0.52, h: 0.2, d: 0.4, color: PALETTE.concrete,
    pos: [-9.62, 0.15, 1.06], rot: [0, 0.25, 0], rounded: 0.03, cast: true, receive: true,
  });

  /* tetrapods guarding the breakwater */
  const tetGeo = tetrapodGeometry();
  const tetMats = [concrete, concreteDark];
  const tetSpots = [
    [-9.95, 1.02, 0.5, 0.34], [-9.55, 0.62, 1.4, 0.3], [-9.7, 1.6, 2.2, 0.26],
    [-8.9, 1.35, 3.0, 0.24], [-7.9, 0.62, 4.1, 0.22], [-6.9, 3.9, 1.1, 0.18],
    [-8.4, -5.6, 5.0, 0.2],
  ];
  for (let i = 0; i < tetSpots.length; i++) {
    const [x, z, rot, sc] = tetSpots[i];
    const m = new THREE.Mesh(tetGeo, tetMats[i % 2]);
    m.position.set(x, 0.075 + sc * 0.12, z);
    m.rotation.set(0, rot, 0);
    m.scale.setScalar(sc);
    m.castShadow = true;
    m.receiveShadow = true;
    parent.add(m);
  }

  /* painted foam where the water laps the quay and the road wall */
  const foamTex = canvasTexture(256, 32, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    const r = rng(61);
    for (let i = 0; i < 90; i++) {
      const x = r() * w;
      const y = h * (0.25 + r() * 0.5);
      ctx.fillStyle = 'rgba(250,255,250,' + (0.22 + r() * 0.62) + ')';
      ctx.beginPath();
      ctx.ellipse(x, y, 3 + r() * 16, 1.2 + r() * 3.2, 0, 0, TAU);
      ctx.fill();
    }
  });
  const foamMat = new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const foamA = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 0.16), foamMat);
  foamA.rotation.x = -Math.PI / 2;
  foamA.position.set(-8.02, 0.0805, 3.36);
  foamA.renderOrder = 3;
  parent.add(foamA);
  const foamB = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.18), foamMat);
  foamB.rotation.x = -Math.PI / 2;
  foamB.position.set(-9.05, 0.0805, 4.74);
  foamB.renderOrder = 3;
  parent.add(foamB);
}

function gableGeo(w, h, d) {
  const hw = w / 2;
  const hd = d / 2;
  const pos = [
    -hw, 0, -hd, hw, 0, -hd, hw, 0, hd, -hw, 0, hd,
    -hw, h, 0, hw, h, 0,
  ];
  const idx = [
    0, 1, 5, 0, 5, 4,
    3, 4, 5, 3, 5, 2,
    0, 4, 3,
    1, 2, 5,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* distant low silhouette of a seaside town closing the view */
function createDistantShore(parent, anim) {
  const dark = basic(0x2d3a5f, { fog: false });
  const darker = basic(0x26314f, { fog: false });
  const windowMat = basic(0xffd9a0, { toneMapped: false, transparent: true, opacity: 0.8, fog: false });
  anim.windowMat = windowMat;

  const g = new THREE.Group();
  g.name = 'distant-shore';
  parent.add(g);

  // low land strip along the far back rim (keeps the silhouette town grounded)
  addBox(g, { w: 14.7, h: 0.12, d: 0.34, mat: dark, pos: [-3.55, 0.125, SEA.edgeZ + 0.19], cast: false, receive: false });

  const houseMat = basic(0x33406b, { fog: false });
  const treeMat = basic(0x2a3557, { fog: false });
  const roofGeo = gableGeo(1, 1, 1);
  const treeGeo = new THREE.ConeGeometry(1, 1.5, 6);
  const treeGeo2 = new THREE.SphereGeometry(1, 7, 5);

  const houses = [
    [-10.3, -10.72, 0.56, 0.44, 0.5, 0.34],
    [-8.5, -10.7, 0.62, 0.4, 0.54, 0.3],
    [-2.7, -10.72, 0.66, 0.46, 0.56, 0.34],
    [-0.7, -10.7, 0.58, 0.4, 0.48, 0.3],
    [1.4, -10.72, 0.66, 0.44, 0.56, 0.34],
    [3.1, -10.7, 0.58, 0.4, 0.48, 0.3],
  ];
  for (let i = 0; i < houses.length; i++) {
    const [x, z, w, h, d, rh] = houses[i];
    addBox(g, { w, h, d, mat: houseMat, pos: [x, 0.19 + h / 2, z], cast: false, receive: false });
    const roof = new THREE.Mesh(roofGeo, darker);
    roof.position.set(x, 0.19 + h, z);
    roof.scale.set(w * 1.14, rh, d * 1.16);
    g.add(roof);
    if (i % 2 === 0) {
      addBox(g, { w: 0.07, h: 0.07, d: 0.02, mat: windowMat, pos: [x + w * 0.18, 0.19 + h * 0.55, z + (i < 4 ? 0.03 : -0.03)], cast: false, receive: false });
    }
  }

  const trees = [
    [-10.35, -10.6, 0.3], [-9.15, -10.58, 0.26], [-5.4, -10.62, 0.3],
    [-1.6, -10.58, 0.28], [0.2, -10.62, 0.3], [2.3, -10.6, 0.26],
    [3.6, -10.6, 0.22],
  ];
  for (let i = 0; i < trees.length; i++) {
    const [x, z, s] = trees[i];
    let m;
    if (i % 2 === 0) {
      m = new THREE.Mesh(treeGeo, treeMat);
      m.scale.set(s * 0.8, s, s * 0.8);
      m.position.set(x, 0.19 + s * 0.75, z);
    } else {
      m = new THREE.Mesh(treeGeo2, treeMat);
      m.scale.set(s * 0.55, s * 0.5, s * 0.55);
      m.position.set(x, 0.19 + s * 0.7, z);
    }
    g.add(m);
  }

  // continuous low breakwater holding the far shore at the waterline
  const distantWall = basic(0x74849a, { fog: false });
  addBox(g, { w: 0.2, h: 0.17, d: 9.6, mat: distantWall, pos: [SEA.edgeX + 0.62, 0.16, -1.2], cast: false, receive: false });
  addBox(g, { w: 0.29, h: 0.05, d: 9.6, mat: basic(0x9aa7b8, { fog: false }), pos: [SEA.edgeX + 0.62, 0.265, -1.2], cast: false, receive: false });
  // lighter armour units fully in the water (never on the rim)
  const distantTet = tetrapodGeometry();
  const distantTetMat = new THREE.MeshStandardMaterial({ color: 0xa4b0bf, roughness: 0.9, metalness: 0.0, flatShading: true });
  const distantTetSpots = [
    [-10.16, 2.55, 0.2, 0.8], [-10.3, 1.15, 0.16, 2.1], [-10.2, -0.55, 0.18, 3.4],
    [-10.34, -2.4, 0.15, 1.2], [-10.14, -4.1, 0.17, 4.4],
  ];
  for (let i = 0; i < distantTetSpots.length; i++) {
    const [x, z, s, ry] = distantTetSpots[i];
    const m = new THREE.Mesh(distantTet, distantTetMat);
    m.position.set(x, 0.075 + s * 0.12, z);
    m.rotation.y = ry;
    m.scale.setScalar(s);
    g.add(m);
  }
  // tiny distant utility pole
  addBox(g, { w: 0.02, h: 0.95, d: 0.02, mat: darker, pos: [2.6, 0.66, -10.6], cast: false, receive: false });
  addBox(g, { w: 0.22, h: 0.016, d: 0.016, mat: darker, pos: [2.6, 1.02, -10.6], cast: false, receive: false });

  g.matrixAutoUpdate = true;
}

/* ------------------------------------------------------------------ *
 *  beach dressing
 * ------------------------------------------------------------------ */

function createDressing(parent, anim) {
  const rr = rng(404);

  /* dune grass — merged into two draw calls */
  const darkBlades = [];
  const lightBlades = [];
  const tufts = [
    [-7.18, 1.15, 0.9], [-7.05, -0.85, 0.85], [-7.16, -2.3, 0.7],
    [-7.1, -4.35, 0.8], [-6.9, -5.6, 0.9], [-6.25, -5.0, 0.75],
    [-5.9, -4.2, 0.7], [-4.4, -5.35, 0.85], [-2.2, -5.3, 0.75],
    [-0.2, -5.45, 0.8], [2.0, -5.35, 0.7], [3.4, -5.5, 0.75],
    [-7.3, 2.1, 0.6], [4.15, -8.2, 0.9],
  ];
  for (let ti = 0; ti < tufts.length; ti++) {
    const [tx, tz, s] = tufts[ti];
    const baseY = beachHeight(tx, tz);
    const n = 5 + Math.floor(rr() * 4);
    for (let b = 0; b < n; b++) {
      const a = rr() * TAU;
      const ox = Math.cos(a) * 0.09 * s;
      const oz = Math.sin(a) * 0.09 * s;
      const spread = 0.05 + rr() * 0.13;
      const hgt = (0.16 + rr() * 0.24) * s;
      const dirx = Math.cos(a + rr() * 0.8);
      const dirz = Math.sin(a + rr() * 0.8);
      const w = 0.017 + rr() * 0.011;
      const px = tx + ox;
      const pz = tz + oz;
      const tipx = px + dirx * spread;
      const tipz = pz + dirz * spread;
      const arr = (b % 3 === 0) ? lightBlades : darkBlades;
      arr.push(px - dirz * w, baseY + 0.005, pz + dirx * w);
      arr.push(px + dirz * w, baseY + 0.005, pz - dirx * w);
      arr.push(tipx, baseY + hgt, tipz);
    }
  }
  const bladeGeo = (arr) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    geo.computeVertexNormals();
    return geo;
  };
  const grassDark = new THREE.Mesh(bladeGeo(darkBlades), toon(PALETTE.greenDeep, { side: THREE.DoubleSide }));
  const grassLight = new THREE.Mesh(bladeGeo(lightBlades), toon(PALETTE.mint, { side: THREE.DoubleSide }));
  grassDark.castShadow = false; grassDark.receiveShadow = true;
  grassLight.castShadow = false; grassLight.receiveShadow = true;
  parent.add(grassDark, grassLight);

  /* wooden beach steps (from the alley sand down to the wet sand) */
  const stepG = new THREE.Group();
  stepG.position.set(-6.95, 0, -3.0);
  parent.add(stepG);
  for (let i = 0; i < 4; i++) {
    const x = -0.62 + i * 0.34;
    const y = beachHeight(-6.95 + x, -3.0) + 0.012 + i * 0.022;
    addBox(stepG, { w: 0.36, h: 0.045, d: 1.05, color: PALETTE.wood, pos: [x, y, 0], cast: true, receive: true });
    addBox(stepG, { w: 0.03, h: 0.05, d: 1.1, color: PALETTE.woodDeep, pos: [x - 0.15, y - 0.02, 0], cast: false, receive: true });
  }
  for (let s = 0; s < 2; s++) {
    const z = s === 0 ? -0.56 : 0.56;
    addBox(stepG, { w: 1.3, h: 0.035, d: 0.035, color: PALETTE.woodDeep, pos: [0.0, 0.34, z], cast: false, receive: true });
    addBox(stepG, { w: 0.03, h: 0.16, d: 0.03, color: PALETTE.woodDeep, pos: [-0.6, 0.27, z], cast: false, receive: true });
    addBox(stepG, { w: 0.03, h: 0.16, d: 0.03, color: PALETTE.woodDeep, pos: [0.62, 0.27, z], cast: false, receive: true });
  }

  /* leaning life ring on a post */
  const ringG = new THREE.Group();
  const ringY = beachHeight(-6.6, 1.62);
  ringG.position.set(-6.6, ringY, 1.62);
  ringG.rotation.set(0.08, 0.5, 0.36);
  parent.add(ringG);
  addBox(ringG, { w: 0.07, h: 0.5, d: 0.07, color: PALETTE.woodDeep, pos: [0, 0.25, 0], rot: [0, 0.2, 0.12], cast: true, receive: true });
  const ringMat = toon(PALETTE.white);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 7, 18), ringMat);
  ring.position.set(0.02, 0.42, 0.09);
  ring.rotation.x = Math.PI / 2 - 0.12;
  ring.castShadow = true; ring.receiveShadow = true;
  ringG.add(ring);
  const stripeMat = toon(PALETTE.coral);
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Mesh(new THREE.TorusGeometry(0.212, 0.058, 5, 5, 0.42), stripeMat);
    seg.position.copy(ring.position);
    seg.rotation.copy(ring.rotation);
    seg.rotation.z = i * 2.09 - 0.8;
    seg.castShadow = false;
    ringG.add(seg);
  }

  /* collapsed open beach umbrella */
  const umb = new THREE.Group();
  const umbY = beachHeight(-6.55, -4.75);
  umb.position.set(-6.55, umbY + 0.16, -4.75);
  umb.rotation.set(0, 0.8, 1.18);
  parent.add(umb);
  const canopyTex = canvasTexture(256, 64, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#f7efdc' : '#ef9a8b';
      ctx.fillRect((i * w) / 8, 0, w / 8, h);
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(255,255,255,0.20)');
    g.addColorStop(1, 'rgba(70,50,40,0.22)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  });
  const canopy = new THREE.Mesh(
    new THREE.ConeGeometry(0.58, 0.2, 8, 1, true),
    new THREE.MeshToonMaterial({ map: canopyTex, side: THREE.DoubleSide, color: 0xffffff })
  );
  canopy.position.y = 0;
  canopy.castShadow = true; canopy.receiveShadow = true;
  umb.add(canopy);
  addCyl(umb, { rt: 0.016, rb: 0.016, h: 0.95, color: PALETTE.wood, pos: [0, -0.44, 0], seg: 8, cast: true, receive: true });
  addBox(umb, { w: 0.06, h: 0.025, d: 0.06, color: PALETTE.ink, pos: [0, 0.1, 0], cast: false, receive: false });

  /* driftwood */
  const drift = [
    [-7.2, -0.35, 0.75, 0.6], [-6.35, -5.75, 0.9, -0.4], [-7.1, -6.2, 0.5, 1.2],
  ];
  for (let i = 0; i < drift.length; i++) {
    const [x, z, len, rot] = drift[i];
    const y = beachHeight(x, z);
    addCyl(parent, {
      rt: 0.028, rb: 0.05, h: len, color: PALETTE.woodDeep,
      pos: [x, y + 0.045, z], rot: [Math.PI / 2, rot, 0.08], seg: 7, cast: true, receive: true,
    });
  }

  /* shells & sea glass along the wet sand */
  const shellCols = [PALETTE.cream, PALETTE.rose, PALETTE.butter, PALETTE.creamWarm];
  for (let i = 0; i < 9; i++) {
    const x = -7.45 - rr() * 0.5 + (i < 6 ? 0 : 4.6);
    const z = i < 6 ? (1.2 - i * 1.15) : (-7.5 - (i - 6) * 0.9);
    const y = beachHeight(x, z);
    addSphere(parent, {
      r: 0.045, color: shellCols[i % 4], pos: [x, y + 0.022, z],
      scale: [0.075 + rr() * 0.03, 0.026, 0.058 + rr() * 0.022],
      seg: 8, cast: true, receive: true,
    });
  }
  const glassMat = standard(0x8fe0c4, { roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.85, emissive: 0x1e4b3d, emissiveIntensity: 0.5 });
  const glassMat2 = standard(0x8fc7e6, { roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.85, emissive: 0x1d3a55, emissiveIntensity: 0.5 });
  const glassMat3 = standard(0xffb3a2, { roughness: 0.1, metalness: 0.12, transparent: true, opacity: 0.85, emissive: 0x552a26, emissiveIntensity: 0.5 });
  for (let i = 0; i < 8; i++) {
    const x = -7.5 - rr() * 0.45;
    const z = -6.2 + i * 0.95 + rr() * 0.3;
    const y = beachHeight(x, z);
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.07 + rr() * 0.05, 0.034, 0.05 + rr() * 0.035),
      [glassMat, glassMat2, glassMat3][i % 3]
    );
    m.position.set(x, y + 0.02, z);
    m.rotation.set(rr() * 0.4, rr() * TAU, rr() * 0.4);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
  }

  /* small wet shore rocks */
  const wetRockMat = new THREE.MeshStandardMaterial({ color: 0x737b78, roughness: 0.92, metalness: 0.0, flatShading: true });
  const wetRockGeo = new THREE.IcosahedronGeometry(1, 0);
  const wetRocks = [[-7.62, 2.6, 0.1], [-7.55, -1.9, 0.09], [-7.7, -5.15, 0.12], [-7.45, -6.6, 0.08]];
  for (let i = 0; i < wetRocks.length; i++) {
    const [x, z, s] = wetRocks[i];
    const m = new THREE.Mesh(wetRockGeo, wetRockMat);
    m.position.set(x, beachHeight(x, z) + s * 0.25, z);
    m.scale.set(s * 1.2, s * 0.75, s * 0.95);
    m.rotation.set(i, i * 2.1, 0.3);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
  }

  /* little wooden beach sign */
  const signTex = canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b78c62'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 20; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(112,80,54,0.14)' : 'rgba(255,242,216,0.07)';
      ctx.fillRect(0, i * (h / 20), w, 2 + (i % 3));
    }
    ctx.strokeStyle = '#8a6247'; ctx.lineWidth = 14;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fdf6e6';
    ctx.font = '700 104px ' + FONT;
    ctx.fillText('木犀湾', w / 2, h * 0.42);
    ctx.globalAlpha = 0.82;
    ctx.font = '500 30px ' + FONT;
    ctx.fillText('U M I K A Z E   C O A S T', w / 2, h * 0.74);
    ctx.globalAlpha = 1;
  });
  const signG = new THREE.Group();
  const sy = beachHeight(-6.25, -3.62);
  signG.position.set(-6.25, sy, -3.62);
  signG.rotation.y = 0.58;
  parent.add(signG);
  addBox(signG, { w: 0.06, h: 0.7, d: 0.06, color: PALETTE.woodDeep, pos: [-0.3, 0.35, 0], cast: true, receive: true });
  addBox(signG, { w: 0.06, h: 0.7, d: 0.06, color: PALETTE.woodDeep, pos: [0.3, 0.35, 0], cast: true, receive: true });
  addTexturedPlane(signG, { w: 0.86, h: 0.43, tex: signTex, pos: [0, 0.56, 0.035] });
  addBox(signG, { w: 0.92, h: 0.03, d: 0.09, color: PALETTE.woodDeep, pos: [0, 0.785, 0], cast: true, receive: true });

  /* a couple of stacked crates at the back of the beach */
  addBox(parent, { w: 0.34, h: 0.26, d: 0.32, color: PALETTE.wood, pos: [-6.05, beachHeight(-6.05, -5.45) + 0.13, -5.45], rot: [0, 0.3, 0], rounded: 0.02, cast: true, receive: true });
  addBox(parent, { w: 0.26, h: 0.2, d: 0.26, color: PALETTE.woodDeep, pos: [-6.05, beachHeight(-6.05, -5.45) + 0.37, -5.45], rot: [0, 0.85, 0], rounded: 0.02, cast: true, receive: true });
}

/* ------------------------------------------------------------------ *
 *  module
 * ------------------------------------------------------------------ */

export function createEnvironment(ctx) {
  const group = new THREE.Group();
  group.name = 'environment';

  const anim = { clouds: [], beam: null, lanternGlow: null, windowMat: null };

  /* sky + clouds */
  const sky = createSky();
  group.add(sky.mesh);
  anim.skyUniforms = sky.uniforms;
  createClouds(group, anim);

  /* 圆形岛模式下，旧的方形海/沙滩/远景会让路（海与岸线由 terrain.js 提供） */
  const roundIsland = !!ctx.roundIsland;
  if (!roundIsland) {
    createSea(group, anim);
    createBeach(group);
    createShoreStructures(group);
    createDistantShore(group, anim);
  }
  createLighthouse(group, anim);
  createDressing(group, anim);

  const update = (t, dt) => {
    anim.skyUniforms.uTime.value = t;
    if (anim.seaUniforms) anim.seaUniforms.uTime.value = t;

    if (anim.beam) anim.beam.rotation.y = -0.1 + 0.34 * Math.sin(t * 0.09);
    if (anim.lanternGlow) anim.lanternGlow.opacity = 0.44 + 0.09 * Math.sin(t * 1.15);
    if (anim.windowMat) anim.windowMat.opacity = 0.66 + 0.18 * Math.sin(t * 0.8);

    const clouds = anim.clouds;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      c.az += dt * 0.0045;
      c.mesh.position.x = Math.sin(c.az) * c.r;
      c.mesh.position.z = Math.cos(c.az) * c.r;
      c.mesh.rotation.y = c.az + Math.PI;
    }
  };

  return { group, update };
}