// Lógica del juego: jugador, cubos, portales, niveles.
import * as THREE from 'three';
import { createTextures } from './textures.js';
import { World, CUBE_HALF } from './world.js';
import { PortalSystem } from './portals.js';
import { LEVELS } from './levels.js';
import { Sound } from './audio.js';
import * as M from './math.js';
import * as P from './physics.js';

const GRAVITY = 22;
const JUMP = 7.4;
const MAX_SPEED = 6.2;
const GROUND_ACCEL = 10;
const FRICTION = 9;
const AIR_ACCEL = 12;
const AIR_CAP = 1.6;
const TERMINAL = 45;
const STEP = 1 / 120;
const PLAYER_HALF = [0.35, 0.9, 0.35];
const EYE_OFFSET = 0.72;        // del centro del cuerpo a los ojos
const STEP_HEIGHT = 0.4;        // altura máxima de escalón que se sube andando
const SNAP_DOWN = 0.35;         // distancia a la que el jugador se pega al suelo al bajar
const MIN_EXIT_SPEED = 3.5;     // velocidad mínima al salir de un portal
const HOLD_DIST = 1.6;
const REACH = 2.7;

const clamp = M.clamp;

export class Game {
  constructor(canvas, ui = {}) {
    this.ui = ui; // { subtitle(text,ms), prompt(text), portals(a,b), win(stats), dead(), levelLoaded(i) }
    this.canvas = canvas;
    this.settings = { sens: 1, fov: 78, volume: 0.6, quality: 'mid' };

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x0b0f14, 1);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, 1, 0.03, 300);
    this.camera.rotation.order = 'YXZ';
    this.tex = createTextures();
    this.portals = new PortalSystem(this.renderer, this.scene, this.settings.quality);
    this.sound = new Sound();

    this.keys = new Set();
    this.state = 'menu';              // menu | playing | dead | won
    this.levelIndex = 0;
    this.world = null;
    this.held = null;
    this.player = {
      pos: [0, 0, 0], vel: [0, 0, 0], half: PLAYER_HALF,
      yaw: 0, pitch: 0, roll: 0, onGround: false,
    };
    this.stats = { deaths: 0, shots: 0, time: 0 };
    this.acc = 0;
    this._exempt = new Set();
    this._exemptCube = new Set();
    this._prompt = '';

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  /* ----------------------------- Ajustes ----------------------------- */

  applySettings(s) {
    const prevQuality = this.settings.quality;
    Object.assign(this.settings, s);
    this.camera.fov = this.settings.fov;
    this.camera.updateProjectionMatrix();
    this.sound.setVolume(this.settings.volume);
    if (this.settings.quality !== prevQuality) this.portals.setQuality(this.settings.quality);
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  /* ------------------------------ Niveles ------------------------------ */

  loadLevel(index) {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    this.portals.clear();
    this.levelIndex = index;
    const level = LEVELS[index];
    this.world = new World(level, this.tex);
    this.world.onSound = (kind, arg) => this.sound[kind] && this.sound[kind](arg);
    this.scene.add(this.world.group);

    const sp = level.spawn;
    const p = this.player;
    p.pos = [sp.pos[0], sp.pos[1] + PLAYER_HALF[1] + 0.002, sp.pos[2]];
    p.vel = [0, 0, 0];
    p.yaw = sp.yaw; p.pitch = 0; p.roll = 0; p.onGround = false;
    this.held = null;
    this.levelTime = 0;
    this.introIdx = 0;
    this.hintsShown = new Set();
    this.acc = 0;
    this._notifyPortals();
    this.ui.prompt && this.ui.prompt('');
    this.updateCamera(0);
    this.ui.levelLoaded && this.ui.levelLoaded(index, level.name);
  }

  restart(countDeath = false) {
    if (countDeath) this.stats.deaths++;
    this.loadLevel(this.levelIndex);
    this.state = 'playing';
  }

  startRun(index) {
    this.stats = { deaths: 0, shots: 0, time: 0 };
    this.loadLevel(index);
    this.state = 'playing';
  }

  /* ------------------------------- Entrada ------------------------------- */

  keyDown(code) {
    if (this.state !== 'playing') return;
    this.keys.add(code);
    if (code === 'KeyE') this.toggleHold();
    if (code === 'KeyR') this.restart(false);
  }

  keyUp(code) { this.keys.delete(code); }

  mouseMove(dx, dy) {
    if (this.state !== 'playing') return;
    const k = 0.0022 * this.settings.sens;
    const p = this.player;
    p.yaw = M.wrapAngle(p.yaw - dx * k);
    p.pitch = clamp(p.pitch - dy * k, -1.5, 1.5);
  }

  mouseDown(button) {
    if (this.state !== 'playing') return;
    if (button === 0) this.shoot(0);
    else if (button === 2) this.shoot(1);
  }

  /* ------------------------------ Vista ------------------------------ */

  forward() { return M.viewVectors(this.player.yaw, this.player.pitch).f; }
  eye() {
    const p = this.player;
    return [p.pos[0], p.pos[1] + EYE_OFFSET, p.pos[2]];
  }

  updateCamera(dt) {
    const p = this.player;
    p.roll *= Math.exp(-6 * dt);
    if (Math.abs(p.roll) < 1e-4) p.roll = 0;
    const e = this.eye();
    this.camera.position.set(e[0], e[1], e[2]);
    this.camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
    if (p.roll) this.camera.rotateZ(-p.roll);
  }

  /* ----------------------------- Portales ----------------------------- */

  shoot(slot) {
    const f = this.forward();
    let fh = [f[0], f[2]];
    const l = Math.hypot(fh[0], fh[1]);
    fh = l < 0.05 ? [-Math.sin(this.player.yaw), -Math.cos(this.player.yaw)] : [fh[0] / l, fh[1] / l];
    const res = P.placePortal(this.eye(), f, this.world.portalTargets(), this.portals.data, fh, slot);
    this.stats.shots++;
    this.sound.shoot(slot);
    if (res.ok) {
      this.portals.set(slot, res.portal);
      this.sound.open(slot);
      this._notifyPortals();
    } else {
      this.sound.fizzle();
    }
  }

  _notifyPortals() {
    this.ui.portals && this.ui.portals(!!this.portals.data[0], !!this.portals.data[1]);
  }

  /** Cajas atravesables (las paredes donde hay un portal) para un cuerpo que está en la abertura. */
  _computeExempt(set, center, half) {
    set.clear();
    if (!this.portals.active) return set;
    for (const portal of this.portals.data) {
      if (P.nearPortal(portal, center, half)) set.add(portal.host);
    }
    return set;
  }

  _teleportPlayer(A, B) {
    const p = this.player;
    const rot = M.portalRotation(A, B);
    const pt = P.triggerPoint(p.pos, A, EYE_OFFSET);
    let out = M.transformPoint(pt, A, B, rot);
    const d = M.dot(M.sub(out, B.pos), B.n);
    if (d < 0.06) out = M.add(out, M.scale(B.n, 0.06 - d));
    const sB = clamp(-B.n[1], 0, 1);
    p.pos = [out[0], out[1] - sB * EYE_OFFSET, out[2]];

    let v = M.mulVec(rot, p.vel);
    const s = M.dot(v, B.n);
    if (s < MIN_EXIT_SPEED) v = M.add(v, M.scale(B.n, MIN_EXIT_SPEED - s));
    p.vel = v;

    // Orientación de la vista (con el alabeo actual)
    const { f, u: u0 } = M.viewVectors(p.yaw, p.pitch);
    const u = M.add(M.scale(u0, Math.cos(p.roll)), M.scale(M.cross(f, u0), Math.sin(p.roll)));
    const dec = M.decomposeView(M.mulVec(rot, f), M.mulVec(rot, u));
    p.yaw = dec.yaw; p.pitch = dec.pitch; p.roll = dec.roll;
    p.onGround = false;
    this.sound.teleport();
  }

  _teleportCube(c, A, B) {
    const rot = M.portalRotation(A, B);
    let out = M.transformPoint(c.pos, A, B, rot);
    const d = M.dot(M.sub(out, B.pos), B.n);
    if (d < 0.06) out = M.add(out, M.scale(B.n, 0.06 - d));
    c.pos = out;
    let v = M.mulVec(rot, c.vel);
    const s = M.dot(v, B.n);
    if (s < 2) v = M.add(v, M.scale(B.n, 2 - s));
    c.vel = v;
    this.sound.teleport();
  }

  /* ------------------------------ Cubos ------------------------------ */

  toggleHold() {
    if (this.held) {
      const c = this.held;
      c.held = false;
      c.vel = [this.player.vel[0] * 0.6, Math.max(0, this.player.vel[1] * 0.3), this.player.vel[2] * 0.6];
      this.held = null;
      this.sound.drop();
      return;
    }
    const c = this._cubeInSight();
    if (c) {
      c.held = true;
      this.held = c;
      this.sound.pickup();
    }
  }

  _cubeInSight() {
    const eye = this.eye(), f = this.forward();
    const wall = P.raycastBoxes(eye, f, [...this.world.statics, ...this.world.doors.map((d) => d.box)], REACH + 1);
    let best = null, bestT = REACH;
    for (const c of this.world.cubes) {
      // Se tolera un poco de margen para apuntar sin tanta precisión
      const grown = { min: c.box.min.map((x) => x - 0.12), max: c.box.max.map((x) => x + 0.12) };
      const h = P.rayBox(eye, f, grown);
      const inside = P.overlaps(eye, eye, grown.min, grown.max, -1e-6);
      const t = inside ? 0 : h ? h.t : null;
      if (t === null || t > bestT) continue;
      if (wall && wall.t < t) continue;
      best = c; bestT = t;
    }
    return best;
  }

  _stepCubes(dt) {
    const w = this.world;
    const solids = w.solidsForCubes();
    for (const c of w.cubes) {
      if (c.held) {
        const p = this.player;
        const pitch = clamp(p.pitch, -0.6, 0.8);
        const fv = M.viewVectors(p.yaw, pitch).f;
        const e = this.eye();
        const target = [e[0] + fv[0] * HOLD_DIST, e[1] + fv[1] * HOLD_DIST - 0.15, e[2] + fv[2] * HOLD_DIST];
        const dv = M.sub(target, c.pos);
        const dist = M.len(dv);
        if (dist > 3.4) { c.held = false; this.held = null; this.sound.drop(); }
        else {
          let v = M.scale(dv, 14);
          const sp = M.len(v);
          if (sp > 18) v = M.scale(v, 18 / sp);
          c.vel = v;
        }
      }
      if (!c.held) {
        c.vel[1] = Math.max(-TERMINAL, c.vel[1] - GRAVITY * dt);
      }

      const exempt = this._computeExempt(this._exemptCube, c.pos, c.half);
      const prev = c.pos.slice();
      const res = P.moveBody(c, [c.vel[0] * dt, c.vel[1] * dt, c.vel[2] * dt], solids, exempt);
      if (res.onGround && !c.held) {
        const k = Math.max(0, 1 - 10 * dt);
        c.vel[0] *= k; c.vel[2] *= k;
      }
      P.depenetrate(c, solids, exempt);

      if (this.portals.active) {
        for (let s = 0; s < 2; s++) {
          const A = this.portals.data[s], B = this.portals.data[1 - s];
          if (P.crossedPortal(A, P.triggerPoint(prev, A, 0), P.triggerPoint(c.pos, A, 0), c.half)) {
            this._teleportCube(c, A, B);
            break;
          }
        }
      }

      if (this.world.isDeadly(c.pos[0], c.pos[1] - CUBE_HALF, c.pos[2])) {
        c.pos = c.start.slice(); c.vel = [0, 0, 0];
        if (c.held) { c.held = false; this.held = null; }
        this.sound.fizzle();
      }
      w.updateCubeBox(c);
    }
  }

  /* ----------------------------- Jugador ----------------------------- */

  _accelerate(v, wish, wishSpeed, accel, dt) {
    const cur = v[0] * wish[0] + v[2] * wish[2];
    const add = wishSpeed - cur;
    if (add <= 0) return;
    const a = Math.min(accel * dt * wishSpeed, add);
    v[0] += wish[0] * a;
    v[2] += wish[2] * a;
  }

  _stepPlayer(dt) {
    const p = this.player, w = this.world;
    const k = this.keys;
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
    const iz = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
    let wish = [cy * ix - sy * iz, 0, -sy * ix - cy * iz];
    const wl = Math.hypot(wish[0], wish[2]);
    if (wl > 0) wish = [wish[0] / wl, 0, wish[2] / wl];

    if (p.onGround) {
      const speed = Math.hypot(p.vel[0], p.vel[2]);
      if (speed > 0) {
        const drop = Math.max(speed, 2) * FRICTION * dt;
        const ns = Math.max(0, speed - drop) / speed;
        p.vel[0] *= ns; p.vel[2] *= ns;
      }
      if (wl > 0) this._accelerate(p.vel, wish, MAX_SPEED, GROUND_ACCEL, dt);
      if (k.has('Space')) { p.vel[1] = JUMP; p.onGround = false; }
    } else if (wl > 0) {
      this._accelerate(p.vel, wish, Math.min(MAX_SPEED, AIR_CAP), AIR_ACCEL, dt);
    }
    p.vel[1] = Math.max(-TERMINAL, p.vel[1] - GRAVITY * dt);

    const solids = w.solidsForPlayer();
    const exempt = this._computeExempt(this._exempt, p.pos, p.half);
    const prev = p.pos.slice();
    const fallSpeed = -p.vel[1];
    const wasGround = p.onGround;
    const res = P.moveBodyStep(p, [p.vel[0] * dt, p.vel[1] * dt, p.vel[2] * dt], solids, exempt, wasGround ? STEP_HEIGHT : 0);
    if (wasGround && !res.onGround && p.vel[1] <= 0) {
      // Pegarse al suelo al bajar rampas o peldaños pequeños
      const save = p.pos.slice();
      const r = P.moveBody(p, [0, -SNAP_DOWN, 0], solids, exempt);
      if (r.onGround) res.onGround = true;
      else p.pos = save;
    }
    if (res.onGround && !p.onGround && fallSpeed > 7) this.sound.land(fallSpeed);
    p.onGround = res.onGround;
    P.depenetrate(p, solids, exempt);

    if (this.portals.active) {
      for (let s = 0; s < 2; s++) {
        const A = this.portals.data[s], B = this.portals.data[1 - s];
        const a = P.triggerPoint(prev, A, EYE_OFFSET), b = P.triggerPoint(p.pos, A, EYE_OFFSET);
        if (P.crossedPortal(A, a, b, p.half)) { this._teleportPlayer(A, B); break; }
      }
    }
  }

  /* ----------------------------- Bucle ----------------------------- */

  say(text) {
    this.ui.subtitle && this.ui.subtitle(text, Math.max(3800, text.length * 75));
  }

  update(dt) {
    dt = Math.min(dt, 0.05);
    const w = this.world;
    if (!w) return;

    if (this.state === 'playing') {
      this.levelTime += dt;
      this.stats.time += dt;
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP && n++ < 10) {
        this._stepPlayer(STEP);
        this._stepCubes(STEP);
        this.acc -= STEP;
      }
      w.update(dt, this.player);

      const p = this.player;
      if (w.isDeadly(p.pos[0], p.pos[1] - p.half[1], p.pos[2])) this._die();
      else if (w.inExit(p.pos)) this._win();

      // Subtítulos
      const intro = w.level.intro || [];
      while (this.introIdx < intro.length && this.levelTime >= intro[this.introIdx].t) {
        this.say(intro[this.introIdx].text);
        this.introIdx++;
      }
      (w.level.hints || []).forEach((h, i) => {
        if (this.hintsShown.has(i)) return;
        if (p.pos[0] > h.min[0] && p.pos[0] < h.max[0] && p.pos[1] > h.min[1] && p.pos[1] < h.max[1] && p.pos[2] > h.min[2] && p.pos[2] < h.max[2]) {
          this.hintsShown.add(i);
          this.say(h.text);
        }
      });

      // Indicación de «coger cubo»
      let prompt = '';
      if (this.held) prompt = 'E · soltar';
      else if (this._cubeInSight()) prompt = 'E · coger cubo';
      if (prompt !== this._prompt) { this._prompt = prompt; this.ui.prompt && this.ui.prompt(prompt); }
    } else if (this.state === 'menu') {
      // Cámara lenta de fondo
      this.player.yaw += dt * 0.05;
    }

    this.updateCamera(dt);
  }

  render(dt) {
    if (!this.world) return;
    this.portals.render(this.camera, dt);
  }

  _die() {
    if (this.state !== 'playing') return;
    this.state = 'dead';
    this.sound.death();
    this.held = null;
    this.ui.dead && this.ui.dead();
  }

  _win() {
    if (this.state !== 'playing') return;
    this.state = 'won';
    this.sound.win();
    this.ui.win && this.ui.win({ ...this.stats, level: this.levelIndex });
  }
}

export const LEVEL_COUNT = LEVELS.length;
export const LEVEL_NAMES = LEVELS.map((l) => l.name);
