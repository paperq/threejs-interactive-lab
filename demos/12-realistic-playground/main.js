// ==========================================
// 12 · 寫實戶外遊樂場 (Blender PBR + PMREM 天空反射)
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7cc4f0);
scene.fog = new THREE.FogExp2(0x7cc4f0, 0.012);

function isMobileLayout() {
  return (
    window.innerWidth <= 960 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
}

const camera = new THREE.PerspectiveCamera(
  isMobileLayout() ? 52 : 44,
  window.innerWidth / window.innerHeight,
  0.1,
  140
);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// PMREM 天空環境反射（令不鏽鋼滑梯同轉盤扶手反射真實天空光）
function buildSkyEnv(skyHex, groundHex) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(skyHex);
  const gMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 30),
    new THREE.MeshBasicMaterial({ color: groundHex, side: THREE.DoubleSide })
  );
  gMesh.rotation.x = -Math.PI / 2;
  gMesh.position.y = -4;
  envScene.add(gMesh);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}
scene.environment = buildSkyEnv(0x9bd8ff, 0x456b42);

// 燈光系統
const hemiLight = new THREE.HemisphereLight(0xd9f2ff, 0x476b44, 0.85);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff4de, 1.9);
sunLight.position.set(10, 16, 10);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 40;
sunLight.shadow.camera.left = -10;
sunLight.shadow.camera.right = 10;
sunLight.shadow.camera.top = 10;
sunLight.shadow.camera.bottom = -10;
sunLight.shadow.bias = -0.0005;
scene.add(sunLight);

// 公園路燈點光源（夜晚亮起）
const streetLampLight = new THREE.PointLight(0xffcf7a, 0.0, 14, 1.5);
streetLampLight.position.set(3.64, 3.3, -1.4);
scene.add(streetLampLight);

// 公園草地延伸地面
const lawnMat = new THREE.MeshStandardMaterial({ color: 0x3b6e38, roughness: 0.92 });
const lawn = new THREE.Mesh(new THREE.CircleGeometry(40, 48), lawnMat);
lawn.rotation.x = -Math.PI / 2;
lawn.position.y = -0.002;
lawn.receiveShadow = true;
scene.add(lawn);

// 載入 Blender Draco GLB
let parkModel = null;
let mixer = null;
let pushBoost = 0;
const metaEl = document.getElementById('model-meta');

function onModelLoaded(gltf) {
  parkModel = gltf.scene;
  parkModel.rotation.y = Math.PI;

  let tris = 0;
  parkModel.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.geometry.index) tris += o.geometry.index.count / 3;
      else if (o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3;
    }
  });

  scene.add(parkModel);

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(parkModel);
    gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
  }

  metaEl.textContent = `GLB 98 KB • ${Math.round(tris).toLocaleString()} Tris`;
}

function loadParkGLB() {
  const loader = new THREE.GLTFLoader();
  const dracoLoader = new THREE.DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/libs/draco/');
  loader.setDRACOLoader(dracoLoader);

  if (window.location.protocol === 'file:' && window.EMBEDDED_PLAYGROUND_GLB_B64) {
    const bin = atob(window.EMBEDDED_PLAYGROUND_GLB_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onModelLoaded, (e) => console.error(e));
  } else {
    loader.load('./playground.glb', onModelLoaded, undefined, () => {
      if (window.EMBEDDED_PLAYGROUND_GLB_B64) {
        const bin = atob(window.EMBEDDED_PLAYGROUND_GLB_B64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loader.parse(bytes.buffer, '', onModelLoaded);
      }
    });
  }
}
loadParkGLB();

// 相機控制與設施鏡頭預設
const camPresets = {
  overview: { yaw: 0.42, pitch: 0.40, radius: isMobileLayout() ? 14.5 : 11.8, target: new THREE.Vector3(0, 1.0, 0) },
  slide:    { yaw: 0.65, pitch: 0.30, radius: isMobileLayout() ? 7.2 : 5.8, target: new THREE.Vector3(1.2, 1.35, 1.2) },
  swing:    { yaw: -0.45, pitch: 0.25, radius: isMobileLayout() ? 7.5 : 6.0, target: new THREE.Vector3(-2.05, 1.3, 1.55) },
  spinner:  { yaw: 0.25, pitch: 0.46, radius: isMobileLayout() ? 6.2 : 4.8, target: new THREE.Vector3(-1.6, 0.55, -1.35) },
};

const camCtrl = {
  yaw: camPresets.overview.yaw,
  pitch: camPresets.overview.pitch,
  radius: camPresets.overview.radius,
  targetYaw: camPresets.overview.yaw,
  targetPitch: camPresets.overview.pitch,
  targetRadius: camPresets.overview.radius,
  lookAt: camPresets.overview.target.clone(),
  targetLookAt: camPresets.overview.target.clone(),
};

const pointers = new Map();
let lastPinchDist = null;
let dragMoved = 0;

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  dragMoved = 0;
});

window.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x;
  const dy = e.clientY - prev.y;
  dragMoved += Math.hypot(dx, dy);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (pointers.size === 1) {
    camCtrl.targetYaw -= dx * 0.007;
    camCtrl.targetPitch = Math.max(0.06, Math.min(1.2, camCtrl.targetPitch + dy * 0.006));
  } else if (pointers.size === 2) {
    const pts = Array.from(pointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist !== null) {
      camCtrl.targetRadius = Math.max(3.2, Math.min(22, camCtrl.targetRadius + (lastPinchDist - dist) * 0.025));
    }
    lastPinchDist = dist;
  }
});

function endPtr(e) {
  if (pointers.size === 1 && dragMoved < 8 && e.target === renderer.domElement) {
    triggerPush();
  }
  pointers.delete(e.pointerId);
  if (pointers.size < 2) lastPinchDist = null;
}
window.addEventListener('pointerup', endPtr);
window.addEventListener('pointercancel', endPtr);

renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  camCtrl.targetRadius = Math.max(3.2, Math.min(22, camCtrl.targetRadius + e.deltaY * 0.008));
}, { passive: false });

// 三段日照時間切換
const timeModes = ['noon', 'sunset', 'night'];
let currentTimeIdx = 0;
const mBtnTime = document.getElementById('m-btn-time');

function applyTime(mode) {
  currentTimeIdx = timeModes.indexOf(mode);
  if (mode === 'noon') {
    scene.background.setHex(0x7cc4f0);
    scene.fog.color.setHex(0x7cc4f0);
    scene.environment = buildSkyEnv(0x9bd8ff, 0x456b42);
    hemiLight.color.setHex(0xd9f2ff);
    hemiLight.intensity = 0.85;
    sunLight.color.setHex(0xfff4de);
    sunLight.intensity = 1.9;
    sunLight.position.set(10, 16, 10);
    streetLampLight.intensity = 0.0;
    mBtnTime.textContent = '☀️ 正午陽光';
  } else if (mode === 'sunset') {
    scene.background.setHex(0xeb8d5d);
    scene.fog.color.setHex(0xd97d54);
    scene.environment = buildSkyEnv(0xffa96b, 0x3b352e);
    hemiLight.color.setHex(0xffc38c);
    hemiLight.intensity = 0.65;
    sunLight.color.setHex(0xff9b42);
    sunLight.intensity = 2.1;
    sunLight.position.set(-16, 4.2, 8);
    streetLampLight.intensity = 0.6;
    mBtnTime.textContent = '🌅 黃金日落';
  } else {
    scene.background.setHex(0x0c1424);
    scene.fog.color.setHex(0x0c1424);
    scene.environment = buildSkyEnv(0x1b2b4a, 0x161c24);
    hemiLight.color.setHex(0x466399);
    hemiLight.intensity = 0.42;
    sunLight.color.setHex(0x7ea6e0);
    sunLight.intensity = 0.35;
    sunLight.position.set(-8, 12, -10);
    streetLampLight.intensity = 3.2;
    mBtnTime.textContent = '🌙 公園夜燈';
  }
  document.querySelectorAll('#time-btns .btn').forEach((b) => b.classList.toggle('active', b.dataset.time === mode));
}

document.getElementById('time-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (b) applyTime(b.dataset.time);
});
mBtnTime.addEventListener('click', () => {
  applyTime(timeModes[(currentTimeIdx + 1) % timeModes.length]);
});

document.getElementById('cam-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  const p = camPresets[b.dataset.cam];
  if (!p) return;
  camCtrl.targetYaw = p.yaw;
  camCtrl.targetPitch = p.pitch;
  camCtrl.targetRadius = p.radius;
  camCtrl.targetLookAt.copy(p.target);
  document.querySelectorAll('#cam-btns .btn').forEach((x) => x.classList.toggle('active', x === b));
});

function triggerPush() {
  pushBoost = 2.4;
}
document.getElementById('btn-push').addEventListener('click', triggerPush);
document.getElementById('m-btn-push').addEventListener('click', triggerPush);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    triggerPush();
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (pushBoost > 0) pushBoost = Math.max(0, pushBoost - dt);
  if (mixer) {
    mixer.update(dt * (1.0 + pushBoost));
  }

  camCtrl.yaw += (camCtrl.targetYaw - camCtrl.yaw) * 0.08;
  camCtrl.pitch += (camCtrl.targetPitch - camCtrl.pitch) * 0.08;
  camCtrl.radius += (camCtrl.targetRadius - camCtrl.radius) * 0.08;
  camCtrl.lookAt.lerp(camCtrl.targetLookAt, 0.08);

  camera.position.set(
    camCtrl.lookAt.x + camCtrl.radius * Math.cos(camCtrl.pitch) * Math.sin(camCtrl.yaw),
    camCtrl.lookAt.y + camCtrl.radius * Math.sin(camCtrl.pitch),
    camCtrl.lookAt.z + camCtrl.radius * Math.cos(camCtrl.pitch) * Math.cos(camCtrl.yaw)
  );
  camera.lookAt(camCtrl.lookAt);

  renderer.render(scene, camera);
}
animate();
