// ==========================================
// 09 · Hawthorne House (Blender MCP → GLB → Three.js)
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x162038, 0.015);

function isMobileLayout() {
  return (
    window.innerWidth <= 960 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
}

function getAspectScale() {
  const aspect = window.innerWidth / window.innerHeight;
  return aspect < 1 ? Math.min(1.85, 1.15 / Math.max(aspect, 0.45)) : 1.0;
}

const camera = new THREE.PerspectiveCamera(
  42,
  window.innerWidth / window.innerHeight,
  0.1,
  200
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

// ==========================================
// 1. 大氣漸層天空球 (Sky Dome Shader)
// ==========================================
const skyUniforms = {
  uTopColor: { value: new THREE.Color('#0a1024') },
  uHorizonColor: { value: new THREE.Color('#1d2a48') },
  uBottomColor: { value: new THREE.Color('#090d1a') },
};

const skyDome = new THREE.Mesh(
  new THREE.SphereGeometry(95, 32, 20),
  new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      varying vec3 vWorldPos;
      void main() {
        float h = normalize(vWorldPos).y;
        vec3 col = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(h, 0.55))
          : mix(uHorizonColor, uBottomColor, pow(-h, 0.45));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  })
);
scene.add(skyDome);

// ==========================================
// 2. 日夜主燈光 + 室外門廊/車庫/小徑暖光點光源
// ==========================================
const hemiLight = new THREE.HemisphereLight(0x4c669e, 0x161e1c, 0.45);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0x7c9ce0, 0.55);
sunLight.position.set(12, 18, -14);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 65;
const dShadow = 19;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// 對應 Blender 模型中的壁燈與庭院路燈位置（Blender (x,y,z) -> glTF Three.js (x, z, -y)）
const warmLights = [];
const lanternCoords = [
  [-1.12, 2.45, 2.85, 2.0, 8.5],  // 前門左壁燈
  [0.72, 2.45, 2.85, 2.0, 8.5],   // 前門右壁燈
  [3.12, 2.45, 3.05, 1.7, 8.0],   // 車庫左壁燈
  [7.08, 2.45, 3.05, 1.7, 8.0],   // 車庫右壁燈
  [0.95, 1.15, 5.4, 1.3, 6.5],    // 小徑路燈 1
  [-2.65, 1.15, 7.9, 1.3, 6.5],   // 小徑路燈 2
  [-4.5, 1.15, 9.8, 1.3, 6.5],    // 小徑路燈 3
];
lanternCoords.forEach(([x, y, z, intensity, dist]) => {
  const pt = new THREE.PointLight(0xffb454, intensity, dist, 1.7);
  pt.position.set(x, y, z);
  scene.add(pt);
  warmLights.push({ light: pt, baseIntensity: intensity });
});

// 漂浮螢火蟲粒子
const ffCount = 95;
const ffPos = new Float32Array(ffCount * 3);
const ffPhase = new Float32Array(ffCount);
for (let i = 0; i < ffCount; i++) {
  ffPos[i * 3] = (Math.random() - 0.5) * 20;
  ffPos[i * 3 + 1] = 0.6 + Math.random() * 6.5;
  ffPos[i * 3 + 2] = (Math.random() - 0.5) * 18 + 1;
  ffPhase[i] = Math.random() * Math.PI * 2;
}
const ffGeo = new THREE.BufferGeometry();
ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
const ffMat = new THREE.PointsMaterial({
  color: 0xffe588,
  size: 0.14,
  transparent: true,
  opacity: 0.85,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
scene.add(new THREE.Points(ffGeo, ffMat));

// ==========================================
// 3. 載入 Blender MCP 匯出嘅 hawthorne-house.glb
// ==========================================
let houseModel = null;
const windowMats = [];
const lanternMats = [];
const badgeEl = document.getElementById('model-badge');

function onHouseLoaded(gltf) {
  houseModel = gltf.scene;
  let tris = 0;
  let meshes = 0;

  houseModel.traverse((obj) => {
    if (obj.isMesh) {
      meshes++;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.geometry.index) tris += obj.geometry.index.count / 3;
      else if (obj.geometry.attributes.position) tris += obj.geometry.attributes.position.count / 3;

      if (obj.material) {
        if (obj.material.name === 'Window_Glass' && !windowMats.includes(obj.material)) {
          windowMats.push(obj.material);
        }
        if (obj.material.name === 'Lantern_Glass' && !lanternMats.includes(obj.material)) {
          lanternMats.push(obj.material);
        }
      }
    }
  });

  scene.add(houseModel);
  badgeEl.textContent = `BLENDER GLB • ${Math.round(tris).toLocaleString()} Tris`;
}

function loadHouseGLB() {
  const loader = new THREE.GLTFLoader();
  if (window.location.protocol === 'file:' && window.EMBEDDED_HOUSE_GLB_B64) {
    const bin = atob(window.EMBEDDED_HOUSE_GLB_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onHouseLoaded, (err) => console.error(err));
  } else {
    loader.load('./hawthorne-house.glb?v=2', onHouseLoaded, undefined, () => {
      if (window.EMBEDDED_HOUSE_GLB_B64) {
        const bin = atob(window.EMBEDDED_HOUSE_GLB_B64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loader.parse(bytes.buffer, '', onHouseLoaded);
      }
    });
  }
}

loadHouseGLB();

// ==========================================
// 4. 三種日夜光影預設
// ==========================================
const PRESETS = {
  daylight: {
    skyTop: new THREE.Color('#5a92d6'),
    skyHorizon: new THREE.Color('#cfe2f3'),
    skyBottom: new THREE.Color('#9ab2c7'),
    fog: new THREE.Color('#c8dced'),
    sunColor: new THREE.Color('#fff7e8'),
    sunIntensity: 1.9,
    sunPos: new THREE.Vector3(16, 24, 15),
    hemiSky: new THREE.Color('#d8ecff'),
    hemiGround: new THREE.Color('#4a5f42'),
    hemiIntensity: 0.9,
    winColor: new THREE.Color('#8cb5d8'),
    winEmissive: new THREE.Color('#3b5f82'),
    winEmInt: 0.12,
    lanternMult: 0.04,
    lanternEmInt: 0.15,
    fireflyOpacity: 0.0,
    exposure: 1.05,
  },
  sunset: {
    skyTop: new THREE.Color('#3d3461'),
    skyHorizon: new THREE.Color('#f09d78'),
    skyBottom: new THREE.Color('#452c3f'),
    fog: new THREE.Color('#d98d73'),
    sunColor: new THREE.Color('#ff9d57'),
    sunIntensity: 1.75,
    sunPos: new THREE.Vector3(-22, 9, 14),
    hemiSky: new THREE.Color('#ffb58a'),
    hemiGround: new THREE.Color('#3b2d38'),
    hemiIntensity: 0.72,
    winColor: new THREE.Color('#ffd394'),
    winEmissive: new THREE.Color('#ff9c3b'),
    winEmInt: 0.85,
    lanternMult: 0.75,
    lanternEmInt: 1.6,
    fireflyOpacity: 0.45,
    exposure: 1.06,
  },
  night: {
    skyTop: new THREE.Color('#0a1024'),
    skyHorizon: new THREE.Color('#1d2a48'),
    skyBottom: new THREE.Color('#090d1a'),
    fog: new THREE.Color('#162038'),
    sunColor: new THREE.Color('#7c9ce0'),
    sunIntensity: 0.55,
    sunPos: new THREE.Vector3(12, 18, -14),
    hemiSky: new THREE.Color('#4c669e'),
    hemiGround: new THREE.Color('#161e1c'),
    hemiIntensity: 0.45,
    winColor: new THREE.Color('#ffe0a8'),
    winEmissive: new THREE.Color('#ffaa40'),
    winEmInt: 1.4,
    lanternMult: 1.25,
    lanternEmInt: 2.6,
    fireflyOpacity: 0.85,
    exposure: 1.12,
  },
};

let currentPreset = PRESETS.night;

function setLightingMode(mode) {
  if (!PRESETS[mode]) return;
  currentPreset = PRESETS[mode];
  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
}

document.getElementById('lighting-btns').addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b) setLightingMode(b.dataset.mode);
});

const mobileBar = document.getElementById('mobile-bar');
mobileBar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mode]');
  if (b) setLightingMode(b.dataset.mode);
});

window.addEventListener('keydown', (e) => {
  if (e.key === '1') setLightingMode('daylight');
  if (e.key === '2') setLightingMode('sunset');
  if (e.key === '3') setLightingMode('night');
});

// ==========================================
// 5. 自適應相機控制（單指旋轉 / 雙指縮放 / 右鍵平移）
// ==========================================
const DEFAULT_CAM = {
  theta: -0.34,
  phi: 1.16,
  radius: 21.5,
  target: new THREE.Vector3(0, 2.4, 0.4),
};

const initScale = getAspectScale();
const camCtrl = {
  theta: DEFAULT_CAM.theta,
  phi: DEFAULT_CAM.phi,
  radius: DEFAULT_CAM.radius * initScale,
  targetTheta: DEFAULT_CAM.theta,
  targetPhi: DEFAULT_CAM.phi,
  targetRadius: DEFAULT_CAM.radius * initScale,
  target: DEFAULT_CAM.target.clone(),
  desiredTarget: DEFAULT_CAM.target.clone(),
};

let autoOrbit = false;
let wireframeOn = false;

const controlPanel = document.getElementById('control-panel');
function openSheet() {
  controlPanel.classList.add('sheet-open');
  mobileBar.classList.add('hidden');
}
function closeSheet() {
  controlPanel.classList.remove('sheet-open');
  mobileBar.classList.remove('hidden');
}
document.getElementById('m-btn-sheet').addEventListener('click', openSheet);
document.getElementById('btn-close-sheet').addEventListener('click', closeSheet);

// 觸控與滑鼠事件
const pointers = new Map();
let lastPinchDist = null;
let dragMode = 'orbit';

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('pointerdown', (e) => {
  dragMode = e.button === 2 ? 'pan' : 'orbit';
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (isMobileLayout() && controlPanel.classList.contains('sheet-open')) {
    closeSheet();
  }
});

window.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const curr = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, curr);

  if (pointers.size === 1) {
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (dragMode === 'orbit') {
      camCtrl.targetTheta -= dx * 0.0065;
      camCtrl.targetPhi = Math.max(0.28, Math.min(1.48, camCtrl.targetPhi - dy * 0.0055));
    } else {
      const panScale = camCtrl.radius * 0.0014;
      const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
      const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
      camCtrl.desiredTarget.addScaledVector(right, -dx * panScale);
      camCtrl.desiredTarget.addScaledVector(up, dy * panScale);
    }
  } else if (pointers.size === 2) {
    const pts = Array.from(pointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist !== null) {
      const delta = lastPinchDist - dist;
      camCtrl.targetRadius = Math.max(8, Math.min(46, camCtrl.targetRadius + delta * 0.05));
    }
    lastPinchDist = dist;
  }
});

function clearPtr(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) lastPinchDist = null;
}
window.addEventListener('pointerup', clearPtr);
window.addEventListener('pointercancel', clearPtr);

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camCtrl.targetRadius = Math.max(8, Math.min(46, camCtrl.targetRadius + e.deltaY * 0.015));
  },
  { passive: false }
);

const btnOrbit = document.getElementById('btn-orbit');
btnOrbit.addEventListener('click', () => {
  autoOrbit = !autoOrbit;
  btnOrbit.classList.toggle('active', autoOrbit);
});

const btnWire = document.getElementById('btn-wire');
btnWire.addEventListener('click', () => {
  wireframeOn = !wireframeOn;
  btnWire.classList.toggle('active', wireframeOn);
  if (houseModel) {
    houseModel.traverse((o) => {
      if (o.isMesh && o.material) o.material.wireframe = wireframeOn;
    });
  }
});

document.getElementById('btn-reset').addEventListener('click', () => {
  camCtrl.targetTheta = DEFAULT_CAM.theta;
  camCtrl.targetPhi = DEFAULT_CAM.phi;
  camCtrl.targetRadius = DEFAULT_CAM.radius * getAspectScale();
  camCtrl.desiredTarget.copy(DEFAULT_CAM.target);
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (!isMobileLayout()) closeSheet();
});

// ==========================================
// 6. 主渲染迴圈
// ==========================================
const clock = new THREE.Clock();
const fpsLabel = document.getElementById('status-fps');
let frames = 0;
let lastFps = performance.now();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (autoOrbit && pointers.size === 0) {
    camCtrl.targetTheta += dt * 0.22;
  }

  const damp = Math.min(dt * 7, 1);
  camCtrl.theta += (camCtrl.targetTheta - camCtrl.theta) * damp;
  camCtrl.phi += (camCtrl.targetPhi - camCtrl.phi) * damp;
  camCtrl.radius += (camCtrl.targetRadius - camCtrl.radius) * damp;
  camCtrl.target.lerp(camCtrl.desiredTarget, damp);

  camera.position.set(
    camCtrl.target.x + camCtrl.radius * Math.sin(camCtrl.phi) * Math.sin(camCtrl.theta),
    camCtrl.target.y + camCtrl.radius * Math.cos(camCtrl.phi),
    camCtrl.target.z + camCtrl.radius * Math.sin(camCtrl.phi) * Math.cos(camCtrl.theta)
  );
  camera.lookAt(camCtrl.target);

  // 光影平滑插值
  const p = currentPreset;
  const k = Math.min(dt * 4, 1);
  skyUniforms.uTopColor.value.lerp(p.skyTop, k);
  skyUniforms.uHorizonColor.value.lerp(p.skyHorizon, k);
  skyUniforms.uBottomColor.value.lerp(p.skyBottom, k);
  scene.fog.color.lerp(p.fog, k);

  sunLight.color.lerp(p.sunColor, k);
  sunLight.intensity += (p.sunIntensity - sunLight.intensity) * k;
  sunLight.position.lerp(p.sunPos, k);

  hemiLight.color.lerp(p.hemiSky, k);
  hemiLight.groundColor.lerp(p.hemiGround, k);
  hemiLight.intensity += (p.hemiIntensity - hemiLight.intensity) * k;

  windowMats.forEach((m) => {
    m.color.lerp(p.winColor, k);
    m.emissive.lerp(p.winEmissive, k);
    m.emissiveIntensity += (p.winEmInt - m.emissiveIntensity) * k;
  });

  lanternMats.forEach((m) => {
    m.emissiveIntensity += (p.lanternEmInt - m.emissiveIntensity) * k;
  });

  warmLights.forEach((wl) => {
    const targetI = wl.baseIntensity * p.lanternMult;
    wl.light.intensity += (targetI - wl.light.intensity) * k;
  });

  renderer.toneMappingExposure += (p.exposure - renderer.toneMappingExposure) * k;

  ffMat.opacity += (p.fireflyOpacity - ffMat.opacity) * k;
  if (ffMat.opacity > 0.02) {
    const arr = ffGeo.attributes.position.array;
    for (let i = 0; i < ffCount; i++) {
      arr[i * 3 + 1] += Math.sin(t * 1.4 + ffPhase[i]) * dt * 0.25;
      arr[i * 3] += Math.cos(t * 0.9 + ffPhase[i]) * dt * 0.18;
    }
    ffGeo.attributes.position.needsUpdate = true;
  }

  renderer.render(scene, camera);

  frames++;
  const now = performance.now();
  if (now - lastFps >= 500) {
    const fps = Math.round((frames * 1000) / (now - lastFps));
    fpsLabel.textContent = `BLENDER GLB · ${fps} FPS`;
    frames = 0;
    lastFps = now;
  }
}

animate();
