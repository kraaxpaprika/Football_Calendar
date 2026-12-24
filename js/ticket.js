// A match as a printed ticket: tilts with the pointer, turns over on click.
import { THREE, club, makeRenderer, canvasTexture, loadCrest, drawContain, fitText, fontsReady,
  reducedMotion, runWhileVisible } from './kit.js';

const W = 2, H = 3.1, STUB = -.86, R = .09, NOTCH = .11;
const PX = 1024, PY = Math.round(PX * H / W);

function ticketShape() {
  const s = new THREE.Shape(), x = W / 2, y = H / 2;
  s.moveTo(-x + R, -y); s.lineTo(x - R, -y); s.absarc(x - R, -y + R, R, -Math.PI / 2, 0);
  s.lineTo(x, STUB - NOTCH); s.absarc(x, STUB, NOTCH, -Math.PI / 2, Math.PI / 2, true);
  s.lineTo(x, y - R); s.absarc(x - R, y - R, R, 0, Math.PI / 2);
  s.lineTo(-x + R, y); s.absarc(-x + R, y - R, R, Math.PI / 2, Math.PI);
  s.lineTo(-x, STUB + NOTCH); s.absarc(-x, STUB, NOTCH, Math.PI / 2, -Math.PI / 2, true);
  s.lineTo(-x, -y + R); s.absarc(-x + R, -y + R, R, Math.PI, Math.PI * 1.5);
  return s;
}

const sheet = () => {
  const c = document.createElement('canvas'); c.width = PX; c.height = PY;
  return [c, c.getContext('2d')];
};
const stubY = PY * (H / 2 - STUB) / H;
const BLACK = '$px "Archivo Black"', MONO = '700 $px "Space Mono"';

function drawBase(g, c) {
  const grad = g.createLinearGradient(0, 0, PX, stubY);
  grad.addColorStop(0, c.face || c.main); grad.addColorStop(1, c.faceDeep || c.deep);
  g.fillStyle = grad; g.fillRect(0, 0, PX, PY);
  g.fillStyle = '#0d1b2a'; g.fillRect(0, stubY, PX, PY - stubY);
  g.strokeStyle = 'rgba(243,237,225,.5)'; g.lineWidth = 5; g.setLineDash([4, 18]); g.lineCap = 'round';
  g.beginPath(); g.moveTo(80, stubY); g.lineTo(PX - 80, stubY); g.stroke(); g.setLineDash([]);
  g.textAlign = 'center'; g.textBaseline = 'middle';
}

function drawFront(t, [home, away], c) {
  const [cv, g] = sheet(); drawBase(g, c);
  g.fillStyle = c.ink;
  fitText(g, t.comp.toUpperCase(), PX / 2, 92, PX - 160, 36, MONO);
  g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = 22; g.shadowOffsetY = 10;
  drawContain(g, home, PX * .28, 350, 330); drawContain(g, away, PX * .72, 350, 330);
  g.restore();
  fitText(g, t.home.toUpperCase(), PX / 2, 622, PX - 120, 104, BLACK);
  fitText(g, t.away.toUpperCase(), PX / 2, 742, PX - 120, 104, BLACK);
  fitText(g, t.dateLong, PX / 2, 880, PX - 140, 40, MONO);
  g.fillStyle = '#d4a94a';
  fitText(g, t.time, PX / 2, stubY + 150, PX - 160, 130, BLACK);
  g.fillStyle = '#f3ede1';
  fitText(g, t.number, PX / 2, stubY + 262, PX - 160, 36, MONO);
  return cv;
}

function drawBack(t, [home, away], c) {
  const [cv, g] = sheet(); drawBase(g, c);
  g.fillStyle = c.ink;
  fitText(g, t.backLabel.toUpperCase(), PX / 2, 92, PX - 160, 36, MONO);
  drawContain(g, home, PX * .28, 290, 210); drawContain(g, away, PX * .72, 290, 210);
  fitText(g, t.backBig, PX / 2, 610, PX - 110, 360, BLACK);
  fitText(g, t.backSmall, PX / 2, 860, PX - 140, 40, MONO);
  g.fillStyle = '#f3ede1';
  fitText(g, t.home + ' · ' + t.away, PX / 2, stubY + 150, PX - 140, 46, BLACK);
  g.fillStyle = '#d4a94a';
  fitText(g, t.number, PX / 2, stubY + 236, PX - 160, 36, MONO);
  return cv;
}

// Where the foil goes: pitch markings pressed into the paper, and a border.
// Areas under crests and text are knocked out so the foil never crosses them.
function foilMask(clear) {
  const [cv, g] = sheet();
  g.fillStyle = '#000'; g.fillRect(0, 0, PX, PY);
  g.strokeStyle = '#fff'; g.lineWidth = 6;
  g.strokeRect(34, 34, PX - 68, PY - 68);
  g.strokeStyle = '#999'; g.lineWidth = 5;
  const top = 150, bottom = stubY - 60, mid = 480;
  g.strokeRect(70, top, PX - 140, bottom - top);
  g.beginPath(); g.moveTo(70, mid); g.lineTo(PX - 70, mid); g.stroke();
  g.beginPath(); g.arc(PX / 2, mid, 150, 0, 7); g.stroke();
  g.strokeRect(PX / 2 - 250, bottom - 130, 500, 130);
  g.fillStyle = '#000';
  for (const [x, y, w, h] of clear) g.fillRect(x, y, w, h);
  return cv;
}

const faceMaterial = (map, mask) => new THREE.ShaderMaterial({
  uniforms: { map: { value: map }, mask: { value: mask } },
  vertexShader: `varying vec2 vUv; varying vec3 vN, vP;
    void main(){ vUv = uv; vN = normalMatrix * normal; vec4 mv = modelViewMatrix * vec4(position,1.); vP = mv.xyz; gl_Position = projectionMatrix * mv; }`,
  fragmentShader: `
    uniform sampler2D map, mask; varying vec2 vUv; varying vec3 vN, vP;
    vec3 spectrum(float t){ return .5 + .5 * cos(6.2831 * (t + vec3(0., .33, .67))); }
    void main(){
      vec3 n = normalize(vN), v = normalize(-vP);
      vec3 base = texture2D(map, vUv).rgb;
      float foil = texture2D(mask, vUv).r;
      vec3 r = reflect(-v, n);
      float key = pow(max(dot(r, normalize(vec3(-.35, .55, .8))), 0.), 26.);
      float lamp = max(dot(n, normalize(vec3(-.3, .5, .9))), 0.);
      float phase = vUv.x * .7 + vUv.y * 1.1 + n.x * 1.9 - n.y * 1.5;
      float sheen = pow(.5 + .5 * sin(phase * 6.2831), 6.);
      vec3 holo = mix(vec3(1., .78, .36), spectrum(phase * 1.3), .55);
      vec3 c = base * (.5 + .55 * lamp);
      c = mix(c, holo * (.35 + 1.1 * sheen), foil * (.28 + .6 * sheen));
      c += holo * sheen * .035 + key * .16;
      gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }`,
});

export function createTicket({ stage, canvas, onFlip }) {
  const renderer = makeRenderer(canvas, { alpha: true });
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 30);
  const shape = ticketShape(), geo = new THREE.ShapeGeometry(shape, 16);
  const pos = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / W + .5, pos.getY(i) / H + .5);
  const mask = clear => new THREE.CanvasTexture(foilMask(clear));
  const front = new THREE.Mesh(geo, faceMaterial(null, mask([[96, 170, 372, 360], [556, 170, 372, 360], [96, 556, PX - 192, 370]])));
  const back = new THREE.Mesh(geo, faceMaterial(null, mask([[96, 170, PX - 192, 740]])));
  front.position.z = .016; back.position.z = -.016; back.rotation.y = Math.PI;
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: .03, bevelEnabled: false, curveSegments: 16 }).translate(0, 0, -.015),
    [hidden, new THREE.MeshBasicMaterial({ color: '#cdb98d' })]);
  const card = new THREE.Group(); card.add(front, back, edge); scene.add(card);

  let flipped = false, turn = 0, enter = 0, tx = 0, ty = 0, rx = 0, ry = 0, time = 0, open = false;

  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    const tan = Math.tan(camera.fov * Math.PI / 360);
    camera.position.z = Math.max(H / 2 / tan, W / 2 / (tan * camera.aspect)) * 1.13 + .2;
  }
  function render(dt) {
    if (!open) return;
    time += dt;
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
    rx += (tx - rx) * k; ry += (ty - ry) * k;
    turn += ((flipped ? Math.PI : 0) - turn) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 5.5));
    enter += (1 - enter) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5));
    const idle = reducedMotion ? 0 : 1;
    card.rotation.set(rx + idle * Math.sin(time * .8) * .035, turn + ry + idle * Math.sin(time * .6) * .09 - (1 - enter) * 2.6, 0);
    card.position.y = (1 - enter) * -1.6;
    renderer.render(scene, camera);
  }
  const refresh = () => { if (reducedMotion) render(0); };

  let down = null;
  const aim = e => {
    const b = stage.getBoundingClientRect();
    ty = ((e.clientX - b.left) / b.width * 2 - 1) * .5; tx = ((e.clientY - b.top) / b.height * 2 - 1) * .32;
    refresh();
  };
  stage.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); });
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || down) aim(e); });
  stage.addEventListener('pointerup', e => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 8) flip();
    down = null; if (e.pointerType !== 'mouse') { tx = ty = 0; }
  });
  stage.addEventListener('pointercancel', () => { down = null; tx = ty = 0; });
  stage.addEventListener('pointerleave', () => { tx = ty = 0; refresh(); });

  function flip() { flipped = !flipped; onFlip(flipped); refresh(); }

  new ResizeObserver(() => { layout(); render(0); }).observe(stage);
  if (!reducedMotion) runWhileVisible(stage, render);

  let token = 0;
  return {
    flip,
    async show(t) {
      const mine = ++token;
      open = false; canvas.style.visibility = 'hidden';
      const [imgs] = await Promise.all([Promise.all(t.crests.map(loadCrest)), fontsReady]);
      if (mine !== token) return;
      const c = club(t.homeKey);
      for (const [mesh, draw] of [[front, drawFront], [back, drawBack]]) {
        mesh.material.uniforms.map.value?.dispose();
        mesh.material.uniforms.map.value = canvasTexture(draw(t, imgs, c), renderer);
      }
      flipped = false; turn = 0; enter = 0; tx = ty = rx = ry = 0; open = true;
      onFlip(false); layout(); render(0);
      canvas.style.visibility = '';
    },
    hide() { token++; open = false; },
  };
}
