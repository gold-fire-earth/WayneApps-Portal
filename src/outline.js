
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/**
 * Screen-space toon contour pass.
 * Renders view-space normals + depth to a half-resolution target, then adds
 * a thin ink line wherever depth or normal changes. Gives every prop a clean,
 * unified hand-drawn outline without duplicating meshes.
 */
export class ToonOutlinePass extends Pass {
  constructor(scene, camera, opts = {}) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.scale = opts.scale ?? 0.5;
    this.strength = opts.strength ?? 0.86;
    this.color = new THREE.Color(opts.color ?? 0x182034);
    this.thickness = opts.thickness ?? 1.0;

    this.normalMaterial = new THREE.MeshNormalMaterial();
    this.normalMaterial.side = THREE.FrontSide;

    this.normalRT = new THREE.WebGLRenderTarget(1, 1, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      stencilBuffer: false,
    });
    this.normalRT.depthTexture = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType);
    this.normalRT.depthTexture.format = THREE.DepthFormat;
    this.normalRT.depthTexture.minFilter = THREE.NearestFilter;
    this.normalRT.depthTexture.magFilter = THREE.NearestFilter;

    this.uniforms = {
      tDiffuse: { value: null },
      tNormal: { value: this.normalRT.texture },
      tDepth: { value: this.normalRT.depthTexture },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uNear: { value: camera.near },
      uFar: { value: camera.far },
      uColor: { value: this.color },
      uStrength: { value: this.strength },
      uThickness: { value: this.thickness },
    };

    const shader = {
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tNormal;
        uniform sampler2D tDepth;
        uniform vec2 uResolution;
        uniform float uNear;
        uniform float uFar;
        uniform vec3 uColor;
        uniform float uStrength;
        uniform float uThickness;
        varying vec2 vUv;

        float linearDepth(float d) {
          float z = d * 2.0 - 1.0;
          return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
        }

        void main() {
          vec4 src = texture2D(tDiffuse, vUv);
          vec2 texel = uThickness / uResolution;

          vec3 n0 = texture2D(tNormal, vUv).rgb * 2.0 - 1.0;
          float d0 = linearDepth(texture2D(tDepth, vUv).x);

          vec2 taps[4];
          taps[0] = vec2(texel.x, 0.0);
          taps[1] = vec2(-texel.x, 0.0);
          taps[2] = vec2(0.0, texel.y);
          taps[3] = vec2(0.0, -texel.y);

          float edge = 0.0;
          for (int i = 0; i < 4; i++) {
            vec2 uvN = vUv + taps[i];
            vec3 n = texture2D(tNormal, uvN).rgb * 2.0 - 1.0;
            float d = linearDepth(texture2D(tDepth, uvN).x);
            float nd = 1.0 - clamp(dot(n0, n), 0.0, 1.0);
            float dd = abs(d0 - d) / max(min(d0, d), 0.8);
            edge = max(edge, smoothstep(0.045, 0.25, nd) * 0.85 + smoothstep(0.006, 0.035, dd) * 0.9);
          }
          edge = clamp(edge, 0.0, 1.0);
          vec3 col = mix(src.rgb, uColor, edge * uStrength);
          gl_FragColor = vec4(col, src.a);
        }
      `,
    };

    this.quad = new FullScreenQuad(new THREE.ShaderMaterial(shader));
    this.excluded = [];
    this.collectTimer = 0;
  }

  /** Collect sprites / glow decals / sky / water that must not receive outlines. */
  refreshExclusions() {
    this.excluded.length = 0;
    this.scene.traverse((o) => {
      if (o.isSprite || o.isPoints || o.isLine) { this.excluded.push(o); return; }
      if (!o.isMesh) return;
      const m = o.material;
      if (!m) return;
      if (o.userData.noOutline || m.isShaderMaterial || (m.transparent && m.opacity < 0.5) || m.depthWrite === false) {
        this.excluded.push(o);
      }
    });
  }

  setSize(w, h) {
    const sw = Math.max(1, Math.floor(w * this.scale));
    const sh = Math.max(1, Math.floor(h * this.scale));
    this.normalRT.setSize(sw, sh);
    this.uniforms.uResolution.value.set(sw, sh);
    if (this.uniforms.tDepth) this.uniforms.tDepth.value = this.normalRT.depthTexture;
  }

  render(renderer, writeBuffer, readBuffer) {
    if (!this.excluded.length) this.refreshExclusions();

    const vis = [];
    for (const o of this.excluded) { vis.push(o.visible); o.visible = false; }

    this.scene.overrideMaterial = this.normalMaterial;
    const oldClear = renderer.getClearColor(new THREE.Color());
    const oldAlpha = renderer.getClearAlpha();
    renderer.setRenderTarget(this.normalRT);
    renderer.setClearColor(0x808080, 1);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setClearColor(oldClear, oldAlpha);
    this.scene.overrideMaterial = null;

    for (let i = 0; i < this.excluded.length; i++) this.excluded[i].visible = vis[i];

    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.uNear.value = this.camera.near;
    this.uniforms.uFar.value = this.camera.far;

    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }

  dispose() {
    this.normalRT.dispose();
    this.quad.dispose();
    this.normalMaterial.dispose();
  }
}
