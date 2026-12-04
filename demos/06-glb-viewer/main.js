// ==========================================
// 06 · Blender GLB 模型拖放檢視器（玩法 A / B）
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.05,
  200
);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
container.appendChild(renderer.domElement);

// 燈光設定
scene.add(new THREE.HemisphereLight(0xdceeff, 0x1a2035, 0.9));

const keyLight = new THREE.DirectionalLight(0xffffff, 1.5);
keyLight.position.set(6, 10, 8);
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0x00f5ff, 0.7);
fillLight.position.set(-7, 4, -5);
scene.add(fillLight);

// 參考格線地板
const gridHelper = new THREE.GridHelper(16, 32, 0x00f5ff, 0x1f2b47);
gridHelper.position.y = -1.6;
gridHelper.material.transparent = true;
gridHelper.material.opacity = 0.45;
scene.add(gridHelper);

// 模型掛載根節點
const modelRoot = new THREE.Group();
modelRoot.position.x = window.innerWidth > 820 ? 1.1 : 0;
scene.add(modelRoot);

// GLTFLoader + DracoLoader（支援 Blender Draco 壓縮匯出）
const gltfLoader = new THREE.GLTFLoader();
const dracoLoader = new THREE.DRACOLoader();
dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/libs/draco/');
gltfLoader.setDRACOLoader(dracoLoader);

let currentModel = null;
let mixer = null;
let animPlaying = true;
let wireframeOn = false;
let autoRotate = true;

// UI 元素
const stName = document.getElementById('st-name');
const stTris = document.getElementById('st-tris');
const stMeshes = document.getElementById('st-meshes');
const stAnims = document.getElementById('st-anims');
const budgetBadge = document.getElementById('budget-badge');
const btnAnim = document.getElementById('btn-anim');

// ==========================================
// 統計面數、網格數與影片避坑檢查
// ==========================================
function inspectModel(root, name, animCount) {
  let triangles = 0;
  let meshCount = 0;
  const matSet = new Set();

  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      meshCount++;
      const geo = obj.geometry;
      if (geo.index) {
        triangles += geo.index.count / 3;
      } else if (geo.attributes.position) {
        triangles += geo.attributes.position.count / 3;
      }
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => matSet.add(m));
      } else if (obj.material) {
        matSet.add(obj.material);
      }
    }
  });

  triangles = Math.round(triangles);
  stName.textContent = name;
  stTris.textContent = triangles.toLocaleString();
  stMeshes.textContent = `${meshCount} / ${matSet.size}`;
  stAnims.textContent = `${animCount} 個`;

  budgetBadge.classList.remove('good', 'warn', 'danger');
  if (triangles <= 50000) {
    budgetBadge.classList.add('good');
    budgetBadge.textContent = '✓ 面數健康（≤ 5 萬面，適合手機與網頁流暢運行）';
  } else if (triangles <= 100000) {
    budgetBadge.classList.add('warn');
    budgetBadge.textContent = '⚠ 面數偏高（5～10 萬面，建議搭配 Draco 壓縮）';
  } else {
    budgetBadge.classList.add('danger');
    budgetBadge.textContent = '✕ 超出建議上限（> 10 萬面，建議在 Blender 減面）';
  }
}

function setWireframe(enabled) {
  if (!currentModel) return;
  currentModel.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => (m.wireframe = enabled));
    }
  });
}

// 自動置中並縮放模型到標準大小
function mountModel(obj, name, animations = []) {
  if (currentModel) {
    modelRoot.remove(currentModel);
  }
  if (mixer) {
    mixer.stopAllAction();
    mixer = null;
  }

  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z) || 1;
  const scale = 3.2 / maxDim;

  const wrapper = new THREE.Group();
  obj.position.sub(center);
  obj.scale.multiplyScalar(scale);
  wrapper.add(obj);

  // 讓模型底部剛好落在格線上方
  const scaledBox = new THREE.Box3().setFromObject(wrapper);
  wrapper.position.y = -1.6 - scaledBox.min.y;

  currentModel = wrapper;
  modelRoot.add(currentModel);
  setWireframe(wireframeOn);
  inspectModel(currentModel, name, animations.length);

  if (animations.length > 0) {
    mixer = new THREE.AnimationMixer(obj);
    animations.forEach((clip) => mixer.clipAction(clip).play());
    animPlaying = true;
    btnAnim.classList.remove('hidden');
    btnAnim.classList.add('active');
    btnAnim.textContent = '動畫：播放中';
  } else {
    btnAnim.classList.add('hidden');
  }
}

// ==========================================
// 內建示範 3D 模型（未拖入 GLB 前顯示）
// ==========================================
function loadSampleModel() {
  const sample = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.85,
    roughness: 0.22,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x00f5ff,
    emissive: 0x00d2ff,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0x7b2ff7,
    metalness: 0.75,
    roughness: 0.28,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.35, 0.45, 32), frameMat);
  base.position.y = -1.2;
  sample.add(base);

  const torus = new THREE.Mesh(new THREE.TorusKnotGeometry(0.85, 0.24, 128, 24), accentMat);
  torus.position.y = 0.2;
  sample.add(torus);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.04, 16, 80), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.95;
  sample.add(ring);

  mountModel(sample, '內建示範（TorusKnot 底座）', []);
}

loadSampleModel();

// ==========================================
// 載入本地 .glb / .gltf 檔案
// ==========================================
function handleFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    const buffer = ev.target.result;
    gltfLoader.parse(
      buffer,
      '',
      (gltf) => {
        mountModel(gltf.scene, file.name, gltf.animations || []);
      },
      (err) => {
        alert('載入失敗：請確認檔案為有效的 .glb（單一二進位檔）或內嵌貼圖嘅 .gltf。');
        console.error(err);
      }
    );
  };
  reader.readAsArrayBuffer(file);
}

document.getElementById('file-input').addEventListener('change', (e) => {
  handleFile(e.target.files[0]);
});

const dropOverlay = document.getElementById('drop-overlay');
window.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropOverlay.classList.remove('hidden');
});
window.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null) dropOverlay.classList.add('hidden');
});
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dropOverlay.classList.add('hidden');
  if (e.dataTransfer.files.length > 0) {
    handleFile(e.dataTransfer.files[0]);
  }
});

// ==========================================
// 360° 拖曳旋轉 + 縮放控制
// ==========================================
const orbit = {
  theta: 0.6,
  phi: 1.25,
  radius: 6.8,
  targetTheta: 0.6,
  targetPhi: 1.25,
  targetRadius: 6.8,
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
  orbit.targetPhi = Math.max(0.25, Math.min(Math.PI - 0.25, orbit.targetPhi - (e.clientY - orbit.lastY) * 0.006));
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
});

window.addEventListener('pointerup', () => (orbit.isDragging = false));

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    orbit.targetRadius = Math.max(2.2, Math.min(20, orbit.targetRadius + e.deltaY * 0.005));
  },
  { passive: false }
);

// 工具按鈕
const btnWire = document.getElementById('btn-wireframe');
btnWire.addEventListener('click', () => {
  wireframeOn = !wireframeOn;
  setWireframe(wireframeOn);
  btnWire.classList.toggle('active', wireframeOn);
  btnWire.textContent = wireframeOn ? '線框模式：開' : '線框模式：關';
});

const btnGrid = document.getElementById('btn-grid');
btnGrid.addEventListener('click', () => {
  gridHelper.visible = !gridHelper.visible;
  btnGrid.classList.toggle('active', gridHelper.visible);
  btnGrid.textContent = gridHelper.visible ? '參考格線：開' : '參考格線：關';
});

const btnAuto = document.getElementById('btn-autorotate');
btnAuto.addEventListener('click', () => {
  autoRotate = !autoRotate;
  btnAuto.classList.toggle('active', autoRotate);
  btnAuto.textContent = autoRotate ? '自動旋轉：開' : '自動旋轉：關';
});

document.getElementById('btn-reset-cam').addEventListener('click', () => {
  orbit.targetTheta = 0.6;
  orbit.targetPhi = 1.25;
  orbit.targetRadius = 6.8;
});

btnAnim.addEventListener('click', () => {
  animPlaying = !animPlaying;
  btnAnim.classList.toggle('active', animPlaying);
  btnAnim.textContent = animPlaying ? '動畫：播放中' : '動畫：已暫停';
});

document.getElementById('btn-sample').addEventListener('click', loadSampleModel);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  modelRoot.position.x = window.innerWidth > 820 ? 1.1 : 0;
});

// ==========================================
// 主渲染迴圈
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (autoRotate && !orbit.isDragging) {
    orbit.targetTheta += dt * 0.35;
  }

  const damp = Math.min(dt * 7, 1);
  orbit.theta += (orbit.targetTheta - orbit.theta) * damp;
  orbit.phi += (orbit.targetPhi - orbit.phi) * damp;
  orbit.radius += (orbit.targetRadius - orbit.radius) * damp;

  camera.position.set(
    modelRoot.position.x + orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    orbit.radius * Math.cos(orbit.phi),
    orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta)
  );
  camera.lookAt(modelRoot.position.x, 0, 0);

  if (mixer && animPlaying) {
    mixer.update(dt);
  }

  renderer.render(scene, camera);
}

animate();
