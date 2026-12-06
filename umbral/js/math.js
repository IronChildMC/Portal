// Matemática pura (sin Three.js) para poder probarla en Node.
// Vectores = [x, y, z]. Matrices 3x3 = array de 9 en orden de filas.

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export const mulVec = (m, v) => [
  m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
  m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
  m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
];
export const transpose = (m) => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
export const mul = (a, b) => {
  const r = new Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++)
      r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
};

// Base de un portal: columnas = (derecha, arriba, normal).
export function frameMatrix(right, up, n) {
  return [right[0], up[0], n[0], right[1], up[1], n[1], right[2], up[2], n[2]];
}

const FLIP = [-1, 0, 0, 0, 1, 0, 0, 0, -1]; // giro de 180° sobre el eje "arriba" del portal

/** Rotación que lleva direcciones de la entrada A a la salida B. */
export function portalRotation(a, b) {
  const Ra = frameMatrix(a.right, a.up, a.n);
  const Rb = frameMatrix(b.right, b.up, b.n);
  return mul(Rb, mul(FLIP, transpose(Ra)));
}

export function transformPoint(p, a, b, rot = portalRotation(a, b)) {
  return add(b.pos, mulVec(rot, sub(p, a.pos)));
}

/** Orientación sin alabeo para yaw/pitch. Convención: f = (-sin(yaw)cos(p), sin(p), -cos(yaw)cos(p)). */
export function viewVectors(yaw, pitch) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  return {
    f: [-sy * cp, sp, -cy * cp],
    u: [sy * sp, cp, cy * sp],
  };
}

/**
 * A partir de un vector de mirada f y un "arriba" u (tras un teletransporte)
 * devuelve yaw, pitch y el alabeo residual que luego se amortigua.
 */
export function decomposeView(f, u, maxPitch = 1.5) {
  f = norm(f);
  const pitchRaw = Math.asin(clamp(f[1], -1, 1));
  let yaw;
  if (Math.abs(f[1]) > 0.9995) {
    // Mirando casi en vertical: el yaw sale del "arriba" de la cámara
    yaw = f[1] > 0 ? Math.atan2(u[0], u[2]) : Math.atan2(-u[0], -u[2]);
  } else {
    yaw = Math.atan2(-f[0], -f[2]);
  }
  const pitch = clamp(pitchRaw, -maxPitch, maxPitch);
  const { f: f0, u: u0 } = viewVectors(yaw, pitch);
  const uu = norm(sub(u, scale(f0, dot(u, f0)))); // u proyectado al plano perpendicular a f0
  const roll = Math.atan2(dot(f0, cross(u0, uu)), dot(u0, uu));
  return { yaw, pitch, roll };
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
