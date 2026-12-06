// Definición de las cámaras de prueba.
// Caras de cada caja, en este orden: +x, -x, +y, -y, +z, -z  ('w' = blanca/portalable, 'd' = oscura)
//
// Convención de ángulos: la mirada es (-sin(yaw), 0, -cos(yaw)).
//   mirar a +z  -> yaw = Math.PI
//   mirar a +x  -> yaw = -Math.PI / 2

const FACE_Z = Math.PI;
const FACE_X = -Math.PI / 2;

const B = (x0, y0, z0, x1, y1, z1, faces = 'dddddd') => ({
  min: [x0, y0, z0],
  max: [x1, y1, z1],
  faces: faces.length === 1 ? faces.repeat(6) : faces,
});

const swapXZ = (a) => [a[2], a[1], a[0]];
const swapFaces = (f) => f[4] + f[5] + f[2] + f[3] + f[0] + f[1];

/**
 * Pared con un hueco y un pasillo de salida.
 * axis 'z': el pasillo avanza hacia +z; axis 'x': hacia +x.
 * c = centro lateral, wall = coordenada donde empieza el muro (grosor 1),
 * lat = [a, b] extremos laterales de la sala, ybot/y0/ytop = alturas.
 */
function tunnel(axis, o) {
  const { c, wall, lat, ybot, y0, ytop, door = null } = o;
  const w = 3, h = 3.4, len = 5;
  const [a, b] = lat;
  const hw = w / 2;
  const boxes = [
    B(a - 1, ybot, wall, c - hw, ytop, wall + 1),
    B(c + hw, ybot, wall, b + 1, ytop, wall + 1),
    B(c - hw, y0 + h, wall, c + hw, ytop, wall + 1),
    B(c - hw - 1, y0 - 1, wall, c + hw + 1, y0, wall + len + 1),
    B(c - hw - 1, y0 + h, wall, c + hw + 1, y0 + h + 1, wall + len + 1),
    B(c - hw - 1, y0, wall + 1, c - hw, y0 + h, wall + len + 1),
    B(c + hw, y0, wall + 1, c + hw + 1, y0 + h, wall + len + 1),
    B(c - hw, y0, wall + len, c + hw, y0 + h, wall + len + 1),
  ];
  if (ybot < y0) boxes.push(B(c - hw, ybot, wall, c + hw, y0, wall + 1));

  const res = {
    boxes,
    lamps: [{ min: [c - 0.6, y0 + h - 0.07, wall + 1.6], max: [c + 0.6, y0 + h, wall + len - 0.6] }],
    lights: [{ pos: [c, y0 + h - 0.6, wall + len / 2 + 0.5], color: 0x8dffc8, intensity: 18, dist: 10 }],
    doors: [],
    exit: { min: [c - hw, y0, wall + len - 1.6], max: [c + hw, y0 + h, wall + len] },
    signs: [{ pos: [c, y0 + h - 0.55, wall + len - 0.03], size: [1.9, 0.48], axis: 'z' }],
  };
  if (door) {
    res.doors.push({
      id: door,
      min: [c - hw, y0, wall + 0.2],
      max: [c + hw, y0 + h, wall + 0.6],
      shift: [0, h, 0],
    });
  }

  if (axis === 'x') {
    res.boxes = res.boxes.map((bx) => ({ min: swapXZ(bx.min), max: swapXZ(bx.max), faces: swapFaces(bx.faces) }));
    res.lamps = res.lamps.map((l) => ({ min: swapXZ(l.min), max: swapXZ(l.max) }));
    res.lights = res.lights.map((l) => ({ ...l, pos: swapXZ(l.pos) }));
    res.doors = res.doors.map((d) => ({ ...d, min: swapXZ(d.min), max: swapXZ(d.max), shift: swapXZ(d.shift) }));
    res.exit = { min: swapXZ(res.exit.min), max: swapXZ(res.exit.max) };
    res.signs = res.signs.map((s) => ({ ...s, pos: swapXZ(s.pos), axis: 'x' }));
  }
  return res;
}

const merge = (base, t) => ({
  boxes: [...base.boxes, ...t.boxes],
  lamps: [...(base.lamps || []), ...t.lamps],
  lights: [...(base.lights || []), ...t.lights],
  doors: [...(base.doors || []), ...t.doors],
  signs: t.signs,
  exit: t.exit,
});

/* ------------------------------------------------------------------ */
/* Cámara 01 · Primer paso                                            */
/* ------------------------------------------------------------------ */
function level1() {
  const base = {
    boxes: [
      B(-1, -8, -1, 11, 0, 9),                 // plataforma de inicio
      B(-1, -8, 15, 11, 0, 22),                // plataforma de salida
      B(-1, -8, -1, 11, 6, 0),                 // pared trasera
      B(-1, 6, -1, 11, 7, 23),                 // techo
      B(10, -8, -1, 11, 6, 23),                // pared derecha
      // pared izquierda por tramos (los blancos admiten portales)
      B(-1, 0, -1, 0, 6, 2),
      B(-1, 0, 2, 0, 6, 8, 'wddddd'),
      B(-1, -8, 8, 0, 6, 16),
      B(-1, 0, 16, 0, 6, 21, 'wddddd'),
      B(-1, 0, 21, 0, 6, 23),
    ],
    lamps: [
      { min: [3, 5.93, 2], max: [7, 6, 6] },
      { min: [3, 5.93, 17], max: [7, 6, 20] },
    ],
    lights: [
      { pos: [5, 5, 4], color: 0xfff1d6, intensity: 30, dist: 16 },
      { pos: [5, 5, 12], color: 0xdbe8ff, intensity: 20, dist: 16 },
      { pos: [5, 5, 18.5], color: 0xfff1d6, intensity: 30, dist: 16 },
    ],
  };
  const t = tunnel('z', { c: 5, wall: 22, lat: [0, 10], ybot: -8, y0: 0, ytop: 6 });
  return {
    id: 1,
    name: 'Cámara 01 · Primer paso',
    ...merge(base, t),
    cubes: [],
    buttons: [],
    spawn: { pos: [5, 0, 3], yaw: FACE_Z },
    acid: { y: -6.5, min: [0, 9], max: [10, 15] },
    killY: -9,
    intro: [
      { t: 1.0, text: 'Bienvenido al Programa de Pruebas Umbral. Por favor, no toque nada que no esté diseñado para ser tocado.' },
      { t: 7.5, text: 'Clic izquierdo abre un portal azul; clic derecho, uno naranja. Solo funcionan sobre superficies blancas.' },
    ],
    hints: [
      { min: [0, 0, 7.4], max: [10, 3, 9], text: 'Ese hueco es, técnicamente, un abismo. Le recomiendo no saltar.' },
      { min: [0, 0, 15], max: [10, 3, 22], text: 'Impresionante. Casi parece que sabe lo que hace.' },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Cámara 02 · Carga útil                                             */
/* ------------------------------------------------------------------ */
function level2() {
  const base = {
    boxes: [
      B(-1, -8, -1, 13, 0, 10),
      B(-1, -8, 17, 13, 0, 26),
      B(-1, -8, -1, 13, 6, 0),
      B(-1, 6, -1, 13, 7, 27),
      B(12, -8, -1, 13, 6, 27),
      B(-1, 0, -1, 0, 6, 2),
      B(-1, 0, 2, 0, 6, 9, 'wddddd'),
      B(-1, -8, 9, 0, 6, 19),
      B(-1, 0, 19, 0, 6, 24, 'wddddd'),
      B(-1, 0, 24, 0, 6, 27),
    ],
    lamps: [
      { min: [4, 5.93, 2], max: [8, 6, 6] },
      { min: [4, 5.93, 19], max: [8, 6, 23] },
    ],
    lights: [
      { pos: [6, 5, 4], color: 0xfff1d6, intensity: 30, dist: 16 },
      { pos: [6, 5, 13.5], color: 0xdbe8ff, intensity: 20, dist: 18 },
      { pos: [6, 5, 21], color: 0xfff1d6, intensity: 30, dist: 16 },
    ],
  };
  const t = tunnel('z', { c: 6, wall: 26, lat: [0, 12], ybot: -8, y0: 0, ytop: 6, door: 'd1' });
  return {
    id: 2,
    name: 'Cámara 02 · Carga útil',
    ...merge(base, t),
    cubes: [[3, 0.3, 4]],
    buttons: [{ x: 6, z: 21.5, y: 0, door: 'd1' }],
    spawn: { pos: [7, 0, 2], yaw: FACE_Z },
    acid: { y: -6.5, min: [0, 10], max: [12, 17] },
    killY: -9,
    intro: [
      { t: 1.0, text: 'La puerta de salida está cerrada. Un botón de presión la abrirá. Un botón, además, no tiene opiniones.' },
      { t: 8.0, text: 'Pulse E para coger el cubo. Los portales dejan pasar objetos, y también cubos.' },
    ],
    hints: [
      { min: [0, 0, 17], max: [12, 3, 26], text: 'El cubo sobre el botón mantendrá la puerta abierta. Usted, desgraciadamente, no es un cubo.' },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Cámara 03 · Trampilla                                              */
/* ------------------------------------------------------------------ */
function level3() {
  const base = {
    boxes: [
      B(-1, -10, -1, 13, 0, 8, 'ddwddd'),      // plataforma de inicio: SUELO blanco
      B(-1, -10, 20, 13, 0, 40),               // plataforma de salida: todo oscuro
      B(-1, -12, -1, 13, -10, 41),             // fondo del foso
      B(-1, -10, -1, 13, 12, 0),               // pared trasera
      B(-1, 12, -1, 13, 13, 41, 'dddwdd'),     // techo: cara inferior blanca
      B(-1, -10, -1, 0, 12, 41),               // pared izquierda
      B(12, -10, -1, 13, 12, 41),              // pared derecha
    ],
    lamps: [
      { min: [4, 11.93, 2], max: [8, 12, 6] },
      { min: [4, 11.93, 12], max: [8, 12, 16] },
      { min: [4, 11.93, 28], max: [8, 12, 32] },
    ],
    lights: [
      { pos: [6, 9, 4], color: 0xfff1d6, intensity: 70, dist: 26 },
      { pos: [6, 9, 14], color: 0xdbe8ff, intensity: 60, dist: 26 },
      { pos: [6, 9, 30], color: 0xfff1d6, intensity: 70, dist: 28 },
      { pos: [6, -4, 14], color: 0x6dff3a, intensity: 40, dist: 18 },
    ],
  };
  const t = tunnel('z', { c: 6, wall: 40, lat: [0, 12], ybot: -10, y0: 0, ytop: 12 });
  return {
    id: 3,
    name: 'Cámara 03 · Trampilla',
    ...merge(base, t),
    cubes: [],
    buttons: [],
    spawn: { pos: [6, 0, 3], yaw: FACE_Z },
    acid: { y: -9.5, min: [0, 8], max: [12, 20] },
    killY: -9,
    intro: [
      { t: 1.0, text: 'Cámara 03. El foso es demasiado ancho para saltarlo. Afortunadamente, el techo también es una superficie.' },
      { t: 8.0, text: 'Los portales no solo sirven de puertas: también son trampillas. Un portal en el suelo y otro en el techo, al otro lado.' },
    ],
    hints: [
      { min: [0, 0, 20], max: [12, 3, 40], text: 'Una caída de doce metros. Está comprobado que a los sujetos de prueba les gusta.' },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Cámara 04 · El pozo                                                */
/* ------------------------------------------------------------------ */
function level4() {
  const base = {
    boxes: [
      B(-1, -1, -1, 17, 0, 13, 'ddwddd'),      // suelo blanco
      B(-1, 26, -1, 17, 27, 13, 'dddwdd'),     // techo blanco (cara inferior)
      B(-1, 0, -1, 0, 26, 13, 'wddddd'),       // pared izquierda blanca
      B(-1, 0, -1, 17, 26, 0),                 // pared trasera
      B(-1, 0, 12, 17, 26, 13),                // pared delantera
      B(11, 0, 0, 16, 10, 12),                 // pilar-repisa (cima a 10 m)
    ],
    lamps: [
      { min: [3, 25.93, 4], max: [8, 26, 8] },
    ],
    lights: [
      { pos: [5, 22, 6], color: 0xdbe8ff, intensity: 120, dist: 40 },
      { pos: [5, 12, 6], color: 0xfff1d6, intensity: 100, dist: 34 },
      { pos: [5, 3, 6], color: 0xfff1d6, intensity: 60, dist: 22 },
      { pos: [13.5, 12, 6], color: 0xbfffd0, intensity: 40, dist: 18 },
    ],
  };
  const t = tunnel('x', { c: 6, wall: 16, lat: [0, 12], ybot: 0, y0: 10, ytop: 26 });
  return {
    id: 4,
    name: 'Cámara 04 · El pozo',
    ...merge(base, t),
    cubes: [],
    buttons: [],
    spawn: { pos: [3, 0, 6], yaw: FACE_X },
    acid: null,
    killY: -5,
    intro: [
      { t: 1.0, text: 'Última cámara. Hemos retirado las escaleras por motivos de presupuesto.' },
      { t: 7.0, text: 'La salida está arriba, al otro lado. Los portales conservan la velocidad: quien entra corriendo, sale corriendo, aunque sea desde el techo.' },
    ],
    hints: [
      { min: [0, 6, 0], max: [11, 26, 12], text: 'Cuanto más cae, más rápido va. Un portal en el suelo y otro justo encima, en el techo, forman un bucle de caída infinita.' },
    ],
  };
}

/* ------------------------------------------------------------------ */
/* Cámara 05 · Sala de pruebas (final, de juego libre)                */
/* ------------------------------------------------------------------ */
function level5() {
  const H = 14; // altura de la sala
  const base = {
    boxes: [
      // Suelo: mitad delantera blanca, mitad trasera oscura con un foso de ácido
      B(-1, -1, -1, 25, 0, 15, 'ddwddd'),
      B(-1, -4, 15, 25, 0, 18),
      B(-1, -4, 26, 25, 0, 30),
      B(-1, -4, 18, 14, 0, 26),
      B(22, -4, 18, 25, 0, 26),
      B(14, -5, 18, 22, -4, 26),                 // fondo del foso
      // Paredes: unas blancas (admiten portales) y otras oscuras
      B(-1, -1, -1, 25, H, 0, 'ddddwd'),         // trasera: blanca
      B(-1, -1, 0, 0, H, 12, 'wddddd'),          // izquierda, tramo blanco
      B(-1, -1, 12, 0, H, 30),                   // izquierda, tramo oscuro
      B(24, -1, 0, 25, H, 15, 'dwdddd'),         // derecha, tramo blanco
      B(24, -1, 15, 25, H, 30),                  // derecha, tramo oscuro
      // Techo: blanco delante, oscuro detrás
      B(-1, H, -1, 25, H + 1, 15, 'dddwdd'),
      B(-1, H, 15, 25, H + 1, 31),
      // Plataforma alta (5 m) a la que se sube por la rampa 1
      B(0, 0, 16, 8, 5, 28, 'ddwddd'),
      // Repisa baja (2,5 m) a la que se sube por la rampa 2
      B(20, 0, 2, 24, 2.5, 9, 'ddwddd'),
    ],
    lamps: [
      { min: [5, H - 0.07, 5], max: [8, H, 8] },
      { min: [16, H - 0.07, 5], max: [19, H, 8] },
      { min: [5, H - 0.07, 17], max: [8, H, 20] },
      { min: [16, H - 0.07, 17], max: [19, H, 20] },
      { min: [5, H - 0.07, 24], max: [8, H, 27] },
      { min: [16, H - 0.07, 24], max: [19, H, 27] },
    ],
    lights: [
      { pos: [6, 11, 6.5], color: 0xfff1d6, intensity: 110, dist: 32 },
      { pos: [17.5, 11, 6.5], color: 0xfff1d6, intensity: 110, dist: 32 },
      { pos: [6, 11, 18.5], color: 0xdbe8ff, intensity: 110, dist: 32 },
      { pos: [17.5, 11, 18.5], color: 0xdbe8ff, intensity: 110, dist: 32 },
      { pos: [6, 11, 25.5], color: 0xfff1d6, intensity: 90, dist: 30 },
      { pos: [17.5, 11, 25.5], color: 0xfff1d6, intensity: 90, dist: 30 },
    ],
  };
  const t = tunnel('z', { c: 12, wall: 30, lat: [0, 24], ybot: -1, y0: 0, ytop: H, door: 'dE' });
  return {
    id: 5,
    name: 'Cámara 05 · Sala de pruebas',
    ...merge(base, t),
    ramps: [
      { x0: 1, z0: 4, x1: 7, z1: 16, y0: 0, h: 5, rise: '+z' },     // rampa 1: hasta la plataforma alta
      { x0: 12, z0: 4, x1: 20, z1: 9, y0: 0, h: 2.5, rise: '+x' },  // rampa 2: hasta la repisa
    ],
    cubes: [[10, 0.3, 12.5], [12.5, 0.3, 12.5]],
    buttons: [
      { x: 14, z: 13, y: 0, door: 'dE' },     // en el suelo
      { x: 4, z: 24, y: 5, door: 'dE' },      // sobre la plataforma alta
    ],
    spawn: { pos: [9.5, 0, 2], yaw: FACE_Z },
    acid: { y: -2.5, min: [14, 18], max: [22, 26] },
    killY: -8,
    intro: [
      { t: 1.0, text: 'Sala de pruebas final. Rampas, suelos, techos, paredes, cubos, botones, puertas y ácido, todo en una sola habitación. Rompa lo que quiera: está presupuestado.' },
      { t: 10.0, text: 'La salida está al fondo, tras una puerta. Cualquiera de los dos botones la abre. O no salga: aquí nadie le mete prisa.' },
    ],
    hints: [
      { min: [1, 0, 3], max: [7, 6, 16], text: 'Las rampas no admiten portales, pero sí cubos y sujetos de prueba. Las superficies blancas, en cambio, son todo suyo.' },
      { min: [13, 0, 14.5], max: [23, 3, 18.5], text: 'Ácido. Los cubos que caen vuelven a su sitio; usted, con menos suerte, también, pero con papeleo.' },
      { min: [0, 4.5, 16], max: [8, 9, 28], text: 'Cinco metros de altura. Un portal en el suelo, otro en la pared de enfrente, y la gravedad hace el resto.' },
      { min: [19.5, 2, 2], max: [24, 6, 9], text: 'La repisa. Útil para probar caídas cortas y para quedarse mirando el techo con aire pensativo.' },
    ],
  };
}

export const LEVELS = [level1(), level2(), level3(), level4(), level5()];
