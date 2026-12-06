// Texturas procedurales (canvas) — sin assets externos.
import * as THREE from 'three';

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

function toTexture(canvas, { repeat = true } = {}) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function speckle(g, w, h, count, alpha) {
  for (let i = 0; i < count; i++) {
    const v = Math.random() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`;
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
}

function screw(g, x, y, r, light, dark) {
  g.fillStyle = dark;
  g.beginPath(); g.arc(x, y, r + 1, 0, Math.PI * 2); g.fill();
  g.fillStyle = light;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
}

// Panel blanco: superficie donde se pueden abrir portales (tile de 2 x 2 m)
function drawWhite(g, w, h) {
  const grad = g.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#eef1f5');
  grad.addColorStop(1, '#d9dee5');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#aab3bf';
  g.lineWidth = 6;
  g.strokeRect(3, 3, w - 6, h - 6);
  g.strokeStyle = 'rgba(160,170,184,.55)';
  g.lineWidth = 2;
  g.strokeRect(22, 22, w - 44, h - 44);
  g.beginPath();
  g.moveTo(w / 2, 22); g.lineTo(w / 2, h - 22);
  g.moveTo(22, h / 2); g.lineTo(w - 22, h / 2);
  g.stroke();
  [[40, 40], [w - 40, 40], [40, h - 40], [w - 40, h - 40]].forEach(([x, y]) => screw(g, x, y, 5, '#c3cad4', '#8e98a6'));
  speckle(g, w, h, 900, 0.07);
}

// Panel oscuro: no admite portales
function drawDark(g, w, h) {
  g.fillStyle = '#3d424c';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#4c525e';
  g.fillRect(14, 14, w - 28, h - 28);
  g.strokeStyle = '#17191e';
  g.lineWidth = 8;
  g.strokeRect(4, 4, w - 8, h - 8);
  g.lineWidth = 3;
  g.strokeStyle = '#1d2026';
  g.beginPath();
  g.moveTo(w / 2, 14); g.lineTo(w / 2, h - 14);
  g.moveTo(14, h / 2); g.lineTo(w - 14, h / 2);
  g.stroke();
  [[34, 34], [w - 34, 34], [34, h - 34], [w - 34, h - 34]].forEach(([x, y]) => screw(g, x, y, 5, '#4a505b', '#14161a'));
  // chevrones de aviso en el borde inferior
  g.fillStyle = 'rgba(255,154,31,.5)';
  for (let x = 40; x < w - 60; x += 36) {
    g.beginPath();
    g.moveTo(x, h - 20); g.lineTo(x + 16, h - 20); g.lineTo(x + 28, h - 10); g.lineTo(x + 12, h - 10);
    g.closePath(); g.fill();
  }
  speckle(g, w, h, 1200, 0.1);
}

function drawAcid(g, w, h) {
  g.fillStyle = '#6dff3a';
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 6 + Math.random() * 26;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = Math.random() > 0.5;
    gr.addColorStop(0, dark ? 'rgba(20,110,10,.5)' : 'rgba(210,255,120,.55)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

function drawCube(g, w, h) {
  g.fillStyle = '#4b505a';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#5a606c';
  g.fillRect(10, 10, w - 20, h - 20);
  g.strokeStyle = '#ff9a1f';
  g.lineWidth = 10;
  g.strokeRect(34, 34, w - 68, h - 68);
  g.fillStyle = '#2a2e35';
  g.beginPath(); g.arc(w / 2, h / 2, w * 0.2, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#2aa8ff';
  g.lineWidth = 8;
  g.beginPath(); g.arc(w / 2, h / 2, w * 0.13, 0, Math.PI * 2); g.stroke();
  [[24, 24], [w - 24, 24], [24, h - 24], [w - 24, h - 24]].forEach(([x, y]) => screw(g, x, y, 6, '#8c929e', '#1f2227'));
  speckle(g, w, h, 500, 0.08);
}

function drawExit(g, w, h) {
  g.fillStyle = '#071018';
  g.fillRect(0, 0, w, h);
  g.strokeStyle = '#39ff9c';
  g.lineWidth = 4;
  g.strokeRect(6, 6, w - 12, h - 12);
  g.fillStyle = '#39ff9c';
  g.font = '700 54px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SALIDA', w / 2 + 18, h / 2 + 2);
  g.beginPath();
  g.moveTo(32, h / 2 - 16); g.lineTo(32, h / 2 + 16); g.lineTo(60, h / 2);
  g.closePath(); g.fill();
}

export function createTextures() {
  const white = toTexture(makeCanvas(512, 512, drawWhite));
  const dark = toTexture(makeCanvas(512, 512, drawDark));
  const acid = toTexture(makeCanvas(256, 256, drawAcid));
  const cube = toTexture(makeCanvas(256, 256, drawCube), { repeat: false });
  const exit = toTexture(makeCanvas(384, 96, drawExit), { repeat: false });

  const materials = {
    w: new THREE.MeshLambertMaterial({ map: white }),
    d: new THREE.MeshLambertMaterial({ map: dark }),
    acid: new THREE.MeshBasicMaterial({ map: acid, color: 0xb8ff90 }),
    cube: new THREE.MeshLambertMaterial({ map: cube }),
    exit: new THREE.MeshBasicMaterial({ map: exit }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff1d0 }),
    glowGreen: new THREE.MeshBasicMaterial({ color: 0x39ff9c }),
    buttonBase: new THREE.MeshLambertMaterial({ color: 0x20242b }),
    buttonOff: new THREE.MeshLambertMaterial({ color: 0xff9a1f, emissive: 0x663300 }),
    buttonOn: new THREE.MeshLambertMaterial({ color: 0x39ff9c, emissive: 0x15803d }),
  };

  return { white, dark, acid, cube, exit, materials };
}
