import './env.mjs';
const { Game } = await import('../../js/game.js');
export const log = [];
export function makeGame() {
  const ui = {
    subtitle() {}, prompt() {}, portals() {},
    dead() { log.push('DEAD'); }, win(s) { log.push('WIN'); }, levelLoaded() {},
  };
  const g = new Game(globalThis.__make(), ui);
  g.sound = new Proxy({}, { get: () => () => {} });
  return g;
}
export function look(g, t) {
  const e = g.eye();
  const d = [t[0] - e[0], t[1] - e[1], t[2] - e[2]];
  const l = Math.hypot(...d);
  g.player.yaw = Math.atan2(-d[0], -d[2]);
  g.player.pitch = Math.asin(d[1] / l);
}
export function run(g, frames, dt = 1 / 60) { for (let i = 0; i < frames; i++) g.update(dt); }
export function walkTo(g, x, z, maxFrames = 600, tol = 0.25) {
  for (let i = 0; i < maxFrames; i++) {
    const p = g.player.pos;
    const dx = x - p[0], dz = z - p[2];
    if (Math.hypot(dx, dz) < tol) break;
    g.player.yaw = Math.atan2(-dx, -dz); g.player.pitch = 0;
    g.keys.add('KeyW'); g.update(1 / 60);
    if (g.state !== 'playing') break;
  }
  g.keys.delete('KeyW');
}
export const fmt = (v) => v.map((x) => x.toFixed(2)).join(', ');
export const portalInfo = (p) => p ? `pos(${fmt(p.pos)}) n(${p.n.join(',')})` : 'ninguno';
