// Night stadium behind the page title. Lights, crowd and LED boards take the
// colours and names of whichever match is next.
import { THREE, club, makeRenderer, studioEnv, canvasTexture, loadCrest, coinFace, makeCoin, fontsReady,
  reducedMotion, runWhileVisible } from './kit.js';

const HX = 60, HZ = 41, CORNER = 14;      // front row of the stands
const NEAR_CUT = 34;                      // nothing is built behind the camera

// Points along the far side and both ends, with outward normals.
function bowlPath(step) {
  const pts = [];
  const line = (x0, z0, x1, z1, nx, nz) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n, nx, nz]);
  };
  const arc = (cx, cz, a0, a1) => {
    const n = Math.max(3, Math.round(Math.abs(a1 - a0) * (CORNER + 12) / step));
    for (let i = 0; i < n; i++) {
      const a = a0 + (a1 - a0) * i / n, x = Math.cos(a), z = Math.sin(a);
      pts.push([cx + x * CORNER, cz + z * CORNER, x, z]);
    }
  };
  line(-HX, NEAR_CUT, -HX, -HZ + CORNER, -1, 0);
  arc(-HX + CORNER, -HZ + CORNER, Math.PI, Math.PI * 1.5);
  line(-HX + CORNER, -HZ, HX - CORNER, -HZ, 0, -1);
  arc(HX - CORNER, -HZ + CORNER, Math.PI * 1.5, Math.PI * 2);
  line(HX, -HZ + CORNER, HX, NEAR_CUT, 1, 0);
  return pts;
}

// Sweeps a [distance, height] profile around the bowl.
function sweep(profile, material) {
  const path = bowlPath(3), pos = [], idx = [], m = profile.length;
  for (const [x, z, nx, nz] of path) for (const [d, y] of profile) pos.push(x + nx * d, y, z + nz * d);
  for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < m - 1; j++) {
    const a = i * m + j, b = a + m;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, material);
}

function pitchCanvas() {
  const W = 2048, H = 1327, k = W / 105, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  for (let i = 0; i < 18; i++) {
    g.fillStyle = i % 2 ? '#2f7d3a' : '#25692f';
    g.fillRect(i * W / 18, 0, W / 18 + 1, H);
  }
  const px = g.getImageData(0, 0, W, H), d = px.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - .5) * 26;
    d[i] += n * .7; d[i + 1] += n; d[i + 2] += n * .5;
  }
  g.putImageData(px, 0, 0);
  g.strokeStyle = g.fillStyle = 'rgba(243,240,230,.92)'; g.lineWidth = 3.4;
  const m = 6, X = v => m + v * (W - 2 * m) / 105, Y = v => m + v * (H - 2 * m) / 68;
  const box = (x, y, w, h) => g.strokeRect(X(x), Y(y), X(x + w) - X(x), Y(y + h) - Y(y));
  const ring = (x, y, r, a = 0, b = 7) => { g.beginPath(); g.arc(X(x), Y(y), r * k, a, b); g.stroke(); };
  box(0, 0, 105, 68);
  g.beginPath(); g.moveTo(X(52.5), Y(0)); g.lineTo(X(52.5), Y(68)); g.stroke();
  ring(52.5, 34, 9.15);
  box(0, 13.84, 16.5, 40.32); box(88.5, 13.84, 16.5, 40.32);
  box(0, 24.84, 5.5, 18.32); box(99.5, 24.84, 5.5, 18.32);
  ring(11, 34, 9.15, -.925, .925); ring(94, 34, 9.15, Math.PI - .925, Math.PI + .925);
  for (const x of [11, 52.5, 94]) { g.beginPath(); g.arc(X(x), Y(34), 5, 0, 7); g.fill(); }
  return c;
}

const crowdMaterial = () => new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 }, uPower: { value: 0 }, uScale: { value: 1 },
    uMain: { value: new THREE.Color() }, uSecond: { value: new THREE.Color() },
  },
  vertexShader: `
    attribute vec3 seed; attribute float along;
    uniform float uTime, uScale; varying vec3 vSeed; varying float vFlash;
    void main(){
      vSeed = seed;
      vec3 p = position;
      // A wave rolls round the ground every so often.
      float head = mod(uTime * .16, 2.2) - .3;
      p.y += .75 * exp(-pow((along - head) * 22., 2.));
      p.y += .06 * sin(uTime * (2. + seed.x * 3.) + seed.y * 40.);
      float t = floor(uTime * 5. + seed.z * 97.);
      vFlash = step(.9994, fract(sin(t * 12.9898 + seed.x * 78.233 + seed.y * 37.7) * 43758.5453));
      vec4 mv = modelViewMatrix * vec4(p, 1.);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = (.95 + vFlash * .9) * uScale / -mv.z;
    }`,
  fragmentShader: `
    uniform float uPower; uniform vec3 uMain, uSecond; varying vec3 vSeed; varying float vFlash;
    void main(){
      vec2 p = gl_PointCoord - vec2(.5);
      if (vFlash > .5) {
        float g = pow(max(0., 1. - length(p) * 2.), 2.);
        gl_FragColor = vec4(vec3(1.), g * uPower);
      } else {
        float head = length(p - vec2(0., -.24)) - .15;
        float body = length(vec2(p.x, max(0., -(p.y - .2)) * .9)) - .3;
        if (min(head, body) > 0. ) discard;
        vec3 shirt = vSeed.x < .5 ? uMain : (vSeed.x < .68 ? uSecond : mix(vec3(.03,.045,.07), vec3(.3,.32,.35), vSeed.y * vSeed.y));
        vec3 skin = mix(vec3(.16,.08,.05), vec3(.55,.36,.26), vSeed.z);
        vec3 c = head < 0. ? skin : shirt;
        gl_FragColor = vec4(c * (.35 + .5 * vSeed.y) * (.12 + .75 * uPower), 1.);
      }
      #include <colorspace_fragment>
    }`,
  transparent: true,
});

function crowd(dense) {
  const path = bowlPath(dense ? .62 : .8), pos = [], seed = [], along = [];
  const tier = (rows, d0, y0, dy, dd) => {
    for (let r = 0; r < rows; r++) path.forEach(([x, z, nx, nz], i) => {
      if (i % 26 < 2 || Math.random() < .07) return;          // aisles and empty seats
      const j = (Math.random() - .5) * .25, d = d0 + r * dd;
      pos.push(x + nx * d - nz * j, y0 + r * dy + .55, z + nz * d + nx * j);
      seed.push(Math.random(), Math.random(), Math.random());
      along.push(i / path.length);
    });
  };
  tier(15, 1, 2, .55, .95);
  tier(14, 14, 15.4, .78, .9);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
  g.setAttribute('along', new THREE.Float32BufferAttribute(along, 1));
  const p = new THREE.Points(g, crowdMaterial());
  p.frustumCulled = false;
  return p;
}

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.12, 'rgba(255,255,255,.5)');
  r.addColorStop(.4, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export async function createStadium({ hero, canvas, slots, caption }) {
  const renderer = makeRenderer(canvas);
  await fontsReady;
  const scene = new THREE.Scene();
  scene.environment = studioEnv(renderer);
  const camera = new THREE.PerspectiveCamera(42, 1, .5, 400);
  scene.add(camera);

  const target = { main: new THREE.Color('#d4a94a'), second: new THREE.Color('#f3ede1') };
  const tint = target.main.clone(), second = target.second.clone();
  let power = reducedMotion ? 1 : 0;

  // Sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uTint: { value: tint }, uPower: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
    fragmentShader: `
      uniform vec3 uTint; uniform float uPower; varying vec3 vP;
      void main(){
        float h = max(vP.y, 0.);
        vec3 c = mix(vec3(.010,.021,.036), vec3(.0025,.006,.012), smoothstep(0., .5, h));
        c += (uTint * .07 + vec3(.02,.03,.04)) * exp(-h * 7.) * uPower;
        c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453) - .5) / 400.;
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
  scene.add(sky);

  // Pitch and its surround
  const pitchTex = canvasTexture(pitchCanvas(), renderer);
  const pitch = new THREE.Mesh(new THREE.PlaneGeometry(105, 68),
    new THREE.MeshStandardMaterial({ map: pitchTex, roughness: .95, envMapIntensity: .1 }));
  pitch.rotation.x = -Math.PI / 2;
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(150, 130),
    new THREE.MeshStandardMaterial({ color: '#173f22', roughness: 1, envMapIntensity: .1 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = -.06;
  scene.add(pitch, apron);

  // Stands and roof
  const concrete = new THREE.MeshStandardMaterial({ color: '#16222f', roughness: 1, side: THREE.DoubleSide, envMapIntensity: .15 });
  scene.add(sweep([[0, 0], [0, 1.6], [15, 10.4], [15, 12.6], [13, 12.6], [13, 14], [28, 26.8], [28, 32]], concrete));
  scene.add(sweep([[13, 29], [13, 30.2], [34, 33]], new THREE.MeshStandardMaterial({ color: '#0b131c', roughness: .7, metalness: .4, side: THREE.DoubleSide })));
  const strip = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide });
  scene.add(sweep([[12.9, 29], [12.9, 29.6]], strip));
  const ribbon = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide });
  scene.add(sweep([[12.9, 12.8], [12.9, 13.6]], ribbon));

  const people = crowd(innerWidth >= 700);
  scene.add(people);

  // LED boards
  const ledCanvas = document.createElement('canvas'); ledCanvas.width = 2048; ledCanvas.height = 64;
  const ledTex = canvasTexture(ledCanvas, renderer); ledTex.wrapS = THREE.RepeatWrapping;
  const ledMat = new THREE.MeshBasicMaterial({ map: ledTex, toneMapped: false });
  const board = (len, x, z, ry) => {
    const g = new THREE.PlaneGeometry(len, 1.7), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * len / 54);
    const m = new THREE.Mesh(g, ledMat); m.position.set(x, .9, z); m.rotation.y = ry; scene.add(m);
  };
  board(104, 0, -37.5, 0); board(66, -56, -3, Math.PI / 2); board(66, 56, -3, -Math.PI / 2);

  // Two lighting towers behind the far stand
  const glow = glowTexture(), towers = [];
  const beamMat = () => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uPower: { value: 0 }, uTint: { value: tint } },
    vertexShader: `varying float vL; varying vec3 vN, vV;
      void main(){ vL = 1. - uv.y; vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uPower; uniform vec3 uTint; varying float vL; varying vec3 vN, vV;
      void main(){ float a = pow(abs(dot(vN, vV)), 2.5) * pow(1. - vL, 1.6) * .16 * uPower; gl_FragColor = vec4(mix(vec3(.85,.93,1.), uTint, .3), a); }`,
  });
  for (const side of [-1, 1]) {
    const t = new THREE.Group();
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(.5, .9, 42, 8), concrete); mast.position.y = 21;
    const rack = new THREE.Mesh(new THREE.BoxGeometry(13, 7.4, .6), new THREE.MeshStandardMaterial({ color: '#0c141d', roughness: .8 }));
    rack.position.y = 46;
    t.add(mast, rack);
    const lamps = [], halos = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) {
      const x = (c - 2) * 2.5, y = 46 + (r - 1) * 2.35;
      const lamp = new THREE.Mesh(new THREE.CircleGeometry(.92, 20), new THREE.MeshBasicMaterial({ toneMapped: false }));
      lamp.position.set(x, y, .4);
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(9, 9),
        new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
      halo.position.set(x, y, .8);
      t.add(lamp, halo); lamps.push(lamp); halos.push(halo);
    }
    const flare = new THREE.Mesh(new THREE.PlaneGeometry(80, 80),
      new THREE.MeshBasicMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    flare.position.set(0, 46, 1.4); t.add(flare);
    const beams = [-.55, .1].map(lean => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(3, 26, 110, 40, 1, true).translate(0, -55, 0), beamMat());
      b.position.set(0, 46, 1); b.rotation.set(-.88, 0, side * lean, 'ZXY'); t.add(b);
      return b;
    });
    t.position.z = -84;
    scene.add(t); towers.push({ t, side, lamps, halos, flare, beams });
  }

  const hemi = new THREE.HemisphereLight('#9fb8d6', '#0f2a18', .25); scene.add(hemi);
  const floods = [[-60, 60, -70], [60, 60, -70], [0, 70, 60]].map(([x, y, z]) => {
    const l = new THREE.SpotLight('#eef4ff', 0, 0, .75, .8, 0);
    l.position.set(x, y, z); l.target.position.set(x * -.12, 0, 0); scene.add(l, l.target);
    return l;
  });

  // Crest medallions ride on the camera so they always sit in their DOM slots.
  const coins = [null, null];
  let width = 1, height = 1, aimY = 10.4;
  function layout() {
    width = hero.clientWidth; height = hero.clientHeight;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.aspect = aspect;
    camera.fov = aspect < 1 ? 54 : 42;
    camera.updateProjectionMatrix();
    const tan = Math.tan(camera.fov * Math.PI / 360);
    people.material.uniforms.uScale.value = height * renderer.getPixelRatio() / (2 * tan);
    for (const { t, side } of towers) t.position.x = side * Math.min(84, 128 * tan * aspect * (aspect < 1 ? .74 : .85));
    const D = 20, box = hero.getBoundingClientRect();
    // Tilt the camera so the far touchline meets the top of the match name:
    // the LED boards stay above the text at any window height.
    const captionY = 1 - (caption.getBoundingClientRect().top - box.top) / height * 2;
    const pitchAngle = -Math.atan(15 / 84.5) - Math.atan(captionY * tan);
    aimY = 15 + 87 * Math.tan(THREE.MathUtils.clamp(pitchAngle, -.11, .05));
    coins.forEach((coin, i) => {
      if (!coin) return;
      const r = slots[i].getBoundingClientRect();
      const x = (r.left + r.width / 2 - box.left) / width * 2 - 1, y = 1 - (r.top + r.height / 2 - box.top) / height * 2;
      coin.position.set(x * tan * aspect * D, y * tan * D, -D);
      coin.scale.setScalar(r.height / height * tan * D);
    });
  }

  let time = 0, spin = 0, px = 0, py = 0, sx = 0, sy = 0;
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    px = e.clientX / innerWidth * 2 - 1; py = e.clientY / innerHeight * 2 - 1;
  }, { passive: true });

  function render(dt) {
    time += dt;
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 3);
    tint.lerp(target.main, k); second.lerp(target.second, k);
    sx += (px - sx) * k; sy += (py - sy) * k;
    power = Math.min(1, power + dt / 2.2);
    // Lamps come on one after another, as they do in a real ground.
    const lit = i => THREE.MathUtils.smoothstep(power, i / 22, i / 22 + .12);
    const full = THREE.MathUtils.smoothstep(power, .15, 1);

    for (const { lamps, halos, flare, beams } of towers) {
      lamps.forEach((l, i) => l.material.color.setScalar(.04 + lit(i) * 1.1));
      halos.forEach((h, i) => { h.material.opacity = lit(i) * .5; });
      flare.material.opacity = full * .3;
      flare.material.color.set('#dbe8ff').lerp(tint, .35);
      beams.forEach(b => { b.material.uniforms.uPower.value = full; });
    }
    floods.forEach(l => { l.intensity = full * 1.5; l.color.set('#eef4ff').lerp(tint, .12); });
    sky.material.uniforms.uPower.value = full;
    strip.color.copy(tint).multiplyScalar(full);
    ribbon.color.copy(tint).multiplyScalar(full * .55);
    ledMat.color.setScalar(.15 + full * .7);
    ledTex.offset.x = time * .018;
    const u = people.material.uniforms;
    u.uTime.value = time; u.uPower.value = full; u.uMain.value.copy(tint); u.uSecond.value.copy(second);

    camera.position.set(sx * 2.4 + Math.sin(time * .11) * 1.8, 15 - sy * 1.1, 47);
    camera.lookAt(sx * 1.2, aimY, -40);
    spin = Math.max(0, spin - dt / 1.5);
    const turn = spin * spin * spin * Math.PI * 4;
    coins.forEach((c, i) => {
      if (!c) return;
      const dir = i ? -1 : 1;
      c.rotation.set(sy * .14, dir * (.3 + Math.sin(time * .7 + i) * .16) + sx * .3 + turn * dir, 0);
    });
    renderer.render(scene, camera);
  }

  function drawBoards(text) {
    const g = ledCanvas.getContext('2d');
    g.fillStyle = '#04080c'; g.fillRect(0, 0, 2048, 64);
    g.textBaseline = 'middle'; g.font = '44px "Archivo Black"';
    const unit = g.measureText(text).width + 90, n = Math.max(1, Math.floor(2048 / unit)), gap = 2048 / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = i % 2 ? '#f3ede1' : '#' + target.main.getHexString();
      g.fillText(text, i * gap + 30, 35);
    }
    ledTex.needsUpdate = true;
  }

  let token = 0;
  async function setMatch({ home, crests, boardText }) {
    const mine = ++token, c = club(home);
    target.main.set(c.main); target.second.set(c.second);
    drawBoards(boardText);
    const imgs = await Promise.all((crests || []).map(loadCrest));
    if (mine !== token) return;
    coins.forEach((old, i) => {
      if (old) { camera.remove(old); old.userData.face.map.dispose(); old.userData.face.dispose(); old.userData.metal.dispose(); }
      coins[i] = null;
    });
    imgs.forEach((img, i) => {
      coins[i] = makeCoin(canvasTexture(coinFace(img, { main: '#24405a', deep: '#0a1622' }), renderer));
      camera.add(coins[i]);
    });
    spin = reducedMotion ? 0 : 1;
    layout();
    if (reducedMotion) render(0);
  }

  new ResizeObserver(() => { layout(); render(0); }).observe(hero);
  layout();
  if (!reducedMotion) runWhileVisible(hero, render);
  return { setMatch };
}
