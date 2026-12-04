// ==========================================
// 1. 基礎場景、相機、渲染器設定
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x05070e, 0.045);

const camera = new THREE.PerspectiveCamera(
  55,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// 內建輕量級 360° 拖曳旋轉 + 滾輪縮放控制（支援直接雙擊 index.html 開啟）
const orbit = {
  theta: 0,
  phi: 1.4,
  radius: 8.6,
  targetTheta: 0,
  targetPhi: 1.4,
  targetRadius: 8.6,
  isDragging: false,
  movedDistance: 0,
  lastX: 0,
  lastY: 0,
};

renderer.domElement.addEventListener('pointerdown', (e) => {
  orbit.isDragging = true;
  orbit.movedDistance = 0;
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (!orbit.isDragging) return;
  const dx = e.clientX - orbit.lastX;
  const dy = e.clientY - orbit.lastY;
  orbit.movedDistance += Math.hypot(dx, dy);
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;

  orbit.targetTheta -= dx * 0.006;
  orbit.targetPhi = Math.max(0.25, Math.min(Math.PI - 0.25, orbit.targetPhi - dy * 0.006));
});

window.addEventListener('pointerup', () => {
  orbit.isDragging = false;
});

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    orbit.targetRadius = Math.max(4.2, Math.min(16, orbit.targetRadius + e.deltaY * 0.006));
  },
  { passive: false }
);

function updateOrbitCamera(delta) {
  const damp = Math.min(delta * 7, 1);
  orbit.theta += (orbit.targetTheta - orbit.theta) * damp;
  orbit.phi += (orbit.targetPhi - orbit.phi) * damp;
  orbit.radius += (orbit.targetRadius - orbit.radius) * damp;

  camera.position.set(
    orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    orbit.radius * Math.cos(orbit.phi),
    orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta)
  );
  camera.lookAt(0, 0, 0);
}
updateOrbitCamera(1);

// ==========================================
// 2. 主題配色定義
// ==========================================
const THEMES = {
  cyber: {
    c1: new THREE.Color('#00f5ff'),
    c2: new THREE.Color('#7b2ff7'),
    wire: new THREE.Color('#38f2ff'),
    css1: '#00f5ff',
    css2: '#7b2ff7',
  },
  aurora: {
    c1: new THREE.Color('#ff6b6b'),
    c2: new THREE.Color('#ffd93d'),
    wire: new THREE.Color('#ff9f43'),
    css1: '#ff6b6b',
    css2: '#ffd93d',
  },
  emerald: {
    c1: new THREE.Color('#00ffaa'),
    c2: new THREE.Color('#0088ff'),
    wire: new THREE.Color('#00f5d4'),
    css1: '#00ffaa',
    css2: '#0088ff',
  },
};

let currentTheme = THEMES.cyber;
const targetColor1 = currentTheme.c1.clone();
const targetColor2 = currentTheme.c2.clone();

// ==========================================
// 3. 程序化生成 4 種 3D 粒子目標形狀 (12,000 粒子)
// ==========================================
const PARTICLE_COUNT = 12000;

function generateShapes(count) {
  const galaxy = new Float32Array(count * 3);
  const torusKnot = new Float32Array(count * 3);
  const sphere = new Float32Array(count * 3);
  const wave = new Float32Array(count * 3);

  const branches = 5;
  const side = Math.ceil(Math.sqrt(count));

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;

    // --- 形態 1：星系漩渦 (Galaxy Spiral) ---
    const radius = Math.pow(Math.random(), 0.7) * 5.2;
    const branchAngle = ((i % branches) / branches) * Math.PI * 2;
    const spinAngle = radius * 1.15;
    const spread = 0.28 * (1 + radius * 0.22);
    const rx = (Math.random() - 0.5) * spread;
    const ry = (Math.random() - 0.5) * spread * 0.7;
    const rz = (Math.random() - 0.5) * spread;

    galaxy[i3] = Math.cos(branchAngle + spinAngle) * radius + rx;
    galaxy[i3 + 1] = ry;
    galaxy[i3 + 2] = Math.sin(branchAngle + spinAngle) * radius + rz;

    // --- 形態 2：3D 環面結 (Torus Knot) ---
    const u = (i / count) * Math.PI * 2 * 3;
    const p = 2;
    const q = 3;
    const rTube = 2.0 + 0.85 * Math.cos(q * u);
    const tubeNoise = (Math.random() - 0.5) * 0.55;
    const tubeAngle = Math.random() * Math.PI * 2;

    torusKnot[i3] =
      rTube * Math.cos(p * u) + Math.cos(tubeAngle) * tubeNoise;
    torusKnot[i3 + 1] =
      0.95 * Math.sin(q * u) + Math.sin(tubeAngle) * tubeNoise;
    torusKnot[i3 + 2] =
      rTube * Math.sin(p * u) + Math.sin(tubeAngle) * tubeNoise;

    // --- 形態 3：量子球體 (Fibonacci Sphere + 外層星環) ---
    if (i < count * 0.78) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / (count * 0.78));
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const rSphere = 2.65 + (Math.random() - 0.5) * 0.25;
      sphere[i3] = rSphere * Math.sin(phi) * Math.cos(theta);
      sphere[i3 + 1] = rSphere * Math.cos(phi);
      sphere[i3 + 2] = rSphere * Math.sin(phi) * Math.sin(theta);
    } else {
      const ringAngle = Math.random() * Math.PI * 2;
      const ringRadius = 3.6 + Math.random() * 1.1;
      sphere[i3] = Math.cos(ringAngle) * ringRadius;
      sphere[i3 + 1] = (Math.random() - 0.5) * 0.16;
      sphere[i3 + 2] = Math.sin(ringAngle) * ringRadius;
    }

    // --- 形態 4：流體波浪網格 (Wave Grid) ---
    const gx = (i % side) / side - 0.5;
    const gz = Math.floor(i / side) / side - 0.5;
    const wx = gx * 9.5;
    const wz = gz * 9.5;
    const wy =
      Math.sin(wx * 0.9) * 0.65 +
      Math.cos(wz * 0.9) * 0.65 +
      Math.sin((wx + wz) * 0.5) * 0.35;
    wave[i3] = wx;
    wave[i3 + 1] = wy;
    wave[i3 + 2] = wz;
  }

  return { galaxy, torusKnot, sphere, wave };
}

const shapes = generateShapes(PARTICLE_COUNT);

const particleGeo = new THREE.BufferGeometry();
const positions = new Float32Array(shapes.galaxy);
const targetPositions = new Float32Array(shapes.galaxy);
const randomSeeds = new Float32Array(PARTICLE_COUNT);
const scales = new Float32Array(PARTICLE_COUNT);

for (let i = 0; i < PARTICLE_COUNT; i++) {
  randomSeeds[i] = Math.random();
  scales[i] = 0.6 + Math.random() * 1.4;
}

particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
particleGeo.setAttribute('aSeed', new THREE.BufferAttribute(randomSeeds, 1));
particleGeo.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));

// ==========================================
// 4. 自訂 GLSL ShaderMaterial（GPU 粒子互動與發光）
// ==========================================
const uniforms = {
  uTime: { value: 0 },
  uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
  uColor1: { value: currentTheme.c1.clone() },
  uColor2: { value: currentTheme.c2.clone() },
  uMouse3D: { value: new THREE.Vector3(999, 999, 999) },
  uMouseMode: { value: 1.0 },
  uPulse: { value: 0.0 },
};

const particleMat = new THREE.ShaderMaterial({
  uniforms,
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */ `
    uniform float uTime;
    uniform float uPixelRatio;
    uniform vec3 uMouse3D;
    uniform float uMouseMode;
    uniform float uPulse;

    attribute float aSeed;
    attribute float aScale;

    varying float vMix;
    varying float vHighlight;

    void main() {
      vec3 pos = position;

      float wave = sin(uTime * 1.4 + aSeed * 6.2831) * 0.08;
      pos.y += wave;
      pos.x += cos(uTime * 1.1 + aSeed * 12.56) * 0.05;

      vec3 toParticle = pos - uMouse3D;
      float dist = length(toParticle);
      float influenceRadius = 2.4;
      float force = smoothstep(influenceRadius, 0.0, dist);
      vec3 dir = dist > 0.001 ? normalize(toParticle) : vec3(0.0, 1.0, 0.0);
      pos += dir * force * 1.25 * uMouseMode;

      float distFromCenter = length(pos);
      float pulseRing = smoothstep(1.2, 0.0, abs(distFromCenter - (1.0 - uPulse) * 6.5));
      pos += normalize(pos + vec3(0.0001)) * pulseRing * uPulse * 0.9;

      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mvPosition;

      float size = (22.0 * aScale + force * 18.0 + pulseRing * uPulse * 20.0) * uPixelRatio;
      gl_PointSize = size / max(-mvPosition.z, 1.0);

      vMix = clamp(distFromCenter / 5.2, 0.0, 1.0);
      vHighlight = clamp(force + pulseRing * uPulse, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 uColor1;
    uniform vec3 uColor2;

    varying float vMix;
    varying float vHighlight;

    void main() {
      float d = distance(gl_PointCoord, vec2(0.5));
      if (d > 0.5) discard;

      float glow = pow(1.0 - d * 2.0, 2.2);
      vec3 baseColor = mix(uColor1, uColor2, vMix);
      vec3 finalColor = mix(baseColor, vec3(1.0), vHighlight * 0.65);

      gl_FragColor = vec4(finalColor, glow * 0.92);
    }
  `,
});

const particleSystem = new THREE.Points(particleGeo, particleMat);
particleSystem.position.x = window.innerWidth > 820 ? 1.3 : 0;
scene.add(particleSystem);

// ==========================================
// 5. 中央互動幾何核心（線框多面體 + 雙軌道光環）
// ==========================================
const coreGroup = new THREE.Group();
coreGroup.position.copy(particleSystem.position);
scene.add(coreGroup);

const icoGeo = new THREE.IcosahedronGeometry(1.15, 1);
const icoMat = new THREE.MeshBasicMaterial({
  color: currentTheme.wire,
  wireframe: true,
  transparent: true,
  opacity: 0.24,
});
const coreMesh = new THREE.Mesh(icoGeo, icoMat);
coreGroup.add(coreMesh);

const ringGeo = new THREE.TorusGeometry(1.75, 0.012, 16, 100);
const ringMat = new THREE.MeshBasicMaterial({
  color: currentTheme.c1,
  transparent: true,
  opacity: 0.35,
});
const ring1 = new THREE.Mesh(ringGeo, ringMat);
ring1.rotation.x = Math.PI * 0.35;
coreGroup.add(ring1);

const ring2 = new THREE.Mesh(ringGeo, ringMat.clone());
ring2.scale.setScalar(1.22);
ring2.rotation.y = Math.PI * 0.4;
ring2.rotation.x = -Math.PI * 0.25;
coreGroup.add(ring2);

// ==========================================
// 6. 滑鼠 Raycasting 映射到 3D 空間
// ==========================================
const raycaster = new THREE.Raycaster();
const mouseNDC = new THREE.Vector2(99, 99);
const interactPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const intersectPoint = new THREE.Vector3();
const localMouseTarget = new THREE.Vector3(999, 999, 999);

window.addEventListener('pointermove', (e) => {
  mouseNDC.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseNDC.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

window.addEventListener('pointerleave', () => {
  localMouseTarget.set(999, 999, 999);
});

renderer.domElement.addEventListener('click', () => {
  if (orbit.movedDistance < 6) {
    triggerPulse();
  }
});

function triggerPulse() {
  uniforms.uPulse.value = 1.0;
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    triggerPulse();
  }
});

// ==========================================
// 7. UI 互動控制綁定
// ==========================================
let speedMultiplier = 1.0;

document.getElementById('shape-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-shape]');
  if (!btn) return;
  document
    .querySelectorAll('#shape-buttons .pill')
    .forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');

  const shapeName = btn.dataset.shape;
  const nextArray = shapes[shapeName];
  if (nextArray) {
    targetPositions.set(nextArray);
    triggerPulse();
  }
});

document.getElementById('theme-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-theme]');
  if (!btn) return;
  document
    .querySelectorAll('#theme-buttons .swatch')
    .forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');

  const theme = THEMES[btn.dataset.theme];
  if (theme) {
    currentTheme = theme;
    targetColor1.copy(theme.c1);
    targetColor2.copy(theme.c2);
    document.documentElement.style.setProperty('--accent-1', theme.css1);
    document.documentElement.style.setProperty('--accent-2', theme.css2);
  }
});

document.getElementById('mouse-mode-buttons').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn) return;
  document
    .querySelectorAll('#mouse-mode-buttons .pill')
    .forEach((el) => el.classList.remove('active'));
  btn.classList.add('active');
  uniforms.uMouseMode.value = btn.dataset.mode === 'repel' ? 1.0 : -1.0;
});

const speedSlider = document.getElementById('speed-slider');
const speedVal = document.getElementById('speed-val');
speedSlider.addEventListener('input', () => {
  speedMultiplier = parseFloat(speedSlider.value);
  speedVal.textContent = `${speedMultiplier.toFixed(1)}x`;
});

document.getElementById('btn-pulse').addEventListener('click', triggerPulse);

const uiElements = [
  document.getElementById('ui-topbar'),
  document.getElementById('ui-hero'),
  document.getElementById('ui-dock'),
];
const btnRestore = document.getElementById('btn-restore-ui');

document.getElementById('btn-toggle-ui').addEventListener('click', () => {
  uiElements.forEach((el) => el.classList.add('ui-hidden'));
  btnRestore.classList.remove('hidden');
  particleSystem.position.x = 0;
  coreGroup.position.x = 0;
});

btnRestore.addEventListener('click', () => {
  uiElements.forEach((el) => el.classList.remove('ui-hidden'));
  btnRestore.classList.add('hidden');
  const offsetX = window.innerWidth > 820 ? 1.3 : 0;
  particleSystem.position.x = offsetX;
  coreGroup.position.x = offsetX;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio, 2);

  if (btnRestore.classList.contains('hidden')) {
    const offsetX = window.innerWidth > 820 ? 1.3 : 0;
    particleSystem.position.x = offsetX;
    coreGroup.position.x = offsetX;
  }
});

// ==========================================
// 8. 主渲染迴圈 (Animation Loop + FPS 監控)
// ==========================================
const clock = new THREE.Clock();
let simTime = 0;
let frameCount = 0;
let lastFpsTime = performance.now();
const fpsEl = document.getElementById('stat-fps');

function animate() {
  requestAnimationFrame(animate);

  const delta = Math.min(clock.getDelta(), 0.05);
  simTime += delta * speedMultiplier;
  uniforms.uTime.value = simTime;

  const posAttr = particleGeo.attributes.position;
  const arr = posAttr.array;
  const lerpFactor = Math.min(delta * 4.5, 1);
  let needsUpdate = false;

  for (let i = 0; i < arr.length; i++) {
    const diff = targetPositions[i] - arr[i];
    if (Math.abs(diff) > 0.0005) {
      arr[i] += diff * lerpFactor;
      needsUpdate = true;
    }
  }
  if (needsUpdate) {
    posAttr.needsUpdate = true;
  }

  uniforms.uColor1.value.lerp(targetColor1, delta * 5);
  uniforms.uColor2.value.lerp(targetColor2, delta * 5);
  icoMat.color.lerp(currentTheme.wire, delta * 5);
  ringMat.color.lerp(targetColor1, delta * 5);
  ring2.material.color.lerp(targetColor2, delta * 5);

  if (uniforms.uPulse.value > 0.001) {
    uniforms.uPulse.value = Math.max(0, uniforms.uPulse.value - delta * 1.15);
  }

  particleSystem.rotation.y += delta * 0.14 * speedMultiplier;
  coreMesh.rotation.x += delta * 0.28 * speedMultiplier;
  coreMesh.rotation.y -= delta * 0.35 * speedMultiplier;
  ring1.rotation.z += delta * 0.45 * speedMultiplier;
  ring2.rotation.z -= delta * 0.32 * speedMultiplier;

  const coreScale = 1 + uniforms.uPulse.value * 0.22;
  coreGroup.scale.setScalar(coreScale);

  if (mouseNDC.x < 10) {
    interactPlane.normal.copy(camera.position).normalize();
    raycaster.setFromCamera(mouseNDC, camera);
    if (raycaster.ray.intersectPlane(interactPlane, intersectPoint)) {
      localMouseTarget.copy(intersectPoint);
      particleSystem.worldToLocal(localMouseTarget);
    }
  }
  uniforms.uMouse3D.value.lerp(localMouseTarget, delta * 12);

  updateOrbitCamera(delta);
  renderer.render(scene, camera);

  frameCount++;
  const now = performance.now();
  if (now - lastFpsTime >= 500) {
    const fps = Math.round((frameCount * 1000) / (now - lastFpsTime));
    fpsEl.textContent = `${fps} FPS`;
    frameCount = 0;
    lastFpsTime = now;
  }
}

animate();
