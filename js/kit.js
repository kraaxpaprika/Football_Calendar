// Shared pieces for the three 3D views: renderer setup, crests, medallions.
import * as THREE from '../assets/vendor/three.bundle.js';
export { THREE };

export const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const CLUBS = {
  levante:    { main: '#7d3ab5', deep: '#4a1a72', second: '#a3214a', ink: '#ffffff' },
  villarreal: { main: '#ffd41f', deep: '#e0a800', second: '#f3ede1', ink: '#1d1600' },
};
const OTHER = { main: '#d4a94a', deep: '#6b5220', second: '#f3ede1', ink: '#ffffff', face: '#4a4238', faceDeep: '#241f19' };
export const club = key => CLUBS[key] || OTHER;

export function makeRenderer(canvas, { alpha = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, innerWidth < 700 ? 1.75 : 2));
  return renderer;
}

// A few bright panels in a dark room: enough for metal to look like metal.
export function studioEnv(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color('#0b1520');
  const panel = (x, y, z, w, h, power, color = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
  };
  panel(-6, 5, 5, 4, 3, 9);
  panel(6, 5, 5, 4, 3, 9);
  panel(0, 8, 0, 9, 2, 5);
  panel(0, -5, 5, 8, 2, 1.2, '#7fae8c');
  panel(-7, 0, -3, 1, 8, 4, '#ffe2a8');
  panel(7, 0, -3, 1, 8, 4, '#ffe2a8');
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(room, 0.03).texture;
  pmrem.dispose();
  return tex;
}

export function canvasTexture(canvas, renderer) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}

export const fontsReady = Promise.all([
  document.fonts.load('40px "Archivo Black"', 'AÑ'),
  document.fonts.load('700 40px "Space Mono"', 'AÑ'),
]).catch(() => {});

// WebGL may only use images from this site; remote crests are drawn as initials.
const crestCache = new Map();
export function loadCrest({ src, fallback }) {
  if (!crestCache.has(src)) {
    const load = url => new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img); img.onerror = no; img.src = url;
    });
    crestCache.set(src, /^https?:/.test(src) ? load(fallback) : load(src).catch(() => load(fallback)));
  }
  return crestCache.get(src);
}

export function drawContain(ctx, img, cx, cy, box) {
  const k = Math.min(box / img.naturalWidth, box / img.naturalHeight);
  const w = img.naturalWidth * k, h = img.naturalHeight * k;
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

// Shrinks the font until the text fits, then draws it.
export function fitText(ctx, text, x, y, maxWidth, size, font) {
  do { ctx.font = font.replace('$', size); size -= 2; } while (ctx.measureText(text).width > maxWidth && size > 12);
  ctx.fillText(text, x, y);
}

export function coinFace(img, { main, deep }, size = 512) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(size * .4, size * .32, size * .05, size / 2, size / 2, size * .62);
  grad.addColorStop(0, main); grad.addColorStop(1, deep);
  g.fillStyle = grad; g.fillRect(0, 0, size, size);
  g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = size * .006;
  g.beginPath(); g.arc(size / 2, size / 2, size * .455, 0, 7); g.stroke();
  g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = size * .03; g.shadowOffsetY = size * .012;
  drawContain(g, img, size / 2, size / 2, size * .62);
  return c;
}

const faceGeo = new THREE.CircleGeometry(.94, 72);
const rimGeo = new THREE.TorusGeometry(.93, .07, 14, 96);
rimGeo.scale(1, 1, 1.35);

// Unit-radius medallion with the same crest on both sides.
export function makeCoin(texture, { rim = '#d4a94a', dim = 1 } = {}) {
  const coin = new THREE.Group();
  const face = new THREE.MeshStandardMaterial({ map: texture, roughness: .42, metalness: .1, envMapIntensity: .95 });
  face.color.setScalar(dim);
  const metal = new THREE.MeshStandardMaterial({ color: rim, roughness: .24, metalness: 1 });
  metal.color.multiplyScalar(dim);
  const front = new THREE.Mesh(faceGeo, face); front.position.z = .045;
  const back = new THREE.Mesh(faceGeo, face); back.position.z = -.045; back.rotation.y = Math.PI;
  coin.add(front, back, new THREE.Mesh(rimGeo, metal));
  coin.userData = { face, metal };
  return coin;
}

export function disposeTree(root) {
  root.traverse(o => {
    if (o.geometry && o.geometry !== faceGeo && o.geometry !== rimGeo) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); }
  });
}

// Calls tick(dt, time) only while the element is on screen and the tab is visible.
export function runWhileVisible(el, tick) {
  let onScreen = false, id = 0, last = 0;
  const frame = now => {
    id = requestAnimationFrame(frame);
    tick(Math.min((now - last) / 1000, .05), now / 1000);
    last = now;
  };
  const sync = () => {
    const run = onScreen && !document.hidden;
    if (run && !id) { last = performance.now(); id = requestAnimationFrame(frame); }
    if (!run && id) { cancelAnimationFrame(id); id = 0; }
  };
  const io = new IntersectionObserver(e => { onScreen = e[e.length - 1].isIntersecting; sync(); });
  io.observe(el);
  document.addEventListener('visibilitychange', sync);
  return () => { onScreen = false; sync(); io.disconnect(); document.removeEventListener('visibilitychange', sync); };
}
