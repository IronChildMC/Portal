// Partidas simuladas sin gráficos (Three.js sustituido por un stub): cada cámara debe poder completarse.
import { makeGame, look, run, walkTo, log } from './lib.mjs';

let fails = 0;
const check = (cond, msg) => { console.log(cond ? 'PASS' : 'FAIL', msg); if (!cond) fails++; };
const fresh = (level) => { log.length = 0; const g = makeGame(); g.startRun(level); run(g, 30); return g; };

// Cámara 01: dos portales en las paredes blancas para cruzar el foso
{
  const g = fresh(0);
  look(g, [0, 1.62, 5]); g.mouseDown(0);
  look(g, [0, 1.62, 18.5]); g.mouseDown(2);
  walkTo(g, 0, 5, 400);
  run(g, 10);
  check(g.player.pos[2] > 15, 'Cámara 01: el portal lleva al otro lado del foso');
  walkTo(g, 5, 26.6, 900, 0.3); run(g, 30);
  check(log.includes('WIN'), 'Cámara 01: se alcanza la salida');
}

// Cámara 02: cubo + botón + puerta
{
  const g = fresh(1);
  const cube = g.world.cubes[0];
  walkTo(g, 4.5, 3.2, 300, 0.3);
  look(g, cube.pos); g.keyDown('KeyE');
  check(!!g.held, 'Cámara 02: se puede coger el cubo');
  look(g, [0, 1.62, 6]); g.mouseDown(0);
  look(g, [0, 1.62, 21.5]); g.mouseDown(2);
  for (let i = 0; i < 400 && g.player.pos[2] < 15; i++) {
    const p = g.player.pos;
    g.player.yaw = Math.atan2(p[0], p[2] - 6); g.player.pitch = 0;
    g.keys.add('KeyW'); g.update(1 / 60);
  }
  g.keys.delete('KeyW'); run(g, 80);
  check(cube.pos[2] > 15 && g.player.pos[2] > 15, 'Cámara 02: cubo y jugador cruzan el foso');
  for (let i = 0; i < 5 && !g.held; i++) { look(g, cube.pos); g.keyDown('KeyE'); if (!g.held) walkTo(g, cube.pos[0] + 0.8, cube.pos[2], 120, 0.3); }
  walkTo(g, 6, 19.6, 600, 0.2);
  g.player.yaw = Math.PI; g.player.pitch = -0.35; run(g, 40);
  g.keyDown('KeyE'); run(g, 90);
  check(g.world.buttons[0].pressed && g.world.doors[0].open === 1, 'Cámara 02: el cubo sobre el botón abre la puerta');
  walkTo(g, 9, 21, 400, 0.3); walkTo(g, 9, 24.5, 400, 0.3); walkTo(g, 6, 29.5, 900, 0.3); run(g, 20);
  check(log.includes('WIN'), 'Cámara 02: se alcanza la salida');
}

// Cámara 03: portal en el suelo + portal en el techo, al otro lado
{
  const g = fresh(2);
  look(g, [6, 0, 6.5]); g.mouseDown(0);
  look(g, [6, 12, 30]); g.mouseDown(2);
  walkTo(g, 6, 6.5, 400, 0.15);
  for (let i = 0; i < 240; i++) { g.update(1 / 60); if (g.player.pos[2] > 20 && g.player.onGround) break; }
  check(g.player.pos[2] > 20, 'Cámara 03: la trampilla lleva al otro lado');
  walkTo(g, 6, 44.4, 900, 0.3); run(g, 20);
  check(log.includes('WIN'), 'Cámara 03: se alcanza la salida');
}

// Cámara 04: bucle suelo-techo que conserva la velocidad hasta el pilar
{
  const g = fresh(3);
  look(g, [6.5, 0, 6]); g.mouseDown(0);
  look(g, [6.5, 26, 6]); g.mouseDown(2);
  walkTo(g, 6.5, 6, 300, 0.1); run(g, 150);
  check(g.player.pos[0] > 11 && Math.abs(g.player.pos[1] - 10.9) < 0.05, 'Cámara 04: se aterriza sobre el pilar');
  walkTo(g, 20.6, 6, 600, 0.2); run(g, 30);
  check(log.includes('WIN'), 'Cámara 04: se alcanza la salida');
}

// Cámara 04: un bucle sin impulso es estable (velocidad acotada, no se atraviesa el suelo)
{
  const g = fresh(3);
  look(g, [6.5, 0, 6]); g.mouseDown(0);
  look(g, [6.5, 26, 6]); g.mouseDown(2);
  g.player.pos[0] = 6.5; g.player.pos[2] = 6;
  let minY = 99, maxSpeed = 0;
  for (let i = 0; i < 720; i++) { g.update(1 / 60); minY = Math.min(minY, g.player.pos[1]); maxSpeed = Math.max(maxSpeed, Math.hypot(...g.player.vel)); }
  check(minY > -0.5 && maxSpeed <= 45.5 && g.state === 'playing', 'Bucle infinito: estable (y mínima ' + minY.toFixed(2) + ', vmax ' + maxSpeed.toFixed(1) + ')');
}

// Muerte en el ácido y reinicio
{
  const g = fresh(0);
  g.player.pos = [5, -6.9, 12];
  run(g, 5);
  check(g.state === 'dead' || log.includes('DEAD'), 'Cámara 01: el ácido mata');
}

// Cámara 05: sala de pruebas (rampas, portales, botones, ácido, salida)
{
  const g = fresh(4);
  check(g.world.statics.some((b) => b.hidden), 'Cámara 05: las rampas generan peldaños de colisión');

  // Portales: sí sobre blanco, no sobre rampa ni sobre pared oscura
  look(g, [4, 2.5, 10]); g.mouseDown(0);
  check(!g.portals.data[0], 'Cámara 05: no se abre un portal sobre la rampa');
  look(g, [24, 5, 22]); g.mouseDown(0);
  check(!g.portals.data[0], 'Cámara 05: no se abre un portal sobre la pared oscura');
  look(g, [14, 0, 2]); g.mouseDown(0);
  look(g, [24, 5, 8]); g.mouseDown(2);
  check(!!g.portals.data[0] && !!g.portals.data[1], 'Cámara 05: sí sobre el suelo blanco y la pared blanca');
  g.portals.clear();

  // Subir la rampa 1 hasta la plataforma (5 m) sin despegarse del suelo
  walkTo(g, 4, 3, 300, 0.2);
  let air = 0;
  g.keys.add('KeyW');
  for (let i = 0; i < 700 && g.player.pos[2] < 21; i++) {
    g.player.yaw = Math.atan2(-(4 - g.player.pos[0]), -(21 - g.player.pos[2])); g.player.pitch = 0;
    g.update(1 / 60);
    if (!g.player.onGround) air++;
  }
  g.keys.delete('KeyW'); run(g, 20);
  check(Math.abs(g.player.pos[1] - 5.9) < 0.05 && air === 0, `Cámara 05: sube la rampa hasta la plataforma (y=${g.player.pos[1].toFixed(2)}, ${air} fotogramas en el aire)`);
  walkTo(g, 4, 24, 300, 0.25); run(g, 30);
  check(g.world.buttons[1].pressed, 'Cámara 05: el botón de la plataforma se pulsa');

  // Bajarla
  let airDown = 0;
  g.keys.add('KeyW');
  for (let i = 0; i < 900 && g.player.pos[2] > 2.5; i++) {
    g.player.yaw = Math.atan2(-(4 - g.player.pos[0]), -(2 - g.player.pos[2])); g.player.pitch = 0;
    g.update(1 / 60);
    if (!g.player.onGround) airDown++;
  }
  g.keys.delete('KeyW'); run(g, 20);
  check(Math.abs(g.player.pos[1] - 0.9) < 0.05 && airDown === 0, `Cámara 05: baja la rampa pegado al suelo (${airDown} fotogramas en el aire)`);

  // La rampa 2 lleva a la repisa
  walkTo(g, 10.5, 6.5, 300, 0.2); walkTo(g, 22, 6.5, 400, 0.3); run(g, 20);
  check(Math.abs(g.player.pos[1] - 3.4) < 0.1, `Cámara 05: la rampa 2 lleva a la repisa (y=${g.player.pos[1].toFixed(2)})`);

  // Los laterales de la rampa son un muro (los peldaños altos no se suben)
  const h = fresh(4);
  h.player.pos = [0.5, 0.9, 14]; h.player.yaw = -Math.PI / 2; h.keys.add('KeyW'); run(h, 90); h.keys.delete('KeyW');
  check(h.player.pos[0] < 1, `Cámara 05: no se sube a la rampa de lado (x=${h.player.pos[0].toFixed(2)})`);

  // Cubo sobre el botón del suelo -> puerta -> salida
  const k = fresh(4);
  const cube = k.world.cubes[0];
  walkTo(k, 10, 10.6, 300, 0.25);
  look(k, cube.pos); k.keyDown('KeyE');
  check(!!k.held, 'Cámara 05: se coge el cubo');
  walkTo(k, 14, 11.4, 300, 0.2);
  k.player.yaw = Math.PI; k.player.pitch = -0.3; run(k, 40); k.keyDown('KeyE'); run(k, 100);
  check(k.world.buttons[0].pressed && k.world.doors[0].open === 1, 'Cámara 05: el cubo sobre el botón abre la puerta');
  walkTo(k, 12, 17, 400, 0.3); walkTo(k, 12, 34.5, 900, 0.3); run(k, 20);
  check(log.includes('WIN'), 'Cámara 05: se llega a la salida');

  // Ácido
  const a = fresh(4);
  a.player.pos = [18, 0.9, 22]; run(a, 120);
  check(log.includes('DEAD'), 'Cámara 05: el ácido mata');
}

console.log(fails ? `\n${fails} comprobaciones fallidas` : '\nTodas las partidas simuladas pasan');
process.exit(fails ? 1 : 0);
