// ==========================================
// 10 · 深海互動游動鯊魚 (Blender 7 節骨架動畫 GLB + 魚群生態)
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x041e32, 0.032);

function isMobileLayout() {
  return (
    window.innerWidth <= 960 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
}

const camera = new THREE.PerspectiveCamera(
  isMobileLayout() ? 58 : 48,
  window.innerWidth / window.innerHeight,
  0.1,
  140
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
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

// ==========================================
// 1. 深海燈光 + 陽光光柱 (God Rays) + 海床
// ==========================================
scene.add(new THREE.HemisphereLight(0x63d8ff, 0x051a2e, 1.0));

const sunLight = new THREE.DirectionalLight(0xa8f0ff, 2.0);
sunLight.position.set(8, 22, 6);
scene.add(sunLight);

const underBounce = new THREE.DirectionalLight(0x00a8c8, 0.7);
underBounce.position.set(-6, -10, -4);
scene.add(underBounce);

// 沙質起伏海床
const floorGeo = new THREE.PlaneGeometry(80, 80, 48, 48);
floorGeo.rotateX(-Math.PI / 2);
const fPos = floorGeo.attributes.position;
for (let i = 0; i < fPos.count; i++) {
  const x = fPos.getX(i);
  const z = fPos.getZ(i);
  fPos.setY(i, Math.sin(x * 0.25) * 0.45 + Math.cos(z * 0.28) * 0.45);
}
floorGeo.computeVertexNormals();
const seabed = new THREE.Mesh(
  floorGeo,
  new THREE.MeshStandardMaterial({
    color: 0x09344c,
    roughness: 0.9,
    metalness: 0.05,
  })
);
seabed.position.y = -6.0;
scene.add(seabed);

// 水下丁達爾光柱 (God Rays)
const rayGroup = new THREE.Group();
scene.add(rayGroup);
const rayMat = new THREE.MeshBasicMaterial({
  color: 0x4de8ff,
  transparent: true,
  opacity: 0.055,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.DoubleSide,
});
for (let i = 0; i < 9; i++) {
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 2.4, 24, 12, 1, true), rayMat);
  cone.position.set((i - 4) * 3.4, 5, (i % 3 - 1) * 4.5 - 2);
  cone.rotation.z = -0.22;
  cone.rotation.x = 0.1;
  rayGroup.add(cone);
}

// 上升氣泡 & 浮游微粒
const bubbleCount = 260;
const bubblePos = new Float32Array(bubbleCount * 3);
const bubbleSpeed = new Float32Array(bubbleCount);
for (let i = 0; i < bubbleCount; i++) {
  bubblePos[i * 3] = (Math.random() - 0.5) * 36;
  bubblePos[i * 3 + 1] = -6 + Math.random() * 18;
  bubblePos[i * 3 + 2] = (Math.random() - 0.5) * 36;
  bubbleSpeed[i] = 0.35 + Math.random() * 0.9;
}
const bubbleGeo = new THREE.BufferGeometry();
bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
const bubbles = new THREE.Points(
  bubbleGeo,
  new THREE.PointsMaterial({
    color: 0xbef6ff,
    size: 0.11,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
scene.add(bubbles);

// ==========================================
// 2. 180 條 InstancedMesh 銀色魚群（見到鯊魚會自動閃避！）
// ==========================================
const FISH_COUNT = 180;
const fishGeo = new THREE.ConeGeometry(0.08, 0.42, 5);
fishGeo.rotateX(Math.PI / 2); // 讓魚頭朝 +Z
const fishMat = new THREE.MeshStandardMaterial({
  color: 0x9beeff,
  emissive: 0x0a4a66,
  metalness: 0.85,
  roughness: 0.2,
});
const fishSchool = new THREE.InstancedMesh(fishGeo, fishMat, FISH_COUNT);
scene.add(fishSchool);

const fishData = [];
for (let i = 0; i < FISH_COUNT; i++) {
  const angle = Math.random() * Math.PI * 2;
  const r = 4.5 + Math.random() * 9.5;
  fishData.push({
    pos: new THREE.Vector3(Math.cos(angle) * r, (Math.random() - 0.5) * 5.5, Math.sin(angle) * r),
    vel: new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(1.6 + Math.random()),
    orbitR: r,
    phase: Math.random() * Math.PI * 2,
  });
}
const fishDummy = new THREE.Object3D();

// 互動目標光環（追隨模式時顯示）
const targetRing = new THREE.Mesh(
  new THREE.RingGeometry(0.32, 0.44, 32),
  new THREE.MeshBasicMaterial({
    color: 0x22e3ff,
    transparent: true,
    opacity: 0.65,
    side: THREE.DoubleSide,
  })
);
targetRing.rotation.x = -Math.PI / 2;
targetRing.visible = false;
scene.add(targetRing);

// ==========================================
// 3. 載入 Blender 骨架綁定大白鯊 (great-white-shark.glb)
// ==========================================
const sharkRig = new THREE.Group(); // 外層控制移動與轉向（+Z 為前進方向）
scene.add(sharkRig);

let sharkModel = null;
let mixer = null;
let skeletonHelper = null;
const metaEl = document.getElementById('model-meta');

function onSharkLoaded(gltf) {
  sharkModel = gltf.scene;
  // Blender 中鯊魚頭朝 +Y，匯出 glTF (Y-up) 後頭朝 -Z，繞 Y 轉 180° 令頭朝 +Z 配合 lookAt
  sharkModel.rotation.y = Math.PI;
  sharkModel.scale.setScalar(0.95);

  let tris = 0;
  let boneCount = 0;
  sharkModel.traverse((o) => {
    if (o.isBone) boneCount++;
    if (o.isMesh) {
      if (o.geometry.index) tris += o.geometry.index.count / 3;
      else if (o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3;
    }
  });

  sharkRig.add(sharkModel);

  // 建立骨骼透視輔助線 (預設關閉，按掣顯示 7 節脊椎骨擺動)
  skeletonHelper = new THREE.SkeletonHelper(sharkModel);
  skeletonHelper.visible = false;
  scene.add(skeletonHelper);

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(sharkModel);
    gltf.animations.forEach((clip) => {
      mixer.clipAction(clip).play();
    });
  }

  metaEl.textContent = `GLB 198 KB • ${Math.round(tris).toLocaleString()} Tris • ${boneCount} Bones`;
}

function loadSharkGLB() {
  const loader = new THREE.GLTFLoader();
  if (window.location.protocol === 'file:' && window.EMBEDDED_SHARK_GLB_B64) {
    const bin = atob(window.EMBEDDED_SHARK_GLB_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onSharkLoaded, (e) => console.error(e));
  } else {
    loader.load('./great-white-shark.glb', onSharkLoaded, undefined, () => {
      if (window.EMBEDDED_SHARK_GLB_B64) {
        const bin = atob(window.EMBEDDED_SHARK_GLB_B64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loader.parse(bytes.buffer, '', onSharkLoaded);
      }
    });
  }
}
loadSharkGLB();

// ==========================================
// 4. 鯊魚 AI 導航、互動追隨與衝刺
// ==========================================
let swimMode = 'follow'; // 'follow' | 'cruise'
let camMode = 'orbit';   // 'orbit' | 'chase'
let boostTimer = 0;
let wireframeOn = false;

const sharkPos = new THREE.Vector3(0, 0, 0);
const sharkDir = new THREE.Vector3(0, 0, 1);
const desiredTarget = new THREE.Vector3(3, 0.2, 2);

const raycaster = new THREE.Raycaster();
const swimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPt = new THREE.Vector3();

function updatePointerTarget(clientX, clientY) {
  if (swimMode !== 'follow') return;
  const ndc = new THREE.Vector2(
    (clientX / window.innerWidth) * 2 - 1,
    -(clientY / window.innerHeight) * 2 + 1
  );
  raycaster.setFromCamera(ndc, camera);
  if (raycaster.ray.intersectPlane(swimPlane, hitPt)) {
    hitPt.x = THREE.MathUtils.clamp(hitPt.x, -13, 13);
    hitPt.z = THREE.MathUtils.clamp(hitPt.z, -13, 13);
    hitPt.y = Math.sin(performance.now() * 0.001) * 0.8;
    desiredTarget.copy(hitPt);
    targetRing.position.set(hitPt.x, -0.3, hitPt.z);
    targetRing.visible = true;
  }
}

function triggerBoost() {
  boostTimer = 1.8;
}

// ==========================================
// 5. 相機 360° 旋轉 + 雙指縮放 + UI 控制
// ==========================================
const camCtrl = {
  theta: 0.65,
  phi: 1.18,
  radius: isMobileLayout() ? 13.5 : 10.5,
  targetTheta: 0.65,
  targetPhi: 1.18,
  targetRadius: isMobileLayout() ? 13.5 : 10.5,
};

const pointers = new Map();
let lastPinchDist = null;
let dragMoved = 0;

const panel = document.getElementById('control-panel');
const mobileBar = document.getElementById('mobile-bar');

function openSheet() {
  panel.classList.add('sheet-open');
  mobileBar.classList.add('hidden');
}
function closeSheet() {
  panel.classList.remove('sheet-open');
  mobileBar.classList.remove('hidden');
}
document.getElementById('m-btn-sheet').addEventListener('click', openSheet);
document.getElementById('btn-close-sheet').addEventListener('click', closeSheet);

renderer.domElement.addEventListener('pointerdown', (e) => {
  dragMoved = 0;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (isMobileLayout() && panel.classList.contains('sheet-open')) {
    closeSheet();
  }
});

window.addEventListener('pointermove', (e) => {
  if (pointers.size === 0 && !isMobileLayout()) {
    // 電腦版移動滑鼠直接引導鯊魚游動
    updatePointerTarget(e.clientX, e.clientY);
    return;
  }
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const curr = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, curr);

  if (pointers.size === 1) {
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    dragMoved += Math.hypot(dx, dy);
    if (camMode === 'orbit') {
      camCtrl.targetTheta -= dx * 0.0065;
      camCtrl.targetPhi = Math.max(0.32, Math.min(1.48, camCtrl.targetPhi - dy * 0.0055));
    }
  } else if (pointers.size === 2) {
    const pts = Array.from(pointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist !== null) {
      camCtrl.targetRadius = Math.max(5.5, Math.min(24, camCtrl.targetRadius + (lastPinchDist - dist) * 0.03));
    }
    lastPinchDist = dist;
  }
});

function onPtrEnd(e) {
  // 手機／電腦短按點擊水面設定鯊魚目標點
  if (pointers.size === 1 && dragMoved < 8 && e.target === renderer.domElement) {
    updatePointerTarget(e.clientX, e.clientY);
  }
  pointers.delete(e.pointerId);
  if (pointers.size < 2) lastPinchDist = null;
}
window.addEventListener('pointerup', onPtrEnd);
window.addEventListener('pointercancel', onPtrEnd);

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camCtrl.targetRadius = Math.max(5.5, Math.min(24, camCtrl.targetRadius + e.deltaY * 0.009));
  },
  { passive: false }
);

// UI 按鈕事件
const mBtnMode = document.getElementById('m-btn-mode');
function setSwimMode(mode) {
  swimMode = mode;
  document.querySelectorAll('#mode-btns .btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
  mBtnMode.textContent = mode === 'follow' ? '🎯 追隨模式' : '🌊 巡航模式';
  if (mode === 'cruise') targetRing.visible = false;
}

document.getElementById('mode-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (b) setSwimMode(b.dataset.mode);
});
mBtnMode.addEventListener('click', () => {
  setSwimMode(swimMode === 'follow' ? 'cruise' : 'follow');
});

document.getElementById('cam-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  camMode = b.dataset.cam;
  document.querySelectorAll('#cam-btns .btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
});

document.getElementById('btn-boost').addEventListener('click', triggerBoost);
document.getElementById('m-btn-boost').addEventListener('click', triggerBoost);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') {
    e.preventDefault();
    triggerBoost();
  }
});

const btnSkel = document.getElementById('btn-skeleton');
btnSkel.addEventListener('click', () => {
  if (!skeletonHelper) return;
  skeletonHelper.visible = !skeletonHelper.visible;
  btnSkel.classList.toggle('active', skeletonHelper.visible);
  btnSkel.textContent = skeletonHelper.visible ? '🦴 顯示 7 節骨骼：開' : '🦴 顯示 7 節骨骼：關';
});

const btnWire = document.getElementById('btn-wire');
btnWire.addEventListener('click', () => {
  wireframeOn = !wireframeOn;
  btnWire.classList.toggle('active', wireframeOn);
  btnWire.textContent = wireframeOn ? '線框：開' : '線框：關';
  if (sharkModel) {
    sharkModel.traverse((o) => {
      if (o.isMesh && o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach((m) => (m.wireframe = wireframeOn));
      }
    });
  }
});

window.addEventListener('resize', () => {
  camera.fov = isMobileLayout() ? 58 : 48;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (!isMobileLayout()) closeSheet();
});

// ==========================================
// 6. 主動畫迴圈（骨骼游動 + 鯊魚導航 + 魚群閃避）
// ==========================================
const clock = new THREE.Clock();
const toTarget = new THREE.Vector3();
const chaseCamPos = new THREE.Vector3();
const lookTarget = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
  const boostMult = boostTimer > 0 ? 2.3 : 1.0;

  // 1. 更新目標點（巡航模式走 8 字曲線）
  if (swimMode === 'cruise') {
    desiredTarget.set(
      Math.sin(t * 0.42) * 8.5,
      Math.sin(t * 0.7) * 1.1,
      Math.sin(t * 0.84) * 5.5
    );
  }

  // 2. 鯊魚平滑轉向與游動
  toTarget.subVectors(desiredTarget, sharkPos);
  const distToTarget = toTarget.length();
  const baseSpeed = swimMode === 'cruise' ? 3.2 : Math.min(4.2, 1.4 + distToTarget * 0.55);
  const moveSpeed = baseSpeed * boostMult;

  if (distToTarget > 0.25) {
    toTarget.normalize();
    sharkDir.lerp(toTarget, Math.min(dt * (2.6 * boostMult), 1)).normalize();
  }

  sharkPos.addScaledVector(sharkDir, moveSpeed * dt);
  sharkRig.position.copy(sharkPos);

  // 讓鯊魚平滑朝向前進方向並帶點轉彎側傾 (Banking)
  lookTarget.copy(sharkPos).add(sharkDir);
  sharkRig.lookAt(lookTarget);

  // 3. 驅動 Blender 骨架游動動畫（速度越快擺尾越快！）
  if (mixer) {
    const animSpeed = 0.85 + moveSpeed * 0.28;
    mixer.update(dt * animSpeed);
  }

  // 目標光環呼吸動畫
  if (targetRing.visible) {
    const s = 1 + Math.sin(t * 5) * 0.16;
    targetRing.scale.setScalar(s);
  }

  // 4. 更新 180 條銀色魚群（遇見鯊魚自動閃避散開！）
  for (let i = 0; i < FISH_COUNT; i++) {
    const f = fishData[i];
    // 繞中心緩慢環游
    const tangentX = -f.pos.z;
    const tangentZ = f.pos.x;
    const len = Math.hypot(tangentX, tangentZ) || 1;
    f.vel.x += (tangentX / len) * dt * 1.4;
    f.vel.z += (tangentZ / len) * dt * 1.4;
    f.vel.y += Math.sin(t * 2 + f.phase) * dt * 0.4;

    // 避開鯊魚！
    const dx = f.pos.x - sharkPos.x;
    const dy = f.pos.y - sharkPos.y;
    const dz = f.pos.z - sharkPos.z;
    const dShark = Math.hypot(dx, dy, dz);
    if (dShark < 4.2 && dShark > 0.01) {
      const repel = ((4.2 - dShark) / 4.2) * 14.0 * dt;
      f.vel.x += (dx / dShark) * repel;
      f.vel.y += (dy / dShark) * repel * 0.6;
      f.vel.z += (dz / dShark) * repel;
    }

    // 限制游動範圍與速度
    const curR = Math.hypot(f.pos.x, f.pos.z);
    if (curR > 16) {
      f.vel.x -= (f.pos.x / curR) * dt * 3;
      f.vel.z -= (f.pos.z / curR) * dt * 3;
    }
    f.pos.y = THREE.MathUtils.clamp(f.pos.y, -4.5, 4.5);

    const spd = f.vel.length();
    const maxSpd = dShark < 4.2 ? 6.5 : 2.6;
    if (spd > maxSpd) f.vel.multiplyScalar(maxSpd / spd);

    f.pos.addScaledVector(f.vel, dt);
    fishDummy.position.copy(f.pos);
    fishDummy.lookAt(f.pos.x + f.vel.x, f.pos.y + f.vel.y, f.pos.z + f.vel.z);
    fishDummy.updateMatrix();
    fishSchool.setMatrixAt(i, fishDummy.matrix);
  }
  fishSchool.instanceMatrix.needsUpdate = true;

  // 5. 氣泡上升
  const bArr = bubbleGeo.attributes.position.array;
  for (let i = 0; i < bubbleCount; i++) {
    bArr[i * 3 + 1] += bubbleSpeed[i] * dt;
    if (bArr[i * 3 + 1] > 12) bArr[i * 3 + 1] = -6;
  }
  bubbleGeo.attributes.position.needsUpdate = true;

  // 6. 更新相機（自由 360° 旋轉 vs 電影跟拍）
  const damp = Math.min(dt * 6, 1);
  if (camMode === 'orbit') {
    camCtrl.theta += (camCtrl.targetTheta - camCtrl.theta) * damp;
    camCtrl.phi += (camCtrl.targetPhi - camCtrl.phi) * damp;
    camCtrl.radius += (camCtrl.targetRadius - camCtrl.radius) * damp;

    camera.position.set(
      sharkPos.x + camCtrl.radius * Math.sin(camCtrl.phi) * Math.sin(camCtrl.theta),
      sharkPos.y + camCtrl.radius * Math.cos(camCtrl.phi),
      sharkPos.z + camCtrl.radius * Math.sin(camCtrl.phi) * Math.cos(camCtrl.theta)
    );
    camera.lookAt(sharkPos);
  } else {
    // 電影跟拍（緊跟在鯊魚斜後方）
    chaseCamPos.copy(sharkPos).addScaledVector(sharkDir, -7.2);
    chaseCamPos.y += 2.2;
    camera.position.lerp(chaseCamPos, Math.min(dt * 3.2, 1));
    camera.lookAt(sharkPos.x + sharkDir.x * 2, sharkPos.y, sharkPos.z + sharkDir.z * 2);
  }

  renderer.render(scene, camera);
}

animate();
