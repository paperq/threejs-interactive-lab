// ==========================================
// 11 · 大熊嘅暖笠笠山洞屋企 (Blender 卡通 3D)
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111528);
scene.fog = new THREE.FogExp2(0x111528, 0.022);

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
  120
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

// 燈光系統（日／夜氣氛可切換）
const hemiLight = new THREE.HemisphereLight(0x8bb4ff, 0x3a281e, 0.55);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xffe1b0, 1.0);
sunLight.position.set(4.5, 8.0, 7.5);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 25;
sunLight.shadow.camera.left = -6;
sunLight.shadow.camera.right = 6;
sunLight.shadow.camera.top = 6;
sunLight.shadow.camera.bottom = -6;
scene.add(sunLight);

// 營火暖光（閃爍）
const fireLight = new THREE.PointLight(0xff7b29, 2.4, 9.5, 1.6);
fireLight.position.set(0.85, 0.65, 0.55);
scene.add(fireLight);

// 洞口吊燈暖光
const lanternLight = new THREE.PointLight(0xffcf6e, 1.1, 6.5, 1.6);
lanternLight.position.set(1.95, 1.66, 0.15);
scene.add(lanternLight);

// 戶外草地底座（延伸至山洞外）
const groundMat = new THREE.MeshStandardMaterial({ color: 0x2c4a34, roughness: 0.92 });
const ground = new THREE.Mesh(new THREE.CircleGeometry(28, 48), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.32;
ground.receiveShadow = true;
scene.add(ground);

// 夜晚星空 & 營火飄升火星粒子
const starCount = 180;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  const th = Math.random() * Math.PI * 2;
  const r = 14 + Math.random() * 18;
  starPos[i * 3] = Math.cos(th) * r;
  starPos[i * 3 + 1] = 3.5 + Math.random() * 14;
  starPos[i * 3 + 2] = Math.sin(th) * r;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const starMat = new THREE.PointsMaterial({ color: 0xfff1c9, size: 0.14, transparent: true, opacity: 0.85 });
const stars = new THREE.Points(starGeo, starMat);
scene.add(stars);

const sparkCount = 26;
const sparkPos = new Float32Array(sparkCount * 3);
const sparkData = [];
for (let i = 0; i < sparkCount; i++) {
  sparkData.push({
    phase: Math.random() * Math.PI * 2,
    speed: 0.5 + Math.random() * 0.7,
    rad: 0.06 + Math.random() * 0.22,
    y: Math.random() * 1.6,
  });
}
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
const sparkMat = new THREE.PointsMaterial({
  color: 0xffb347,
  size: 0.07,
  transparent: true,
  opacity: 0.9,
  blending: THREE.AdditiveBlending,
});
const sparks = new THREE.Points(sparkGeo, sparkMat);
scene.add(sparks);

// 載入 Blender Draco GLB
let caveModel = null;
let mixer = null;
let cheerTimer = 0;
const metaEl = document.getElementById('model-meta');

function onModelLoaded(gltf) {
  caveModel = gltf.scene;
  // Blender +Y 轉為 Three.js -Z；旋轉 180 度令山洞開口朝向 +Z 攝影機
  caveModel.rotation.y = Math.PI;
  // 調整營火光源位置對齊旋轉後模型 (cf_x=0.85, cf_y=0.55 -> x=-0.85, z=-0.55)
  fireLight.position.set(-0.85, 0.62, -0.55);
  lanternLight.position.set(-1.95, 1.66, -0.15);

  let tris = 0;
  caveModel.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      if (o.geometry.index) tris += o.geometry.index.count / 3;
      else if (o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3;
    }
  });

  scene.add(caveModel);

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(caveModel);
    gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
  }

  metaEl.textContent = `GLB 170 KB • ${Math.round(tris).toLocaleString()} Tris`;
}

function loadCaveGLB() {
  const loader = new THREE.GLTFLoader();
  const dracoLoader = new THREE.DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/libs/draco/');
  loader.setDRACOLoader(dracoLoader);

  if (window.location.protocol === 'file:' && window.EMBEDDED_BEAR_CAVE_GLB_B64) {
    const bin = atob(window.EMBEDDED_BEAR_CAVE_GLB_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onModelLoaded, (e) => console.error(e));
  } else {
    loader.load('./bear-cave.glb', onModelLoaded, undefined, () => {
      if (window.EMBEDDED_BEAR_CAVE_GLB_B64) {
        const bin = atob(window.EMBEDDED_BEAR_CAVE_GLB_B64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loader.parse(bytes.buffer, '', onModelLoaded);
      }
    });
  }
}
loadCaveGLB();

// 相機軌道控制
const camPresets = {
  overview: { yaw: 0.35, pitch: 0.34, radius: isMobileLayout() ? 10.2 : 8.2, target: new THREE.Vector3(0, 0.95, 0.2) },
  bear:     { yaw: 0.12, pitch: 0.18, radius: isMobileLayout() ? 4.6 : 3.8, target: new THREE.Vector3(-0.05, 1.35, 0.85) },
  fire:     { yaw: -0.45, pitch: 0.36, radius: isMobileLayout() ? 5.2 : 4.2, target: new THREE.Vector3(-0.95, 0.55, 0.15) },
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
    camCtrl.targetPitch = Math.max(0.05, Math.min(1.15, camCtrl.targetPitch + dy * 0.006));
  } else if (pointers.size === 2) {
    const pts = Array.from(pointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist !== null) {
      camCtrl.targetRadius = Math.max(2.6, Math.min(16, camCtrl.targetRadius + (lastPinchDist - dist) * 0.02));
    }
    lastPinchDist = dist;
  }
});

function endPtr(e) {
  if (pointers.size === 1 && dragMoved < 8 && e.target === renderer.domElement) {
    triggerCheer();
  }
  pointers.delete(e.pointerId);
  if (pointers.size < 2) lastPinchDist = null;
}
window.addEventListener('pointerup', endPtr);
window.addEventListener('pointercancel', endPtr);

renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  camCtrl.targetRadius = Math.max(2.6, Math.min(16, camCtrl.targetRadius + e.deltaY * 0.007));
}, { passive: false });

// 氣氛日夜切換
let mood = 'night';
const mBtnMood = document.getElementById('m-btn-mood');

function applyMood(next) {
  mood = next;
  const isNight = mood === 'night';
  scene.background.setHex(isNight ? 0x111528 : 0x8bc9eb);
  scene.fog.color.setHex(isNight ? 0x111528 : 0x8bc9eb);
  hemiLight.color.setHex(isNight ? 0x8bb4ff : 0xdff4ff);
  hemiLight.intensity = isNight ? 0.55 : 0.95;
  sunLight.color.setHex(isNight ? 0xffe1b0 : 0xfff0c7);
  sunLight.intensity = isNight ? 0.95 : 1.75;
  lanternLight.intensity = isNight ? 1.15 : 0.35;
  stars.visible = isNight;
  groundMat.color.setHex(isNight ? 0x2c4a34 : 0x4b874e);

  document.querySelectorAll('#mood-btns .btn').forEach((b) => b.classList.toggle('active', b.dataset.mood === mood));
  mBtnMood.textContent = isNight ? '🔥 夜晚營火' : '☀️ 晨光洞口';
}

document.getElementById('mood-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (b) applyMood(b.dataset.mood);
});
mBtnMood.addEventListener('click', () => applyMood(mood === 'night' ? 'day' : 'night'));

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

function triggerCheer() {
  cheerTimer = 1.6;
}
document.getElementById('btn-cheer').addEventListener('click', triggerCheer);
document.getElementById('m-btn-cheer').addEventListener('click', triggerCheer);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    triggerCheer();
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
  const t = clock.elapsedTime;

  if (cheerTimer > 0) cheerTimer = Math.max(0, cheerTimer - dt);

  if (mixer) {
    mixer.update(dt * (cheerTimer > 0 ? 2.6 : 1.0));
  }

  // 營火閃爍
  const flicker = 1.0 + Math.sin(t * 9.5) * 0.14 + Math.cos(t * 15.0) * 0.08;
  fireLight.intensity = (mood === 'night' ? 2.4 : 1.1) * flicker;

  // 火星粒子飄升
  const posArr = sparkGeo.attributes.position.array;
  for (let i = 0; i < sparkCount; i++) {
    const s = sparkData[i];
    s.y += dt * s.speed;
    if (s.y > 1.8) s.y = 0;
    const wobble = Math.sin(t * 3.0 + s.phase) * s.rad;
    posArr[i * 3] = -0.85 + wobble;
    posArr[i * 3 + 1] = 0.25 + s.y;
    posArr[i * 3 + 2] = -0.55 + Math.cos(t * 2.5 + s.phase) * s.rad;
  }
  sparkGeo.attributes.position.needsUpdate = true;

  // 相機平滑插值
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
