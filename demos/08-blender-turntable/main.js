// ==========================================
// 08 · Blender MCP → GLB → Three.js 黑膠唱片機（電腦＋手機自適應）
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  40,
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
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// 判斷是否為手機／直向螢幕
function isMobileLayout() {
  return (
    window.innerWidth <= 960 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
}

function getAspectScale() {
  const aspect = window.innerWidth / window.innerHeight;
  // 直向手機自動拉遠鏡頭，確保整部唱片機完整顯示
  return aspect < 1 ? Math.min(1.85, 1.12 / Math.max(aspect, 0.45)) : 1.0;
}

// ==========================================
// 1. 程序化攝影棚反射環境
// ==========================================
function createStudioEnv() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16141a);

  const panels = [
    { pos: [6, 5, 6], scale: [6, 4, 0.2], color: 0xfff3de },
    { pos: [-7, 4, -4], scale: [5, 4, 0.2], color: 0x7cb8ff },
    { pos: [0, 8, 0], scale: [8, 0.2, 8], color: 0xffe4b8 },
    { pos: [0, -4, 6], scale: [6, 2, 0.2], color: 0xff9a44 },
  ];
  panels.forEach((p) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: p.color })
    );
    m.position.set(...p.pos);
    m.scale.set(...p.scale);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  });

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}
scene.environment = createStudioEnv();

// ==========================================
// 2. 攝影棚燈光與桌面舞台
// ==========================================
scene.add(new THREE.AmbientLight(0xfff1dc, 0.35));

const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.8);
keyLight.position.set(5, 8, 6);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x6bb8ff, 0.9);
rimLight.position.set(-6, 4, -5);
scene.add(rimLight);

const tubeLight = new THREE.PointLight(0xff8a2b, 2.4, 6, 1.6);
tubeLight.position.set(1.1, 1.35, -1.18);

const stageGroup = new THREE.Group();
stageGroup.position.x = isMobileLayout() ? 0 : 0.75;
scene.add(stageGroup);
stageGroup.add(tubeLight);

const floor = new THREE.Mesh(
  new THREE.CylinderGeometry(4.2, 4.4, 0.14, 64),
  new THREE.MeshStandardMaterial({
    color: 0x121116,
    metalness: 0.45,
    roughness: 0.35,
  })
);
floor.position.y = -0.07;
floor.receiveShadow = true;
stageGroup.add(floor);

const dustCount = 120;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 10;
  dustPos[i * 3 + 1] = 0.2 + Math.random() * 4.5;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 10;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({
    color: 0xffcf82,
    size: 0.04,
    transparent: true,
    opacity: 0.45,
  })
);
scene.add(dust);

// ==========================================
// 3. 載入 Blender MCP 匯出嘅 aurelia-turntable.glb
// ==========================================
let modelRoot = null;
let mixer = null;
let woodMat = null;
let filamentMats = [];
let tonearmPivot = null;
let tonearmBaseRotY = 0;

let isPlaying = true;
let armDropped = true;
let tubesOn = true;
let wireframeOn = false;
let rpmSpeed = 1.0;

const metaPill = document.getElementById('model-meta');

function onGLBLoaded(gltf) {
  modelRoot = gltf.scene;
  let tris = 0;
  let meshes = 0;

  modelRoot.traverse((obj) => {
    if (obj.name === 'Tonearm_Pivot') {
      tonearmPivot = obj;
      tonearmBaseRotY = obj.rotation.y;
    }
    if (obj.isMesh) {
      meshes++;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.geometry.index) tris += obj.geometry.index.count / 3;
      else if (obj.geometry.attributes.position) tris += obj.geometry.attributes.position.count / 3;

      if (obj.name === 'Plinth_Wood' && obj.material) {
        woodMat = obj.material;
      }
      if (obj.name.startsWith('TubeGlow_') && obj.material) {
        filamentMats.push(obj.material);
      }
      if (obj.name.startsWith('Tube_Glass') && obj.material) {
        obj.material.transparent = true;
        obj.material.opacity = 0.24;
        obj.material.roughness = 0.05;
        obj.material.depthWrite = false;
      }
    }
  });

  stageGroup.add(modelRoot);

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(modelRoot);
    gltf.animations.forEach((clip) => {
      mixer.clipAction(clip).play();
    });
  }

  metaPill.textContent = isMobileLayout()
    ? `GLB • ${Math.round(tris).toLocaleString()} Tris`
    : `Blender GLB • ${meshes} Meshes • ${Math.round(tris).toLocaleString()} Tris`;
}

function loadTurntableGLB() {
  const loader = new THREE.GLTFLoader();

  if (window.location.protocol === 'file:' && window.EMBEDDED_GLB_BASE64) {
    const bin = atob(window.EMBEDDED_GLB_BASE64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onGLBLoaded, (err) => console.error(err));
  } else {
    loader.load('./aurelia-turntable.glb', onGLBLoaded, undefined, () => {
      if (window.EMBEDDED_GLB_BASE64) {
        const bin = atob(window.EMBEDDED_GLB_BASE64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loader.parse(bytes.buffer, '', onGLBLoaded);
      }
    });
  }
}

loadTurntableGLB();

// ==========================================
// 4. 自適應鏡頭預設 + 單指旋轉 + 雙指縮放 (Pinch-to-Zoom)
// ==========================================
const CAM_PRESETS = {
  hero: { theta: 0.56, phi: 1.06, radius: 6.4, target: new THREE.Vector3(0.4, 0.55, 0) },
  top: { theta: 0.0, phi: 0.22, radius: 6.2, target: new THREE.Vector3(0.3, 0.6, 0) },
  tubes: { theta: 0.88, phi: 1.18, radius: 3.2, target: new THREE.Vector3(1.1, 1.05, -1.05) },
};
const CAM_ORDER = ['hero', 'top', 'tubes'];
let currentCamKey = 'hero';

const initScale = getAspectScale();
const camCtrl = {
  theta: CAM_PRESETS.hero.theta,
  phi: CAM_PRESETS.hero.phi,
  radius: CAM_PRESETS.hero.radius * initScale,
  targetTheta: CAM_PRESETS.hero.theta,
  targetPhi: CAM_PRESETS.hero.phi,
  targetRadius: CAM_PRESETS.hero.radius * initScale,
  target: new THREE.Vector3(isMobileLayout() ? 0 : 0.4, 0.55, 0),
  desiredTarget: new THREE.Vector3(isMobileLayout() ? 0 : 0.4, 0.55, 0),
};

function applyCameraPreset(key) {
  const p = CAM_PRESETS[key];
  if (!p) return;
  currentCamKey = key;
  const scale = getAspectScale();
  camCtrl.targetTheta = p.theta;
  camCtrl.targetPhi = p.phi;
  camCtrl.targetRadius = p.radius * scale;
  camCtrl.desiredTarget.copy(p.target);
  if (isMobileLayout()) {
    camCtrl.desiredTarget.x = key === 'tubes' ? 0.95 : 0;
  }
  document.querySelectorAll('#cam-btns .btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.cam === key);
  });
}

// 支援多點觸控（單指旋轉 / 雙指縮放）+ 滑鼠拖曳
const activePointers = new Map();
let lastPinchDist = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  // 手機點擊畫布時，若抽屜開著就自動收起，方便睇模型
  if (isMobileLayout() && panel.classList.contains('sheet-open')) {
    closeMobileSheet();
  }
});

window.addEventListener('pointermove', (e) => {
  if (!activePointers.has(e.pointerId)) return;
  const prev = activePointers.get(e.pointerId);
  const curr = { x: e.clientX, y: e.clientY };
  activePointers.set(e.pointerId, curr);

  if (activePointers.size === 1) {
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    camCtrl.targetTheta -= dx * 0.007;
    camCtrl.targetPhi = Math.max(0.18, Math.min(1.48, camCtrl.targetPhi - dy * 0.006));
  } else if (activePointers.size === 2) {
    const pts = Array.from(activePointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist !== null) {
      const delta = lastPinchDist - dist;
      camCtrl.targetRadius = Math.max(2.4, Math.min(16, camCtrl.targetRadius + delta * 0.02));
    }
    lastPinchDist = dist;
  }
});

function clearPointer(e) {
  activePointers.delete(e.pointerId);
  if (activePointers.size < 2) lastPinchDist = null;
}
window.addEventListener('pointerup', clearPointer);
window.addEventListener('pointercancel', clearPointer);

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camCtrl.targetRadius = Math.max(2.4, Math.min(16, camCtrl.targetRadius + e.deltaY * 0.005));
  },
  { passive: false }
);

// ==========================================
// 5. UI 互動綁定（同步電腦版與手機快速列）
// ==========================================
const panel = document.getElementById('control-panel');
const mobileBar = document.getElementById('mobile-bar');
const btnPlay = document.getElementById('btn-play');
const mBtnPlay = document.getElementById('m-btn-play');
const btnDesktopToggle = document.getElementById('btn-desktop-toggle');

function syncPlayButtons() {
  btnPlay.classList.toggle('active', isPlaying);
  btnPlay.textContent = isPlaying ? '⏸ 暫停播放' : '▶ 播放黑膠';
  mBtnPlay.textContent = isPlaying ? '⏸ 暫停' : '▶ 播放';
}

function togglePlay() {
  isPlaying = !isPlaying;
  syncPlayButtons();
}
btnPlay.addEventListener('click', togglePlay);
mBtnPlay.addEventListener('click', togglePlay);

// 手機抽屜開合
function openMobileSheet() {
  panel.classList.add('sheet-open');
  mobileBar.classList.add('hidden');
}
function closeMobileSheet() {
  panel.classList.remove('sheet-open');
  mobileBar.classList.remove('hidden');
}
document.getElementById('m-btn-sheet').addEventListener('click', openMobileSheet);
document.getElementById('btn-close-sheet').addEventListener('click', closeMobileSheet);

// 手機快速切換鏡頭
document.getElementById('m-btn-cam').addEventListener('click', () => {
  const nextIdx = (CAM_ORDER.indexOf(currentCamKey) + 1) % CAM_ORDER.length;
  applyCameraPreset(CAM_ORDER[nextIdx]);
});

// 電腦版收起／顯示側邊面板
btnDesktopToggle.addEventListener('click', () => {
  const hidden = panel.classList.toggle('desktop-hidden');
  btnDesktopToggle.textContent = hidden ? '顯示面板' : '收起面板';
  stageGroup.position.x = hidden || isMobileLayout() ? 0 : 0.75;
});

const btnArm = document.getElementById('btn-arm');
btnArm.addEventListener('click', () => {
  armDropped = !armDropped;
  btnArm.classList.toggle('active', !armDropped);
  btnArm.textContent = armDropped ? '唱臂：已落針' : '唱臂：已抬起';
});

document.getElementById('rpm-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  document.querySelectorAll('#rpm-btns .btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  rpmSpeed = parseFloat(b.dataset.rpm);
});

const targetWoodColor = new THREE.Color('#3b1f10');
document.getElementById('wood-swatches').addEventListener('click', (e) => {
  const s = e.target.closest('.swatch');
  if (!s) return;
  document.querySelectorAll('#wood-swatches .swatch').forEach((x) => x.classList.remove('active'));
  s.classList.add('active');
  targetWoodColor.set(s.dataset.color);
});

document.getElementById('cam-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  applyCameraPreset(b.dataset.cam);
});

const btnTubes = document.getElementById('btn-tubes');
btnTubes.addEventListener('click', () => {
  tubesOn = !tubesOn;
  btnTubes.classList.toggle('active', tubesOn);
  btnTubes.textContent = tubesOn ? '真空管暖光：開' : '真空管暖光：關';
});

const btnWire = document.getElementById('btn-wire');
btnWire.addEventListener('click', () => {
  wireframeOn = !wireframeOn;
  btnWire.classList.toggle('active', wireframeOn);
  btnWire.textContent = wireframeOn ? 'Blender 線框：開' : 'Blender 線框：關';
  if (modelRoot) {
    modelRoot.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material.wireframe = wireframeOn;
      }
    });
  }
});

// 視窗旋轉或改變大小時自動重新適配手機／電腦構圖
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);

  const mobile = isMobileLayout();
  stageGroup.position.x = mobile || panel.classList.contains('desktop-hidden') ? 0 : 0.75;
  applyCameraPreset(currentCamKey);
  if (!mobile) {
    closeMobileSheet();
  }
});

// ==========================================
// 6. 主渲染迴圈
// ==========================================
const clock = new THREE.Clock();
let currentSpeed = 1.0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  const desiredSpeed = isPlaying && armDropped ? rpmSpeed : 0.0;
  currentSpeed += (desiredSpeed - currentSpeed) * Math.min(dt * 3.5, 1);
  if (mixer) {
    mixer.update(dt * currentSpeed);
  }

  if (tonearmPivot) {
    const desiredArmRot = armDropped ? tonearmBaseRotY : tonearmBaseRotY - 0.34;
    tonearmPivot.rotation.y += (desiredArmRot - tonearmPivot.rotation.y) * Math.min(dt * 5, 1);
  }

  if (woodMat) {
    woodMat.color.lerp(targetWoodColor, dt * 6);
  }

  const pulse = tubesOn ? 2.2 + Math.sin(t * 3.2) * 0.25 : 0.0;
  tubeLight.intensity += (pulse - tubeLight.intensity) * Math.min(dt * 6, 1);
  filamentMats.forEach((m) => {
    const targetEm = tubesOn ? 1.8 : 0.0;
    m.emissiveIntensity += (targetEm - m.emissiveIntensity) * Math.min(dt * 6, 1);
  });

  const damp = Math.min(dt * 6, 1);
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

  dust.rotation.y += dt * 0.03;

  renderer.render(scene, camera);
}

animate();
