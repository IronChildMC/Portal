// Interfaz, entrada y bucle principal.
import { Game, LEVEL_COUNT, LEVEL_NAMES } from './game.js';

const $ = (id) => document.getElementById(id);
const canvas = $('view');

/* ----------------------------- Almacenamiento ----------------------------- */

const store = {
  get(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento */ }
  },
};

/* --------------------------------- WebGL --------------------------------- */

function hasWebGL2() {
  try {
    const c = document.createElement('canvas');
    return !!c.getContext('webgl2');
  } catch { return false; }
}

if (!hasWebGL2()) {
  $('nogl').classList.remove('hidden');
  $('play').disabled = true;
  throw new Error('WebGL 2 no disponible');
}

/* ----------------------------------- UI ----------------------------------- */

let subtitleTimer = 0;
let unlocked = Math.min(LEVEL_COUNT - 1, store.get('umbral.unlocked', 0));
let paused = false; // true cuando el menú se abre durante una partida

const fade = $('fade');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const ui = {
  subtitle(text, ms) {
    const el = $('subtitle');
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(subtitleTimer);
    subtitleTimer = setTimeout(() => el.classList.remove('show'), ms);
  },
  prompt(text) {
    const el = $('prompt');
    el.textContent = text;
    el.classList.toggle('show', !!text);
  },
  portals(blue, orange) {
    $('ch-blue').classList.toggle('on', blue);
    $('ch-orange').classList.toggle('on', orange);
  },
  levelLoaded(i, name) {
    $('levelname').textContent = name;
    $('subtitle').classList.remove('show');
  },
  async dead() {
    fade.classList.add('on');
    await wait(650);
    game.restart(true);
    fade.classList.remove('on');
  },
  async win(stats) {
    fade.classList.add('on');
    const next = stats.level + 1;
    if (next > unlocked && next < LEVEL_COUNT) {
      unlocked = next;
      store.set('umbral.unlocked', unlocked);
    }
    await wait(900);
    if (next < LEVEL_COUNT) {
      game.loadLevel(next);
      game.state = 'playing';
      fade.classList.remove('on');
    } else {
      showEnd(stats);
      fade.classList.remove('on');
    }
  },
};

const game = new Game(canvas, ui);
window.umbral = game; // útil para depurar desde la consola

/* --------------------------------- Menús --------------------------------- */

function renderLevels() {
  const box = $('levels');
  box.innerHTML = '';
  LEVEL_NAMES.forEach((name, i) => {
    const [num, title] = name.split(' · ');
    const b = document.createElement('button');
    b.innerHTML = `${num}<small>${title || ''}</small>`;
    b.disabled = i > unlocked;
    b.addEventListener('click', () => begin(i));
    box.appendChild(b);
  });
}

function setMenuMode() {
  $('play').textContent = paused ? 'Continuar' : 'Jugar';
}

function showMenu() {
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  renderLevels();
  setMenuMode();
}

function showEnd(stats) {
  game.state = 'menu';
  if (document.pointerLockElement) document.exitPointerLock();
  const t = Math.round(stats.time);
  const mm = String(Math.floor(t / 60)).padStart(2, '0'), ss = String(t % 60).padStart(2, '0');
  $('end-stats').textContent = `Tiempo ${mm}:${ss} · Muertes ${stats.deaths} · Portales disparados ${stats.shots}`;
  $('hud').classList.add('hidden');
  $('end').classList.remove('hidden');
  paused = false;
}

function lockPointer() {
  try {
    const p = canvas.requestPointerLock();
    if (p && p.catch) p.catch(() => {});
  } catch { /* el navegador no lo permite */ }
}

/** Empieza (o reanuda) la partida; se llama desde un gesto del usuario. */
function begin(levelIndex = null) {
  game.sound.init();
  $('menu').classList.add('hidden');
  $('end').classList.add('hidden');
  $('hud').classList.remove('hidden');
  if (paused && levelIndex === null) {
    game.state = 'playing';
  } else {
    game.startRun(levelIndex === null ? Math.min(unlocked, LEVEL_COUNT - 1) : levelIndex);
  }
  paused = false;
  game.keys.clear();
  lockPointer();
}

$('play').addEventListener('click', () => begin());
$('again').addEventListener('click', () => {
  $('end').classList.add('hidden');
  paused = false;
  game.loadLevel(0);
  showMenu();
});

/* -------------------------------- Ajustes -------------------------------- */

const saved = store.get('umbral.settings', {});
const settingsEls = {
  sens: $('set-sens'), fov: $('set-fov'), volume: $('set-vol'), quality: $('set-q'),
};
for (const [key, el] of Object.entries(settingsEls)) {
  if (saved[key] !== undefined) el.value = saved[key];
}
function readSettings() {
  return {
    sens: parseFloat(settingsEls.sens.value),
    fov: parseFloat(settingsEls.fov.value),
    volume: parseFloat(settingsEls.volume.value),
    quality: settingsEls.quality.value,
  };
}
function applySettings() {
  const s = readSettings();
  game.applySettings(s);
  store.set('umbral.settings', s);
}
for (const el of Object.values(settingsEls)) el.addEventListener('input', applySettings);
applySettings();

/* -------------------------------- Entrada -------------------------------- */

const locked = () => document.pointerLockElement === canvas;

document.addEventListener('pointerlockchange', () => {
  if (!locked() && game.state === 'playing') {
    // Esc (o pérdida del bloqueo): pausa
    game.state = 'paused';
    game.keys.clear();
    paused = true;
    showMenu();
  }
});

document.addEventListener('pointerlockerror', () => {
  ui.subtitle('El navegador no ha permitido capturar el ratón. Haz clic en la pantalla para reintentarlo.', 5000);
});

document.addEventListener('mousemove', (e) => {
  if (locked()) game.mouseMove(e.movementX, e.movementY);
});

document.addEventListener('mousedown', (e) => {
  if (game.state !== 'playing') return;
  if (!locked()) { lockPointer(); return; }
  e.preventDefault();
  game.mouseDown(e.button);
});

document.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  game.keyDown(e.code);
});
window.addEventListener('keyup', (e) => game.keyUp(e.code));
window.addEventListener('blur', () => game.keys.clear());

/* ------------------------------ Bucle principal ------------------------------ */

renderLevels();
setMenuMode();
game.loadLevel(0); // fondo del menú

let last = performance.now();
function frame(now) {
  const dt = (now - last) / 1000;
  last = now;
  game.update(dt);
  game.render(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
