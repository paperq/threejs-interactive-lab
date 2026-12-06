// ==========================================
// 02 · 3D 產品客製化展示台 (Product Configurator)
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  window.innerWidth < window.innerHeight ? 60 : 45,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
container.appendChild(renderer.domElement);

// ==========================================
// 攝影棚燈光系統
// ==========================================
const ambientLight = new THREE.AmbientLight(0xffffff, 0.55);
scene.add(ambientLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.8);
keyLight.position.set(5, 7, 5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);

const fillLight = new THREE.PointLight(0x00f5ff, 1.4, 20);
fillLight.position.set(-5, 2, 4);
scene.add(fillLight);

const rimLight = new THREE.PointLight(0x7b2ff7, 1.8, 20);
rimLight.position.set(0, 4, -5);
scene.add(rimLight);

// ==========================================
// 產品展示台底座
// ==========================================
const stageGroup = new THREE.Group();
stageGroup.position.x = window.innerWidth > 860 ? 1.1 : 0;
scene.add(stageGroup);

const pedestal = new THREE.Mesh(
  new THREE.CylinderGeometry(2.6, 2.9, 0.24, 64),
  new THREE.MeshStandardMaterial({
    color: 0x0f1526,
    metalness: 0.7,
    roughness: 0.3,
  })
);
pedestal.position.y = -2.2;
pedestal.receiveShadow = true;
stageGroup.add(pedestal);

const pedestalRing = new THREE.Mesh(
  new THREE.TorusGeometry(2.62, 0.025, 16, 100),
  new THREE.MeshBasicMaterial({ color: 0x00f5ff })
);
pedestalRing.rotation.x = Math.PI / 2;
pedestalRing.position.y = -2.08;
stageGroup.add(pedestalRing);

// ==========================================
// 程序化 3D 無線耳機模型（可拆解結構）
// ==========================================
const productGroup = new THREE.Group();
productGroup.position.y = 0.1;
stageGroup.add(productGroup);

// 可客製化主材質
const bodyMat = new THREE.MeshStandardMaterial({
  color: new THREE.Color('#1c2230'),
  metalness: 0.78,
  roughness: 0.22,
  emissive: new THREE.Color('#000000'),
  emissiveIntensity: 0,
});

const metalAccentMat = new THREE.MeshStandardMaterial({
  color: 0xd9e2ec,
  metalness: 0.92,
  roughness: 0.16,
});

const cushionMat = new THREE.MeshStandardMaterial({
  color: 0x151822,
  metalness: 0.05,
  roughness: 0.88,
});

const ledMat = new THREE.MeshStandardMaterial({
  color: 0x00f5ff,
  emissive: new THREE.Color(0x00f5ff),
  emissiveIntensity: 1.8,
  roughness: 0.2,
});

const driverMat = new THREE.MeshStandardMaterial({
  color: 0xe6a84c,
  metalness: 0.85,
  roughness: 0.25,
});

// 拆解元件追蹤列表
const parts = [];
function registerPart(obj, explodedOffset) {
  parts.push({
    obj,
    base: obj.position.clone(),
    exploded: obj.position.clone().add(explodedOffset),
  });
}

// 1. 頭樑 (Headband)
const headbandGroup = new THREE.Group();
const headbandArc = new THREE.Mesh(
  new THREE.TorusGeometry(1.55, 0.14, 24, 64, Math.PI * 1.06),
  bodyMat
);
headbandArc.rotation.z = -Math.PI * 0.03;
headbandArc.castShadow = true;
headbandGroup.add(headbandArc);

const headbandPad = new THREE.Mesh(
  new THREE.TorusGeometry(1.42, 0.08, 16, 48, Math.PI * 0.72),
  cushionMat
);
headbandPad.rotation.z = Math.PI * 0.14;
headbandGroup.add(headbandPad);

productGroup.add(headbandGroup);
registerPart(headbandGroup, new THREE.Vector3(0, 0.95, 0));

// 2. 左右耳罩組件工廠函式
function buildEarSide(side) {
  // side: -1 (左) / +1 (右)
  const hinge = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.65, 24),
    metalAccentMat
  );
  hinge.position.set(side * 1.54, -0.25, 0);
  hinge.rotation.z = side * 0.12;
  hinge.castShadow = true;
  productGroup.add(hinge);
  registerPart(hinge, new THREE.Vector3(side * 0.45, 0.25, 0));

  // 外殼 (Shell)
  const shell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.78, 0.42, 48),
    bodyMat
  );
  shell.rotation.z = (Math.PI / 2) * side;
  shell.position.set(side * 1.48, -0.78, 0);
  shell.castShadow = true;
  productGroup.add(shell);
  registerPart(shell, new THREE.Vector3(side * 1.35, -0.1, 0));

  // LED 發光環
  const ledRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.035, 16, 64),
    ledMat
  );
  ledRing.rotation.y = Math.PI / 2;
  ledRing.position.set(side * 1.7, -0.78, 0);
  productGroup.add(ledRing);
  registerPart(ledRing, new THREE.Vector3(side * 1.85, -0.1, 0));

  // 內部發聲單體 (Driver)
  const driver = new THREE.Mesh(
    new THREE.CylinderGeometry(0.45, 0.35, 0.16, 32),
    driverMat
  );
  driver.rotation.z = (Math.PI / 2) * side;
  driver.position.set(side * 1.24, -0.78, 0);
  productGroup.add(driver);
  registerPart(driver, new THREE.Vector3(side * 0.6, -0.1, 0));

  // 記憶海綿耳墊 (Cushion)
  const cushion = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.22, 24, 48),
    cushionMat
  );
  cushion.rotation.y = Math.PI / 2;
  cushion.position.set(side * 1.12, -0.78, 0);
  cushion.castShadow = true;
  productGroup.add(cushion);
  registerPart(cushion, new THREE.Vector3(side * 0.05, -0.1, 0));
}

buildEarSide(-1);
buildEarSide(1);

// ==========================================
// 360° 拖曳旋轉 + 縮放控制
// ==========================================
const orbit = {
  theta: 0.45,
  phi: 1.32,
  radius: 7.4,
  targetTheta: 0.45,
  targetPhi: 1.32,
  targetRadius: 7.4,
  isDragging: false,
  lastX: 0,
  lastY: 0,
};

renderer.domElement.addEventListener('pointerdown', (e) => {
  orbit.isDragging = true;
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (!orbit.isDragging) return;
  orbit.targetTheta -= (e.clientX - orbit.lastX) * 0.007;
  orbit.targetPhi = Math.max(0.45, Math.min(Math.PI * 0.72, orbit.targetPhi - (e.clientY - orbit.lastY) * 0.006));
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
});

window.addEventListener('pointerup', () => (orbit.isDragging = false));

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    orbit.targetRadius = Math.max(4.5, Math.min(12, orbit.targetRadius + e.deltaY * 0.005));
  },
  { passive: false }
);

// ==========================================
// UI 互動邏輯
// ==========================================
let isExploded = false;
let autoRotate = true;
let targetColor = new THREE.Color('#1c2230');

document.getElementById('color-swatches').addEventListener('click', (e) => {
  const btn = e.target.closest('.swatch');
  if (!btn) return;
  document.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active'));
  btn.classList.add('active');
  targetColor.set(btn.dataset.color);
});

document.getElementById('material-btns').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  document.querySelectorAll('#material-btns .pill').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');

  const mode = btn.dataset.mat;
  if (mode === 'metallic') {
    bodyMat.metalness = 0.8;
    bodyMat.roughness = 0.2;
    bodyMat.emissiveIntensity = 0;
  } else if (mode === 'matte') {
    bodyMat.metalness = 0.1;
    bodyMat.roughness = 0.78;
    bodyMat.emissiveIntensity = 0;
  } else if (mode === 'neon') {
    bodyMat.metalness = 0.35;
    bodyMat.roughness = 0.25;
    bodyMat.emissive.copy(targetColor);
    bodyMat.emissiveIntensity = 0.55;
  }
});

document.getElementById('light-btns').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  document.querySelectorAll('#light-btns .pill').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');

  const preset = btn.dataset.light;
  if (preset === 'studio') {
    keyLight.color.set(0xffffff);
    keyLight.intensity = 1.8;
    fillLight.color.set(0x00f5ff);
    rimLight.color.set(0x7b2ff7);
    ledMat.color.set(0x00f5ff);
    ledMat.emissive.set(0x00f5ff);
    pedestalRing.material.color.set(0x00f5ff);
  } else if (preset === 'cyber') {
    keyLight.color.set(0x74b9ff);
    keyLight.intensity = 1.2;
    fillLight.color.set(0xff00aa);
    rimLight.color.set(0x00f5ff);
    ledMat.color.set(0xff00aa);
    ledMat.emissive.set(0xff00aa);
    pedestalRing.material.color.set(0xff00aa);
  } else if (preset === 'sunset') {
    keyLight.color.set(0xffb36b);
    keyLight.intensity = 2.0;
    fillLight.color.set(0xff5e62);
    rimLight.color.set(0xffd93d);
    ledMat.color.set(0xffb347);
    ledMat.emissive.set(0xffb347);
    pedestalRing.material.color.set(0xffb347);
  }
});

const btnExplode = document.getElementById('btn-explode');
btnExplode.addEventListener('click', () => {
  isExploded = !isExploded;
  btnExplode.textContent = isExploded ? '收合產品 (Assemble)' : '開啟拆解視圖 (Explode)';
});

const btnAuto = document.getElementById('btn-autorotate');
btnAuto.addEventListener('click', () => {
  autoRotate = !autoRotate;
  btnAuto.textContent = autoRotate ? '自動旋轉：開' : '自動旋轉：關';
});

window.addEventListener('resize', () => {
  camera.fov = window.innerWidth < window.innerHeight ? 60 : 45;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  stageGroup.position.x = window.innerWidth > 860 ? 1.1 : 0;
});

// ==========================================
// 主動畫迴圈
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (autoRotate && !orbit.isDragging) {
    orbit.targetTheta += dt * 0.35;
  }

  const damp = Math.min(dt * 7, 1);
  orbit.theta += (orbit.targetTheta - orbit.theta) * damp;
  orbit.phi += (orbit.targetPhi - orbit.phi) * damp;
  orbit.radius += (orbit.targetRadius - orbit.radius) * damp;

  camera.position.set(
    stageGroup.position.x + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    orbit.radius * Math.cos(orbit.phi) - 0.3,
    orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta)
  );
  camera.lookAt(stageGroup.position.x, -0.35, 0);

  // 產品微幅懸浮
  productGroup.position.y = 0.1 + Math.sin(t * 2) * 0.08;

  // 顏色平滑過渡
  bodyMat.color.lerp(targetColor, dt * 6);
  if (bodyMat.emissiveIntensity > 0) {
    bodyMat.emissive.lerp(targetColor, dt * 6);
  }

  // 拆解動畫平滑插值
  for (const p of parts) {
    p.obj.position.lerp(isExploded ? p.exploded : p.base, dt * 6);
  }

  renderer.render(scene, camera);
}

animate();
