import * as M from '../js/math.js';
import * as P from '../js/physics.js';
import { LEVELS } from '../js/levels.js';

let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('FALLO:', m); } else console.log('ok   ', m); };
const near = (a, b, e = 1e-6) => a.every((x, i) => Math.abs(x - b[i]) < e);

// --- 1. Portal de suelo (n=+y) -> pared (n=+z): una caída hacia abajo sale hacia +z
const floor = { pos: [5, 0, 5], n: [0, 1, 0], up: [0, 0, 1], right: M.cross([0, 0, 1], [0, 1, 0]) };
const wall  = { pos: [5, 3, 0], n: [0, 0, 1], up: [0, 1, 0], right: M.cross([0, 1, 0], [0, 0, 1]) };
const rot = M.portalRotation(floor, wall);
const v = M.mulVec(rot, [0, -10, 0]);
ok(near(v, [0, 0, 10]), `caída 10 m/s en suelo -> sale por pared hacia +z (${v.map(x=>x.toFixed(2))})`);
// la rotación es ortonormal con det +1
const RtR = M.mul(M.transpose(rot), rot);
ok(near(RtR, [1,0,0,0,1,0,0,0,1]), 'rotación ortonormal');
// dirección de entrada (-n_A) -> salida (+n_B) para varias parejas
for (const [a,b] of [[floor,wall],[wall,floor],[floor,{pos:[0,9,0],n:[0,-1,0],up:[1,0,0],right:M.cross([1,0,0],[0,-1,0])}]]) {
  const r = M.portalRotation(a,b);
  ok(near(M.mulVec(r, M.scale(a.n,-1)), b.n), `-nA -> +nB (${a.n} -> ${b.n})`);
  // el "arriba" se conserva: up_A -> up_B
  ok(near(M.mulVec(r, a.up), b.up), `up_A -> up_B`);
}
// punto en el centro del portal A sale en el centro de B
ok(near(M.transformPoint(floor.pos, floor, wall), wall.pos), 'centro A -> centro B');

// --- 2. Vista: mirando de frente a una pared y saliendo por otra pared opuesta, sin alabeo
const wallA = { pos:[0,1,0], n:[1,0,0], up:[0,1,0], right:M.cross([0,1,0],[1,0,0]) };
const wallB = { pos:[10,1,5], n:[0,0,1], up:[0,1,0], right:M.cross([0,1,0],[0,0,1]) };
const r2 = M.portalRotation(wallA, wallB);
const yaw0 = Math.PI/2; // mira a -x (hacia la pared del portal A, normal +x)
const vv = M.viewVectors(yaw0, 0);
const f2 = M.mulVec(r2, vv.f), u2 = M.mulVec(r2, vv.u);
const d = M.decomposeView(f2, u2);
ok(near(f2,[0,0,1]), `mirada sale hacia +z (${f2.map(x=>x.toFixed(2))})`);
ok(Math.abs(d.roll) < 1e-6 && Math.abs(d.pitch) < 1e-6, `sin alabeo en pared->pared (roll=${d.roll.toFixed(4)})`);
ok(Math.abs(Math.cos(d.yaw) - -1) < 1e-6, `yaw coherente (${d.yaw.toFixed(3)} ≈ π)`);

// --- 3. Suelo -> techo, mirando horizontal: debe dar pitch ~0 y roll ~0 (giro 180° sobre el eje up del portal)
const ceil = { pos:[5,12,5], n:[0,-1,0], up:[0,0,1], right:M.cross([0,0,1],[0,-1,0]) };
const r3 = M.portalRotation(floor, ceil);
const vv3 = M.viewVectors(Math.PI, 0.3); // mira a +z, algo hacia arriba
const f3 = M.mulVec(r3, vv3.f), u3 = M.mulVec(r3, vv3.u);
const d3 = M.decomposeView(f3,u3);
console.log('   suelo->techo mirando +z:', 'f=',f3.map(x=>x.toFixed(2)),'yaw/pitch/roll=',d3.yaw.toFixed(2),d3.pitch.toFixed(2),d3.roll.toFixed(2));
// reconstruir f,u desde yaw/pitch/roll y compararlos con los transformados
const rb = M.viewVectors(d3.yaw, d3.pitch);
ok(near(rb.f, M.norm(f3), 1e-5), 'f reconstruido = f transformado');
// u = u0 girado `roll` alrededor de f
const c = Math.cos(d3.roll), s = Math.sin(d3.roll);
const uRot = M.add(M.add(M.scale(rb.u, c), M.scale(M.cross(rb.f, rb.u), s)), M.scale(rb.f, M.dot(rb.f, rb.u)*(1-c)));
ok(near(uRot, u3, 1e-5), 'u reconstruido con el alabeo = u transformado');

// --- 4. Vertical puro (mirar al techo desde un portal de pared)
const d4 = M.decomposeView([0,1,0],[0,0,1]);
ok(Number.isFinite(d4.yaw) && Math.abs(d4.pitch-1.5)<1e-9, `mirada vertical estable (yaw=${d4.yaw.toFixed(2)})`);

// --- 5. Raycast + colocación en nivel 1
const L = LEVELS[0];
const boxes = L.boxes;
const eye = [5, 1.62, 3];
let dir = M.norm([-1, 0, 0.2]);
let res = P.placePortal(eye, dir, boxes, [], [-1, 0], 0);
ok(res.ok, 'portal sobre la pared blanca izquierda del inicio: ' + (res.ok ? res.portal.pos.map(x=>x.toFixed(2)) : res.reason));
if (res.ok) ok(near(res.portal.n,[1,0,0]), 'normal +x');
res = P.placePortal(eye, M.norm([1,0,0]), boxes, [], [1,0], 0);
ok(!res.ok && res.reason==='superficie', 'pared derecha oscura rechazada: '+res.reason);
res = P.placePortal(eye, M.norm([0,-1,0.001]), boxes, [], [0,1], 1);
ok(!res.ok && res.reason==='superficie', 'suelo oscuro del nivel 1 rechazado');

// --- 6. Colisiones: caer sobre el suelo y quedarse
const body = { pos:[5,3,3], half:[0.35,0.9,0.35], vel:[0,0,0] };
let grounded = false;
for (let i=0;i<240;i++){ body.vel[1]-=22/120; const r=P.moveBody(body,[0,body.vel[1]/120,0],boxes); grounded=r.onGround; }
ok(Math.abs(body.pos[1]-0.9)<1e-3 && grounded, `aterriza sobre el suelo (y=${body.pos[1].toFixed(4)})`);
// no atraviesa la pared derecha corriendo
body.vel=[30,0,0]; for(let i=0;i<120;i++){ P.moveBody(body,[30/120,0,0],boxes); }
ok(body.pos[0] <= 10-0.35+1e-3, `no atraviesa la pared (x=${body.pos[0].toFixed(3)})`);

// --- 7. Cruce de portal: caída vertical atraviesa abertura
const pf = { slot:0, pos:[5,0,5], n:[0,1,0], up:[0,0,1], right:M.cross([0,0,1],[0,1,0]) };
ok(P.nearPortal(pf,[5,0.5,5],[0.35,0.9,0.35]), 'cuerpo sobre el portal de suelo está en la abertura');
ok(!P.nearPortal(pf,[5.9,0.5,5],[0.35,0.9,0.35]), 'cuerpo fuera de la abertura no');
ok(P.crossedPortal(pf,[5,0.05,5],[5,-0.1,5],[0.35,0.9,0.35]), 'cruce hacia abajo detectado');
ok(!P.crossedPortal(pf,[5,-0.05,5],[5,0.1,5],[0.35,0.9,0.35]), 'cruce hacia arriba por detrás ignorado');

// --- 8. Todos los niveles: spawn libre de cajas y salida alcanzable (no solapa con sólidos)
for (const lv of LEVELS) {
  const b = { pos:[lv.spawn.pos[0], lv.spawn.pos[1]+0.9+0.001, lv.spawn.pos[2]], half:[0.35,0.9,0.35] };
  const lo=[b.pos[0]-.35,b.pos[1]-.9,b.pos[2]-.35], hi=[b.pos[0]+.35,b.pos[1]+.9,b.pos[2]+.35];
  const bad = lv.boxes.filter(x=>P.overlaps(lo,hi,x.min,x.max));
  ok(bad.length===0, `${lv.name}: el punto de aparición está libre (${bad.length} solapes)`);
  const ex = lv.exit; const solid = lv.boxes.filter(x=>P.overlaps(ex.min,ex.max,x.min,x.max));
  ok(solid.length===0, `${lv.name}: la zona de salida está libre (${solid.length} solapes)`);
  // sin suelo bajo el spawn
  const g = P.raycastBoxes([lv.spawn.pos[0], lv.spawn.pos[1]+0.5, lv.spawn.pos[2]],[0,-1,0],lv.boxes,3);
  ok(g && Math.abs(g.point[1]-lv.spawn.pos[1])<1e-6, `${lv.name}: suelo bajo el spawn en y=${g?g.point[1]:'—'}`);
}
console.log(fails ? `\n${fails} FALLOS` : '\nTodo correcto');
process.exit(fails?1:0);
