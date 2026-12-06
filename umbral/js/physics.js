// Física, trazado de rayos y colocación de portales. JavaScript puro (testeable en Node).
import { add, sub, scale, dot, cross, clamp } from './math.js';

const EPS = 1e-6;

export const PORTAL_HALF_W = 0.5;
export const PORTAL_HALF_H = 1.0;
const RIM = 0.08; // margen para que el anillo luminoso no sobresalga de la superficie
const FACE_INDEX = (axis, sign) => axis * 2 + (sign > 0 ? 0 : 1); // +x,-x,+y,-y,+z,-z

/* ---------------------------- AABB ---------------------------- */

export function overlaps(minA, maxA, minB, maxB, eps = EPS) {
  return (
    minA[0] < maxB[0] - eps && maxA[0] > minB[0] + eps &&
    minA[1] < maxB[1] - eps && maxA[1] > minB[1] + eps &&
    minA[2] < maxB[2] - eps && maxA[2] > minB[2] + eps
  );
}

/** Rayo contra caja. Devuelve la primera cara por la que entra, o null. */
export function rayBox(o, d, box) {
  let tmin = -Infinity, tmax = Infinity, axis = -1, sign = 0;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-12) {
      if (o[k] < box.min[k] || o[k] > box.max[k]) return null;
      continue;
    }
    let t1 = (box.min[k] - o[k]) / d[k];
    let t2 = (box.max[k] - o[k]) / d[k];
    if (t1 > t2) { const s = t1; t1 = t2; t2 = s; }
    if (t1 > tmin) { tmin = t1; axis = k; sign = -Math.sign(d[k]); }
    if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return null;
  }
  if (tmin < 0 || axis < 0) return null; // el origen está dentro o la caja queda detrás
  return { t: tmin, axis, sign };
}

export function raycastBoxes(o, d, boxes, maxT = 200) {
  let best = null;
  for (const box of boxes) {
    const h = rayBox(o, d, box);
    if (h && h.t <= maxT && (!best || h.t < best.t)) best = { ...h, box };
  }
  if (best) best.point = add(o, scale(d, best.t));
  return best;
}

/* ------------------------- Colisiones ------------------------- */

/**
 * Mueve un cuerpo AABB (pos = centro) eje a eje. `exempt` es un Set de cajas que se ignoran.
 * Devuelve { onGround, hitX, hitY, hitZ, ceiling }.
 */
export function moveBody(body, delta, boxes, exempt = null) {
  const res = { onGround: false, hitX: false, hitY: false, hitZ: false, ceiling: false };
  const h = body.half;
  const order = [0, 2, 1];
  for (const k of order) {
    if (delta[k] === 0) continue;
    body.pos[k] += delta[k];
    const lo = [body.pos[0] - h[0], body.pos[1] - h[1], body.pos[2] - h[2]];
    const hi = [body.pos[0] + h[0], body.pos[1] + h[1], body.pos[2] + h[2]];
    for (const b of boxes) {
      if (exempt && exempt.has(b)) continue;
      if (!overlaps(lo, hi, b.min, b.max)) continue;
      if (delta[k] > 0) {
        body.pos[k] = b.min[k] - h[k] - EPS;
        if (k === 1) res.ceiling = true;
      } else {
        body.pos[k] = b.max[k] + h[k] + EPS;
        if (k === 1) res.onGround = true;
      }
      body.vel[k] = 0;
      if (k === 0) res.hitX = true;
      if (k === 1) res.hitY = true;
      if (k === 2) res.hitZ = true;
      lo[k] = body.pos[k] - h[k];
      hi[k] = body.pos[k] + h[k];
    }
  }
  return res;
}

/** ¿Solapa el cuerpo con alguna caja no exenta? */
function blockedAt(body, boxes, exempt) {
  const h = body.half;
  const lo = [body.pos[0] - h[0], body.pos[1] - h[1], body.pos[2] - h[2]];
  const hi = [body.pos[0] + h[0], body.pos[1] + h[1], body.pos[2] + h[2]];
  for (const b of boxes) {
    if (exempt && exempt.has(b)) continue;
    if (overlaps(lo, hi, b.min, b.max)) return true;
  }
  return false;
}

/**
 * Como moveBody, pero si el cuerpo choca de lado puede subir un escalón de hasta `stepH` metros.
 * Así las rampas (hechas de peldaños finos) se recorren con suavidad.
 */
export function moveBodyStep(body, delta, boxes, exempt, stepH) {
  const start = body.pos.slice();
  const vel0 = body.vel.slice();
  const res = moveBody(body, delta, boxes, exempt);
  if (!(res.hitX || res.hitZ) || !(stepH > 0)) return res;

  const alt = { pos: start.slice(), half: body.half, vel: vel0.slice() };
  alt.pos[1] += stepH;
  if (blockedAt(alt, boxes, exempt)) return res;          // no hay hueco para subir
  moveBody(alt, [delta[0], 0, delta[2]], boxes, exempt);
  const drop = moveBody(alt, [0, -(stepH + 0.02), 0], boxes, exempt);
  const progress = (b) => Math.hypot(b.pos[0] - start[0], b.pos[2] - start[2]);
  if (drop.onGround && progress(alt) > progress(body) + 1e-3) {
    body.pos = alt.pos;
    body.vel = alt.vel;
    return { onGround: true, hitX: false, hitY: true, hitZ: false, ceiling: false };
  }
  return res;
}

/** Saca al cuerpo de cualquier caja en la que haya quedado metido (p. ej. tras un teletransporte). */
export function depenetrate(body, boxes, exempt = null, maxPush = 1.2) {
  const h = body.half;
  for (let iter = 0; iter < 6; iter++) {
    let moved = false;
    const lo = [body.pos[0] - h[0], body.pos[1] - h[1], body.pos[2] - h[2]];
    const hi = [body.pos[0] + h[0], body.pos[1] + h[1], body.pos[2] + h[2]];
    for (const b of boxes) {
      if (exempt && exempt.has(b)) continue;
      if (!overlaps(lo, hi, b.min, b.max)) continue;
      // Eje de menor penetración (se prefiere subir)
      let bestK = 1, bestPen = Infinity, bestDir = 1;
      for (let k = 0; k < 3; k++) {
        const up = hi[k] - b.min[k];
        const down = b.max[k] - lo[k];
        const pen = Math.min(up, down) + (k === 1 ? -0.05 : 0);
        if (pen < bestPen) { bestPen = pen; bestK = k; bestDir = up < down ? -1 : 1; }
      }
      const amount = bestDir < 0 ? hi[bestK] - b.min[bestK] : b.max[bestK] - lo[bestK];
      if (amount > maxPush) continue;
      body.pos[bestK] += bestDir * (amount + EPS);
      if (body.vel && Math.sign(body.vel[bestK]) === -bestDir) body.vel[bestK] = 0;
      moved = true;
      break;
    }
    if (!moved) return;
  }
}

/* ----------------------------- Portales ----------------------------- */

export function localCoords(portal, p) {
  const d = sub(p, portal.pos);
  return { a: dot(d, portal.right), b: dot(d, portal.up), n: dot(d, portal.n) };
}

function apertureBounds(portal, half, slack) {
  const r = portal.right;
  const ea = Math.abs(r[0]) * half[0] + Math.abs(r[1]) * half[1] + Math.abs(r[2]) * half[2];
  return {
    // Lateral: el cuerpo debe caber (con algo de tolerancia).
    a: Math.max(0.05, PORTAL_HALF_W - ea + slack),
    // Vertical / largo: basta con que el centro del cuerpo esté dentro del rectángulo del portal
    // (en Portal se puede entrar en uno colocado a la altura de los ojos aunque los pies queden por debajo).
    b: PORTAL_HALF_H + 0.1,
  };
}

/** ¿Está el cuerpo lo bastante cerca y centrado en el portal como para atravesar su pared? */
export function nearPortal(portal, p, half, depth = 1.4, slack = 0.3) {
  const l = localCoords(portal, p);
  const bnd = apertureBounds(portal, half, slack);
  return Math.abs(l.a) <= bnd.a && Math.abs(l.b) <= bnd.b && Math.abs(l.n) <= depth;
}

/** ¿Ha cruzado el plano del portal (de delante a detrás) dentro de su abertura? */
export function crossedPortal(portal, prev, now, half) {
  const dp = dot(sub(prev, portal.pos), portal.n);
  const l = localCoords(portal, now);
  if (!(dp > 0 && l.n <= 0 && l.n > -1.0)) return false;
  const bnd = apertureBounds(portal, half, 0.4);
  return Math.abs(l.a) <= bnd.a && Math.abs(l.b) <= bnd.b;
}

/** Punto que se vigila para teletransportar: la cabeza en techos, el centro en el resto. */
export function triggerPoint(pos, portal, eyeOffset) {
  const s = clamp(-portal.n[1], 0, 1);
  return [pos[0], pos[1] + s * eyeOffset, pos[2]];
}

function tangentExtents(right, up) {
  return [0, 1, 2].map((k) => Math.abs(right[k]) * PORTAL_HALF_W + Math.abs(up[k]) * PORTAL_HALF_H);
}

/**
 * Intenta abrir un portal donde apunta el rayo.
 * Devuelve { ok:true, portal } o { ok:false, reason }.
 */
export function placePortal(origin, dir, boxes, others, forwardHoriz, slot) {
  const hit = raycastBoxes(origin, dir, boxes, 200);
  if (!hit) return { ok: false, reason: 'nada' };
  const faceChar = hit.box.faces ? hit.box.faces[FACE_INDEX(hit.axis, hit.sign)] : 'd';
  if (faceChar !== 'w') return { ok: false, reason: 'superficie' };

  const n = [0, 0, 0];
  n[hit.axis] = hit.sign;

  let up;
  if (hit.axis === 1) {
    const [fx, fz] = forwardHoriz;
    up = Math.abs(fx) > Math.abs(fz) ? [Math.sign(fx) || 1, 0, 0] : [0, 0, Math.sign(fz) || 1];
  } else {
    up = [0, 1, 0];
  }
  const right = cross(up, n);
  const ext = tangentExtents(right, up);

  const center = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    if (k === hit.axis) {
      center[k] = hit.sign > 0 ? hit.box.max[k] : hit.box.min[k];
      continue;
    }
    const lo = hit.box.min[k] + ext[k] + RIM;
    const hi = hit.box.max[k] - ext[k] - RIM;
    if (lo > hi + 1e-9) return { ok: false, reason: 'pequeña' };
    center[k] = clamp(hit.point[k], lo, hi);
  }

  // La zona delante de la superficie debe estar libre de otras cajas
  const lo = [0, 0, 0], hi = [0, 0, 0];
  for (let k = 0; k < 3; k++) {
    if (k === hit.axis) {
      lo[k] = hit.sign > 0 ? center[k] : center[k] - 0.08;
      hi[k] = hit.sign > 0 ? center[k] + 0.08 : center[k];
    } else {
      lo[k] = center[k] - ext[k];
      hi[k] = center[k] + ext[k];
    }
  }
  for (const b of boxes) {
    if (b === hit.box) continue;
    if (overlaps(lo, hi, b.min, b.max, 1e-4)) return { ok: false, reason: 'obstruido' };
  }

  // No solaparse con el otro portal
  for (const q of others) {
    if (!q || q.slot === slot) continue;
    if (dot(q.n, n) < 0.99 || Math.abs(dot(sub(q.pos, center), n)) > 0.05) continue;
    const qe = tangentExtents(q.right, q.up);
    let overlap = true;
    for (let k = 0; k < 3; k++) {
      if (k === hit.axis) continue;
      if (Math.abs(center[k] - q.pos[k]) >= ext[k] + qe[k] - 1e-4) { overlap = false; break; }
    }
    if (overlap) return { ok: false, reason: 'solape' };
  }

  return {
    ok: true,
    portal: { slot, pos: center, n, up, right, host: hit.box, halfW: PORTAL_HALF_W, halfH: PORTAL_HALF_H },
  };
}
