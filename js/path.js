// The season as a strip of turf: one medallion per match, page scroll walks along it.
import { THREE, club, makeRenderer, studioEnv, canvasTexture, loadCrest, coinFace, makeCoin, fitText, fontsReady,
  disposeTree, runWhileVisible } from './kit.js';

const GAP = 7, HALF = 4.6;
const BG = new THREE.Color('#08131d');

const curvePoint = s => new THREE.Vector3(Math.sin(s * .42) * 7 + Math.sin(s * .17) * 5, 0, -s * GAP);
const curveSide = s => {
  const d = curvePoint(s + .01).sub(curvePoint(s - .01)).normalize();
  return new THREE.Vector3(-d.z, 0, d.x);
};

function turf(count, now) {
  const from = -4, to = count + 5, steps = Math.round((to - from) * 14), pos = [], uv = [], idx = [];
  for (let i = 0; i <= steps; i++) {
    const s = from + (to - from) * i / steps, p = curvePoint(s), n = curveSide(s).multiplyScalar(HALF);
    pos.push(p.x - n.x, 0, p.z - n.z, p.x + n.x, 0, p.z + n.z); uv.push(-1, s, 1, s);
    if (i < steps) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uNow: { value: now }, uBg: { value: BG }, uFocus: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying vec3 vW; varying float vD;
      void main(){ vUv = uv; vW = position; vec4 mv = modelViewMatrix * vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      uniform float uNow, uFocus; uniform vec3 uBg; varying vec2 vUv; varying vec3 vW; varying float vD;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float line(float d, float w){ float a = fwidth(d); return 1. - smoothstep(w - a, w + a, abs(d)); }
      void main(){
        float near = 1. - smoothstep(8., 30., vD);
        vec3 c = mix(vec3(.022,.105,.034), vec3(.036,.15,.05), smoothstep(-.03, .03, sin(vUv.y * 6.2831)));
        c *= 1. + ((noise(vW.xz * vec2(34., 9.)) - .5) * .7 + (noise(vW.xz * 90.) - .5) * .6) * near;
        c *= .85 + .3 * noise(vW.xz * .8);
        float chalk = line(abs(vUv.x) - .93, .011);
        chalk *= .75 + .25 * noise(vW.xz * 20.);
        c = mix(c, vec3(.78,.76,.7), chalk * .85);
        float past = 1. - smoothstep(uNow - .06, uNow + .06, vUv.y);
        c = mix(c, vec3(dot(c, vec3(.3,.6,.1))) * .55, past * .75);
        c = mix(c, vec3(1.,.045,.045), line(vUv.y - uNow, .022) * step(abs(vUv.x), .93));
        c *= .5 + 1.15 * exp(-pow((vUv.y - uFocus) * .55, 2.));
        c = mix(c, uBg, smoothstep(26., 74., vD));
        c = mix(uBg, c, smoothstep(1., .985, abs(vUv.x)));
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
}

function textPlane(renderer, text, { w, h, color, opacity = 1 }) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w);
  const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  fitText(g, text, 512, c.height / 2, 1000, Math.round(c.height * .86), '$px "Archivo Black"');
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: canvasTexture(c, renderer), transparent: true, opacity, depthWrite: false }));
  return m;
}

function plate(renderer, item) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 168;
  const g = c.getContext('2d');
  g.fillStyle = item.played ? 'rgba(10,20,30,.92)' : '#f3ede1';
  g.beginPath(); g.roundRect(4, 4, 504, 160, 22); g.fill();
  if (item.played) { g.strokeStyle = 'rgba(243,237,225,.3)'; g.lineWidth = 4; g.stroke(); }
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = item.played ? 'rgba(243,237,225,.75)' : '#0d1b2a';
  fitText(g, item.short, 256, 50, 470, 44, '700 $px "Space Mono"');
  g.fillStyle = item.played ? '#d4a94a' : '#0d1b2a';
  fitText(g, item.big, 256, 113, 470, 72, '$px "Archivo Black"');
  return new THREE.Mesh(new THREE.PlaneGeometry(2.1, .69),
    new THREE.MeshBasicMaterial({ map: canvasTexture(c, renderer), transparent: true, toneMapped: false }));
}

export async function createPath({ section, stage, canvas, onFocus, onPick }) {
  await fontsReady;
  const renderer = makeRenderer(canvas);
  const scene = new THREE.Scene(); scene.background = BG;
  scene.environment = studioEnv(renderer);
  const camera = new THREE.PerspectiveCamera(46, 1, .1, 160);
  const key = new THREE.DirectionalLight('#fff4dc', 1.6); key.position.set(-4, 8, 10); scene.add(key);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(.5, 2, 9, 40, 1, true).translate(0, 4.5, 0), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `varying float vL; varying vec3 vN, vV; void main(){ vL = uv.y; vec4 mv = modelViewMatrix * vec4(position,1.);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying float vL; varying vec3 vN, vV;
      void main(){ gl_FragColor = vec4(1., .86, .55, pow(abs(dot(vN, vV)), 2.) * vL * (1. - vL) * .55); }`,
  }));
  scene.add(beam);

  let world = null, stops = [], n = 0, ground = null, pos = 0, focus = -1, token = 0;

  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.fov = w < h ? 58 : 46; camera.updateProjectionMatrix();
    const spread = camera.aspect < 1 ? 1 : 2.3;
    stops.forEach(s => {
      const p = curvePoint(s.i).addScaledVector(curveSide(s.i), s.side * spread);
      s.group.position.copy(p);
    });
  }
  const span = () => section.offsetHeight - stage.offsetHeight;
  const progress = () => {
    const top = section.getBoundingClientRect().top;
    return THREE.MathUtils.clamp(-top / Math.max(1, span()), 0, 1) * Math.max(0, n - 1);
  };

  function render(dt, time) {
    if (!n) { renderer.render(scene, camera); return; }
    const goal = progress();
    pos += (goal - pos) * (Math.abs(goal - pos) > 6 ? 1 : 1 - Math.exp(-dt * 7));
    const eye = curvePoint(pos - 1.35), look = curvePoint(pos + .55);
    camera.position.set(eye.x * .75 + look.x * .25, 4.3, eye.z);
    camera.lookAt(look.x, .35, look.z);
    const yaw = Math.atan2(camera.position.x - look.x, camera.position.z - look.z);
    ground.material.uniforms.uFocus.value = pos;
    const at = Math.round(goal);
    if (at !== focus) { focus = at; onFocus(focus); }
    stops.forEach(s => {
      s.group.visible = s.i > pos - .8 && s.i < pos + 10;
      if (!s.group.visible) return;
      s.heat += ((s.i === focus ? 1 : 0) - s.heat) * (1 - Math.exp(-dt * 8));
      s.group.rotation.y = yaw;
      // Shrinks away as the camera passes, instead of blocking the view.
      s.group.scale.setScalar(Math.max(.001, THREE.MathUtils.smoothstep(s.i - pos, -.8, -.35)));
      s.coin.scale.setScalar(1.12 + s.heat * .2);
      s.coin.rotation.y = s.heat * Math.sin(time * 1.1) * .3 + (1 - s.heat) * s.side * -.22;
    });
    renderer.render(scene, camera);
  }

  const ray = new THREE.Raycaster(), mouse = new THREE.Vector2();
  const hit = e => {
    const b = canvas.getBoundingClientRect();
    mouse.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2);
    ray.setFromCamera(mouse, camera);
    const found = ray.intersectObjects(stops.filter(s => s.group.visible).map(s => s.group), true)[0];
    return found && stops.find(s => found.object.parent === s.group || found.object.parent.parent === s.group);
  };
  canvas.addEventListener('click', e => { const s = hit(e); if (s) onPick(s.i); });
  canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') canvas.style.cursor = hit(e) ? 'pointer' : ''; });

  function goTo(i, smooth) {
    const top = section.getBoundingClientRect().top + scrollY + (n > 1 ? i / (n - 1) : 0) * span();
    scrollTo({ top, behavior: smooth ? 'smooth' : 'instant' });
  }

  new ResizeObserver(() => { layout(); }).observe(stage);
  runWhileVisible(stage, render);

  return {
    goTo,
    // items: { homeKey, crest, played, short, big, month }; now: index of the next match
    async setItems(items, now) {
      const mine = ++token;
      const imgs = await Promise.all(items.map(it => loadCrest(it.crest)));
      if (mine !== token) return;
      if (world) { scene.remove(world); disposeTree(world); }
      world = new THREE.Group(); scene.add(world);
      n = items.length; focus = -1;
      ground = turf(n, now - .5); world.add(ground);
      const lay = (mesh, s, off) => {
        const flat = new THREE.Group(), p = curvePoint(s), q = curvePoint(s + .05);
        mesh.rotation.x = -Math.PI / 2; flat.add(mesh);
        flat.position.copy(p).addScaledVector(curveSide(s), off); flat.position.y = .03;
        flat.rotation.y = Math.atan2(-(q.x - p.x), -(q.z - p.z));
        world.add(flat);
      };
      let month = '';
      stops = items.map((it, i) => {
        if (it.month !== month) {
          month = it.month;
          lay(textPlane(renderer, it.month, { w: 6.4, h: 1.5, color: '#f3ede1', opacity: it.played ? .45 : .85 }), i - .3, 0);
        }
        const c = club(it.homeKey), group = new THREE.Group();
        const face = coinFace(imgs[i], { main: c.face || c.main, deep: c.faceDeep || c.deep }, 384);
        const coin = makeCoin(canvasTexture(face, renderer), { dim: it.played ? .42 : 1 });
        coin.position.y = 2.35;
        const label = plate(renderer, it); label.position.set(0, .62, .25);
        const shade = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32),
          new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: .35, depthWrite: false }));
        shade.rotation.x = -Math.PI / 2; shade.scale.y = .4; shade.position.y = .02;
        group.add(coin, label, shade); world.add(group);
        return { i, group, coin, side: i % 2 ? 1 : -1, heat: 0 };
      });
      if (now > 0 && now < n) lay(textPlane(renderer, 'HOY', { w: 1.9, h: .8, color: '#ff5a5a' }), now - .62, -3.1);
      layout();
      beam.visible = now < n;
      if (now < n) beam.position.copy(stops[now].group.position);
      pos = progress();
    },
  };
}
