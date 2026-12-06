// Construcción de un nivel: geometría, luces, puertas, botones y cubos.
import * as THREE from 'three';
import { overlaps } from './physics.js';

const TILE = 2; // metros por baldosa de textura
export const CUBE_HALF = 0.3;
const DOOR_SPEED = 1.1; // fracción de apertura por segundo

/** Une todas las caras de un tipo ('w' o 'd') en una sola geometría con UV en coordenadas de mundo. */
function buildFaceGeometry(boxes, which) {
  const pos = [], nor = [], uv = [], idx = [];
  for (const b of boxes) {
    if (b.hidden) continue;
    for (let f = 0; f < 6; f++) {
      if (b.faces[f] !== which) continue;
      const axis = f >> 1;
      const sign = f % 2 === 0 ? 1 : -1;
      const ua = axis === 0 ? 2 : 0;       // eje U de la textura
      const va = axis === 1 ? 2 : 1;       // eje V de la textura
      const c = sign > 0 ? b.max[axis] : b.min[axis];
      const corners = [
        [b.min[ua], b.min[va]], [b.max[ua], b.min[va]],
        [b.max[ua], b.max[va]], [b.min[ua], b.max[va]],
      ];
      const base = pos.length / 3;
      const verts = corners.map(([u, v]) => {
        const p = [0, 0, 0];
        p[axis] = c; p[ua] = u; p[va] = v;
        return p;
      });
      // Orientación: el triángulo debe mirar hacia fuera de la caja
      const e1 = verts[1].map((x, i) => x - verts[0][i]);
      const e2 = verts[2].map((x, i) => x - verts[0][i]);
      const cr = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
      const flip = cr[axis] * sign < 0;
      verts.forEach((p, i) => {
        pos.push(p[0], p[1], p[2]);
        const n = [0, 0, 0]; n[axis] = sign;
        nor.push(n[0], n[1], n[2]);
        uv.push(corners[i][0] / TILE, corners[i][1] / TILE);
      });
      if (flip) idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
      else idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/* ------------------------------ Rampas ------------------------------ */
// Una rampa {x0,z0,x1,z1,y0,h,rise} sube `h` metros en la dirección `rise` ('+x','-x','+z','-z').
// Para el motor es una escalera de peldaños de 12,5 cm (con subida automática); se dibuja como cuña lisa.

const rampAxis = (r) => (r.rise[1] === 'x' ? 0 : 2);
const rampSign = (r) => (r.rise[0] === '+' ? 1 : -1);

function rampBoxes(r) {
  const axis = rampAxis(r), s = rampSign(r);
  const lo = axis === 0 ? r.x0 : r.z0, hi = axis === 0 ? r.x1 : r.z1;
  const L = hi - lo;
  const n = Math.max(1, Math.ceil(r.h / 0.125));
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = (L * i) / n, t1 = (L * (i + 1)) / n;
    const a0 = s > 0 ? lo + t0 : hi - t1;
    const a1 = s > 0 ? lo + t1 : hi - t0;
    const top = r.y0 + (r.h * (i + 0.5)) / n; // altura de la pendiente en el centro del peldaño
    const min = [r.x0, r.y0, r.z0], max = [r.x1, top, r.z1];
    min[axis] = a0; max[axis] = a1;
    out.push({ min, max, faces: 'dddddd', hidden: true });
  }
  return out;
}

function buildRampGeometry(r) {
  const axis = rampAxis(r), s = rampSign(r);
  const across = axis === 0 ? 2 : 0;
  const lo = axis === 0 ? r.x0 : r.z0, hi = axis === 0 ? r.x1 : r.z1;
  const u0 = axis === 0 ? r.z0 : r.x0, u1 = axis === 0 ? r.z1 : r.x1;
  const L = hi - lo, y0 = r.y0, y1 = r.y0 + r.h;
  const P = (t, u, y) => {
    const p = [0, 0, 0];
    p[axis] = s > 0 ? lo + t : hi - t;
    p[across] = u; p[1] = y;
    return p;
  };
  const inside = P(L * 0.6, (u0 + u1) / 2, y0 + r.h * 0.3); // punto dentro de la cuña
  const polys = [
    [P(0, u0, y0), P(L, u0, y1), P(L, u1, y1), P(0, u1, y0)],   // pendiente
    [P(0, u0, y0), P(L, u0, y0), P(L, u0, y1)],                  // lateral
    [P(0, u1, y0), P(L, u1, y0), P(L, u1, y1)],                  // lateral
    [P(L, u0, y0), P(L, u1, y0), P(L, u1, y1), P(L, u0, y1)],   // extremo alto
  ];
  const pos = [], nor = [], uv = [], idx = [];
  for (const poly of polys) {
    const e1 = poly[1].map((x, i) => x - poly[0][i]);
    const e2 = poly[2].map((x, i) => x - poly[0][i]);
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const l = Math.hypot(...n) || 1;
    n = n.map((x) => x / l);
    const c = poly[0].map((_, i) => poly.reduce((a, v) => a + v[i], 0) / poly.length);
    const out = n[0] * (c[0] - inside[0]) + n[1] * (c[1] - inside[1]) + n[2] * (c[2] - inside[2]);
    const flip = out < 0;
    if (flip) n = n.map((x) => -x);
    // UV en coordenadas de mundo, sobre los dos ejes menos alineados con la normal
    const dom = [0, 1, 2].sort((a, b) => Math.abs(n[b]) - Math.abs(n[a]))[0];
    const [ua, va] = dom === 0 ? [2, 1] : dom === 1 ? [0, 2] : [0, 1];
    const base = pos.length / 3;
    poly.forEach((v) => {
      pos.push(v[0], v[1], v[2]);
      nor.push(n[0], n[1], n[2]);
      uv.push(v[ua] / TILE, v[va] / TILE);
    });
    for (let i = 1; i < poly.length - 1; i++) {
      if (flip) idx.push(base, base + i + 1, base + i);
      else idx.push(base, base + i, base + i + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const boxMesh = (min, max, material) => {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]),
    material,
  );
  m.position.set((min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2);
  return m;
};

export class World {
  constructor(level, tex) {
    this.level = level;
    this.tex = tex;
    this.group = new THREE.Group();
    this.statics = level.boxes.map((b) => ({ min: b.min.slice(), max: b.max.slice(), faces: b.faces }));
    for (const r of level.ramps || []) this.statics.push(...rampBoxes(r));
    this.time = 0;
    this.exit = level.exit;
    this.acid = level.acid;
    this.killY = level.killY;
    this.spawn = level.spawn;
    this.onSound = () => {};
    this._build();
  }

  _build() {
    const { level, tex, group } = this;

    for (const which of ['w', 'd']) {
      const g = buildFaceGeometry(this.statics, which);
      if (g) group.add(new THREE.Mesh(g, tex.materials[which]));
    }

    for (const r of level.ramps || []) group.add(new THREE.Mesh(buildRampGeometry(r), tex.materials.d));

    for (const l of level.lamps || []) group.add(boxMesh(l.min, l.max, tex.materials.lamp));
    for (const l of level.lights || []) {
      const pl = new THREE.PointLight(l.color, l.intensity, l.dist, 2);
      pl.position.set(...l.pos);
      group.add(pl);
    }
    group.add(new THREE.AmbientLight(0xffffff, 2.2));

    // Ácido
    this.acidMesh = null;
    if (level.acid) {
      const a = level.acid;
      const w = a.max[0] - a.min[0], d = a.max[1] - a.min[1];
      const map = tex.acid.clone();
      map.needsUpdate = true;
      map.repeat.set(w / 2, d / 2);
      const mat = new THREE.MeshBasicMaterial({ map, color: 0xb8ff90 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set((a.min[0] + a.max[0]) / 2, a.y, (a.min[1] + a.max[1]) / 2);
      group.add(m);
      this.acidMesh = m;
      const glow = new THREE.PointLight(0x6dff3a, 25, 14, 2);
      glow.position.set(m.position.x, a.y + 1.2, m.position.z);
      group.add(glow);
    }

    // Carteles de salida
    for (const s of level.signs || []) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s.size[0], s.size[1]), tex.materials.exit);
      m.position.set(...s.pos);
      m.rotation.y = s.axis === 'z' ? Math.PI : -Math.PI / 2;
      group.add(m);
    }

    // Puertas
    this.doors = (level.doors || []).map((d) => {
      const mat = new THREE.MeshLambertMaterial({ color: 0x2d6a55, emissive: 0x0b2c22 });
      const mesh = boxMesh(d.min, d.max, mat);
      group.add(mesh);
      return {
        id: d.id, base: { min: d.min.slice(), max: d.max.slice() }, shift: d.shift,
        open: 0, mesh, box: { min: d.min.slice(), max: d.max.slice(), faces: 'dddddd' },
      };
    });

    // Botones
    this.buttons = (level.buttons || []).map((b) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.55, 0.06, 28), tex.materials.buttonBase);
      base.position.y = 0.03;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 28), tex.materials.buttonOff);
      pad.position.y = 0.08;
      g.add(base, pad);
      g.position.set(b.x, b.y, b.z);
      group.add(g);
      return { ...b, pad, pressed: false };
    });

    // Cubos
    this.cubes = (level.cubes || []).map((p) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(CUBE_HALF * 2, CUBE_HALF * 2, CUBE_HALF * 2),
        tex.materials.cube,
      );
      group.add(mesh);
      const cube = {
        pos: p.slice(), vel: [0, 0, 0], half: [CUBE_HALF, CUBE_HALF, CUBE_HALF],
        start: p.slice(), held: false, mesh, box: { min: [0, 0, 0], max: [0, 0, 0], faces: 'dddddd' },
      };
      this.updateCubeBox(cube);
      return cube;
    });

    this.syncMeshes();
  }

  updateCubeBox(c) {
    for (let k = 0; k < 3; k++) {
      c.box.min[k] = c.pos[k] - c.half[k];
      c.box.max[k] = c.pos[k] + c.half[k];
    }
  }

  /** Cajas sólidas para el jugador (el cubo que lleva en las manos no cuenta). */
  solidsForPlayer() {
    const arr = [...this.statics];
    for (const d of this.doors) arr.push(d.box);
    for (const c of this.cubes) if (!c.held) arr.push(c.box);
    return arr;
  }

  /** Cajas sólidas para los cubos. */
  solidsForCubes() {
    return [...this.statics, ...this.doors.map((d) => d.box)];
  }

  /** Superficies contra las que se dispara el portal (los cubos bloquean pero no admiten portal). */
  portalTargets() {
    const arr = [...this.statics];
    for (const d of this.doors) arr.push(d.box);
    for (const c of this.cubes) if (!c.held) arr.push(c.box);
    return arr;
  }

  /** Botones, puertas y animaciones. */
  update(dt, player) {
    this.time += dt;

    // Botones
    const pressedIds = new Set();
    for (const b of this.buttons) {
      let pressed = false;
      const feetY = player.pos[1] - player.half[1];
      if (Math.hypot(player.pos[0] - b.x, player.pos[2] - b.z) < 0.6 && feetY <= b.y + 0.15 && feetY >= b.y - 0.3) pressed = true;
      for (const c of this.cubes) {
        if (Math.hypot(c.pos[0] - b.x, c.pos[2] - b.z) < 0.75 && c.pos[1] - CUBE_HALF <= b.y + 0.15 && c.pos[1] - CUBE_HALF >= b.y - 0.3) pressed = true;
      }
      if (pressed !== b.pressed) {
        b.pressed = pressed;
        b.pad.material = pressed ? this.tex.materials.buttonOn : this.tex.materials.buttonOff;
        b.pad.position.y = pressed ? 0.05 : 0.08;
        this.onSound('button', pressed);
      }
      if (pressed) pressedIds.add(b.door);
    }

    // Puertas
    for (const d of this.doors) {
      const target = pressedIds.has(d.id) ? 1 : 0;
      let next = d.open;
      if (target > d.open) next = Math.min(1, d.open + DOOR_SPEED * dt);
      else if (target < d.open) {
        // No cerrar sobre el jugador ni sobre un cubo
        const closed = { min: d.base.min, max: d.base.max };
        const pLo = [player.pos[0] - player.half[0], player.pos[1] - player.half[1], player.pos[2] - player.half[2]];
        const pHi = [player.pos[0] + player.half[0], player.pos[1] + player.half[1], player.pos[2] + player.half[2]];
        const blocked = overlaps(pLo, pHi, closed.min, closed.max, -0.2)
          || this.cubes.some((c) => overlaps(c.box.min, c.box.max, closed.min, closed.max, -0.2));
        if (!blocked) next = Math.max(0, d.open - DOOR_SPEED * dt);
      }
      if (next !== d.open) {
        if ((d.open === 0 && next > 0) || (d.open === 1 && next < 1)) this.onSound('door');
        d.open = next;
        for (let k = 0; k < 3; k++) {
          d.box.min[k] = d.base.min[k] + d.shift[k] * d.open;
          d.box.max[k] = d.base.max[k] + d.shift[k] * d.open;
        }
      }
    }

    if (this.acidMesh) {
      const m = this.acidMesh.material.map;
      m.offset.set(this.time * 0.04, this.time * 0.07);
    }
    this.syncMeshes();
  }

  syncMeshes() {
    for (const d of this.doors) {
      d.mesh.position.set(
        (d.box.min[0] + d.box.max[0]) / 2, (d.box.min[1] + d.box.max[1]) / 2, (d.box.min[2] + d.box.max[2]) / 2,
      );
    }
    for (const c of this.cubes) c.mesh.position.set(c.pos[0], c.pos[1], c.pos[2]);
  }

  inExit(p) {
    const e = this.exit;
    return p[0] > e.min[0] && p[0] < e.max[0] && p[1] > e.min[1] && p[1] < e.max[1] && p[2] > e.min[2] && p[2] < e.max[2];
  }

  /** ¿Cae un cuerpo en ácido o fuera del mapa? `feetY` es la altura de los pies o de la base. */
  isDeadly(x, feetY, z) {
    if (feetY < this.killY) return true;
    const a = this.acid;
    return !!(a && x > a.min[0] && x < a.max[0] && z > a.min[1] && z < a.max[1] && feetY < a.y + 0.25);
  }

  dispose() {
    const shared = new Set(Object.values(this.tex.materials));
    this.group.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material && !shared.has(o.material)) {
        if (o.material.map && o === this.acidMesh) o.material.map.dispose();
        o.material.dispose();
      }
    });
  }
}
