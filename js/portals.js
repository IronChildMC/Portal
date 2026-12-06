// Render de portales: cada portal muestra lo que se vería desde su pareja.
// Técnica: cámara virtual por portal + plano de corte oblicuo + recursión por profundidad.
import * as THREE from 'three';

const W = 1.1, H = 2.2;                       // tamaño del plano (la abertura es una elipse de 1.0 x 2.0)
const COLORS = [0x2aa8ff, 0xff9a1f];          // azul, naranja

const QUALITY = {
  low:  { depth: 1, scale: 0.5,  samples: 0 },
  mid:  { depth: 2, scale: 0.75, samples: 0 },
  high: { depth: 3, scale: 1.0,  samples: 4 },
};

const VERT = /* glsl */`
  varying vec4 vClip;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    vClip = gl_Position;
  }
`;

const FRAG = /* glsl */`
  uniform sampler2D uMap;
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uHasMap;
  uniform vec2 uSize;
  varying vec4 vClip;
  varying vec2 vUv;
  void main() {
    vec2 p = (vUv - 0.5) * uSize;
    vec2 q = p / vec2(0.5, 1.0);
    float r = length(q);
    if (r > 1.1) discard;
    vec3 col;
    if (r < 1.0) {
      vec2 suv = vClip.xy / vClip.w * 0.5 + 0.5;
      vec3 view = texture2D(uMap, suv).rgb;
      vec3 idle = uColor * (0.10 + 0.06 * sin(uTime * 2.0 + r * 6.0));
      col = mix(idle, view, uHasMap);
      float edge = smoothstep(0.80, 1.0, r);
      col = mix(col, uColor, edge * 0.55);
    } else {
      float a = atan(q.y, q.x);
      float n = 0.80 + 0.20 * sin(a * 6.0 + uTime * 5.0) + 0.12 * sin(a * 11.0 - uTime * 7.0);
      col = uColor * (1.3 * n);
    }
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export class PortalSystem {
  constructor(renderer, scene, quality = 'mid') {
    this.renderer = renderer;
    this.scene = scene;
    this.data = [null, null];
    this.meshes = [null, null];
    this.xf = [null, null];         // M(A->B) y M(B->A)
    this._cams = [[], []];
    this.rts = [[], []];
    this.q = QUALITY[quality] || QUALITY.mid;
    this.time = 0;
    this.size = new THREE.Vector2();
    this.vcam = new THREE.PerspectiveCamera();
    this.vcam.matrixAutoUpdate = false;
    this.vcam.matrixWorldAutoUpdate = false;
    this.frustum = new THREE.Frustum();
    this._m = new THREE.Matrix4();
    this._plane = new THREE.Plane();
    this._v4 = new THREE.Vector4();
    this._q4 = new THREE.Vector4();
    this._v3 = new THREE.Vector3();
    this._v3b = new THREE.Vector3();

    for (let s = 0; s < 2; s++) {
      const mat = new THREE.ShaderMaterial({
        vertexShader: VERT,
        fragmentShader: FRAG,
        uniforms: {
          uMap: { value: null },
          uColor: { value: new THREE.Color(COLORS[s]) },
          uTime: { value: 0 },
          uHasMap: { value: 0 },
          uSize: { value: new THREE.Vector2(W, H) },
        },
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.meshes[s] = mesh;
    }
  }

  setQuality(name) {
    this.q = QUALITY[name] || QUALITY.mid;
    this._disposeTargets();
  }

  /** Coloca (o quita, con null) el portal de un hueco. */
  set(slot, portal) {
    this.data[slot] = portal;
    const mesh = this.meshes[slot];
    if (!portal) {
      mesh.visible = false;
    } else {
      const [r, u, n] = [portal.right, portal.up, portal.n];
      this._m.makeBasis(this._v3.set(...r), this._v3b.set(...u), new THREE.Vector3(...n));
      mesh.quaternion.setFromRotationMatrix(this._m);
      mesh.position.set(portal.pos[0] + n[0] * 0.012, portal.pos[1] + n[1] * 0.012, portal.pos[2] + n[2] * 0.012);
      mesh.visible = true;
      mesh.updateMatrixWorld(true);
    }
    this._rebuildTransforms();
  }

  clear() {
    this.set(0, null);
    this.set(1, null);
  }

  get active() { return !!(this.data[0] && this.data[1]); }

  _frameMatrix(p) {
    const m = new THREE.Matrix4();
    m.makeBasis(new THREE.Vector3(...p.right), new THREE.Vector3(...p.up), new THREE.Vector3(...p.n));
    m.setPosition(p.pos[0], p.pos[1], p.pos[2]);
    return m;
  }

  _rebuildTransforms() {
    if (!this.active) return;
    const flip = new THREE.Matrix4().makeRotationY(Math.PI);
    const T = this.data.map((p) => this._frameMatrix(p));
    for (let s = 0; s < 2; s++) {
      // M(P->Q) = Tq * Flip * Tp^-1
      this.xf[s] = new THREE.Matrix4()
        .multiplyMatrices(T[1 - s], flip)
        .multiply(T[s].clone().invert());
    }
  }

  _ensureTargets() {
    this.renderer.getDrawingBufferSize(this.size);
    const w = Math.max(64, Math.floor(this.size.x * this.q.scale));
    const h = Math.max(64, Math.floor(this.size.y * this.q.scale));
    if (this.rts[0].length === this.q.depth && this.rts[0][0].width === w && this.rts[0][0].height === h) return;
    this._disposeTargets();
    for (let s = 0; s < 2; s++) {
      for (let d = 0; d < this.q.depth; d++) {
        this.rts[s].push(new THREE.WebGLRenderTarget(w, h, { samples: this.q.samples }));
      }
    }
  }

  _disposeTargets() {
    for (const list of this.rts) {
      list.forEach((rt) => rt.dispose());
      list.length = 0;
    }
  }

  _visibleFrom(slot, camMatrixWorld, camera) {
    const p = this.data[slot];
    this._v3.setFromMatrixPosition(camMatrixWorld);
    const dx = this._v3.x - p.pos[0], dy = this._v3.y - p.pos[1], dz = this._v3.z - p.pos[2];
    if (dx * p.n[0] + dy * p.n[1] + dz * p.n[2] <= 0) return false; // se mira desde detrás
    this._m.copy(camMatrixWorld).invert();
    this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, this._m));
    return this.frustum.intersectsObject(this.meshes[slot]);
  }

  /** Recorta la proyección con el plano del portal de salida (técnica oblicua de Lengyel). */
  _obliqueClip(vc, portalOut) {
    const plane = this._plane.setFromNormalAndCoplanarPoint(
      this._v3.set(...portalOut.n),
      this._v3b.set(...portalOut.pos),
    );
    plane.applyMatrix4(vc.matrixWorldInverse);
    const clip = this._v4.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const pm = vc.projectionMatrix;
    const q = this._q4;
    q.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0];
    q.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5];
    q.z = -1.0;
    q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    clip.multiplyScalar(2.0 / clip.dot(q));
    pm.elements[2] = clip.x;
    pm.elements[6] = clip.y;
    pm.elements[10] = clip.z + 1.0;
    pm.elements[14] = clip.w;
    vc.projectionMatrixInverse.copy(pm).invert();
  }

  /** Dibuja la escena completa: primero las vistas a través de los portales, luego la principal. */
  render(camera, dt) {
    const r = this.renderer;
    this.time += dt;
    camera.updateMatrixWorld();
    for (let s = 0; s < 2; s++) this.meshes[s].material.uniforms.uTime.value = this.time;

    const visible = [false, false];
    if (this.active) {
      this._ensureTargets();
      for (let s = 0; s < 2; s++) visible[s] = this._visibleFrom(s, camera.matrixWorld, camera);

      const R = this.q.depth;
      const vc = this.vcam;
      vc.fov = camera.fov; vc.aspect = camera.aspect; vc.near = camera.near; vc.far = camera.far;

      for (let s = 0; s < 2; s++) {
        if (!visible[s]) continue;
        // Matrices de las cámaras virtuales en cada nivel de recursión: M^(d+1) * cámara
        const cams = [];
        let cur = camera.matrixWorld.clone();
        for (let d = 0; d < R; d++) {
          cur = new THREE.Matrix4().multiplyMatrices(this.xf[s], cur);
          cams.push(cur);
        }
        this._cams[s] = cams;
      }

      for (let d = R - 1; d >= 0; d--) {
        for (let s = 0; s < 2; s++) {
          if (!visible[s]) continue;
          const other = 1 - s;
          vc.matrixWorld.copy(this._cams[s][d]);
          vc.matrixWorldInverse.copy(vc.matrixWorld).invert();
          vc.projectionMatrix.copy(camera.projectionMatrix);
          this._obliqueClip(vc, this.data[other]);

          const u = this.meshes[s].material.uniforms;
          const deeper = d + 1 < R;
          u.uMap.value = deeper ? this.rts[s][d + 1].texture : null;
          u.uHasMap.value = deeper ? 1 : 0;
          this.meshes[s].visible = true;
          this.meshes[other].visible = false;

          r.setRenderTarget(this.rts[s][d]);
          r.render(this.scene, vc);
        }
      }
      r.setRenderTarget(null);
    }

    // Vista principal
    for (let s = 0; s < 2; s++) {
      const mesh = this.meshes[s];
      mesh.visible = !!this.data[s];
      const u = mesh.material.uniforms;
      const show = this.active && visible[s];
      u.uMap.value = show ? this.rts[s][0].texture : null;
      u.uHasMap.value = show ? 1 : 0;
    }
    r.setRenderTarget(null);
    r.render(this.scene, camera);
  }

  dispose() {
    this._disposeTargets();
    for (const m of this.meshes) { m.geometry.dispose(); m.material.dispose(); this.scene.remove(m); }
  }
}
