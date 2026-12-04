// ==========================================
// 04 · InstancedMesh 效能實戰（影片避坑重點）
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x050811, 0.022);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  150
);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// 燈光
scene.add(new THREE.AmbientLight(0xffffff, 0.45));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
dirLight.position.set(12, 20, 14);
scene.add(dirLight);

const cyanLight = new THREE.PointLight(0x00f5ff, 2.2, 45);
cyanLight.position.set(-12, 8, 8);
scene.add(cyanLight);

const purpleLight = new THREE.PointLight(0x7b2ff7, 2.2, 45);
purpleLight.position.set(12, 6, -10);
scene.add(purpleLight);

// ==========================================
// InstancedMesh 建立與重建
// ==========================================
let gridSize = 64; // 64 x 64 = 4,096
let pattern = 'ripple';
let instancedMesh = null;

const boxGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
const boxMat = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  metalness: 0.45,
  roughness: 0.25,
});

const dummy = new THREE.Object3D();
const tmpColor = new THREE.Color();

const mCount = document.getElementById('m-count');
const mTris = document.getElementById('m-tris');
const mCalls = document.getElementById('m-calls');
const mFps = document.getElementById('m-fps');

function buildInstancedGrid(n) {
  if (instancedMesh) {
    scene.remove(instancedMesh);
    instancedMesh.dispose();
  }
  gridSize = n;
  const total = n * n;
  instancedMesh = new THREE.InstancedMesh(boxGeo, boxMat, total);
  instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  // 初始化每個實例的顏色
  for (let i = 0; i < total; i++) {
    tmpColor.setHSL(0.52 + (i / total) * 0.28, 0.9, 0.58);
    instancedMesh.setColorAt(i, tmpColor);
  }
  instancedMesh.instanceColor.needsUpdate = true;
  scene.add(instancedMesh);

  mCount.textContent = total.toLocaleString();
  mTris.textContent = (total * 12).toLocaleString();
}

buildInstancedGrid(64);

// ==========================================
// 360° 拖曳旋轉 + 縮放
// ==========================================
const orbit = {
  theta: 0.72,
  phi: 1.02,
  radius: 24,
  targetTheta: 0.72,
  targetPhi: 1.02,
  targetRadius: 24,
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
  orbit.targetTheta -= (e.clientX - orbit.lastX) * 0.006;
  orbit.targetPhi = Math.max(0.28, Math.min(1.45, orbit.targetPhi - (e.clientY - orbit.lastY) * 0.005));
  orbit.lastX = e.clientX;
  orbit.lastY = e.clientY;
});

window.addEventListener('pointerup', () => (orbit.isDragging = false));

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    orbit.targetRadius = Math.max(10, Math.min(48, orbit.targetRadius + e.deltaY * 0.015));
  },
  { passive: false }
);

// UI 按鈕事件
document.getElementById('count-btns').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  document.querySelectorAll('#count-btns .pill').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  buildInstancedGrid(parseInt(btn.dataset.n, 10));
});

document.getElementById('pattern-btns').addEventListener('click', (e) => {
  const btn = e.target.closest('.pill');
  if (!btn) return;
  document.querySelectorAll('#pattern-btns .pill').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  pattern = btn.dataset.pattern;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ==========================================
// 主渲染迴圈
// ==========================================
const clock = new THREE.Clock();
let frames = 0;
let lastFps = performance.now();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  const damp = Math.min(dt * 6, 1);
  orbit.theta += (orbit.targetTheta - orbit.theta) * damp;
  orbit.phi += (orbit.targetPhi - orbit.phi) * damp;
  orbit.radius += (orbit.targetRadius - orbit.radius) * damp;

  camera.position.set(
    orbit.radius * Math.sin(orbit.phi) * Math.sin(orbit.theta),
    orbit.radius * Math.cos(orbit.phi),
    orbit.radius * Math.sin(orbit.phi) * Math.cos(orbit.theta)
  );
  camera.lookAt(0, 0, 0);

  // 更新所有 Instance 的位置、縮放與旋轉
  const spacing = 22 / gridSize;
  const half = (gridSize - 1) * 0.5;
  let idx = 0;

  for (let gx = 0; gx < gridSize; gx++) {
    const x = (gx - half) * spacing;
    for (let gz = 0; gz < gridSize; gz++) {
      const z = (gz - half) * spacing;
      const dist = Math.hypot(x, z);

      let y = 0;
      let sy = 1;
      let rot = 0;

      if (pattern === 'ripple') {
        y = Math.sin(dist * 0.85 - t * 3.2) * 1.6;
        sy = 1 + Math.max(0, y * 0.7);
        rot = y * 0.25;
      } else if (pattern === 'equalizer') {
        const wave = Math.abs(Math.sin(x * 0.55 + t * 2.5) * Math.cos(z * 0.55 - t * 2.1));
        sy = 0.4 + wave * 9.0;
        y = sy * 0.16;
      } else if (pattern === 'vortex') {
        const angle = Math.atan2(z, x) + t * 0.7 + dist * 0.22;
        const r = dist;
        dummy.position.set(Math.cos(angle) * r, Math.sin(dist * 0.6 - t * 2.5) * 1.4, Math.sin(angle) * r);
        dummy.rotation.set(0, angle, 0);
        dummy.scale.set(1, 1.4, 1);
        dummy.updateMatrix();
        instancedMesh.setMatrixAt(idx++, dummy.matrix);
        continue;
      } else if (pattern === 'helix') {
        const p = idx / (gridSize * gridSize);
        const strand = idx % 2 === 0 ? 0 : Math.PI;
        const a = p * Math.PI * 16 + t * 1.4 + strand;
        const hr = 4.2 + Math.sin(p * 20 + t * 2) * 0.6;
        dummy.position.set(Math.cos(a) * hr, (p - 0.5) * 18, Math.sin(a) * hr);
        dummy.rotation.set(a, a * 0.5, 0);
        dummy.scale.set(0.9, 0.9, 0.9);
        dummy.updateMatrix();
        instancedMesh.setMatrixAt(idx++, dummy.matrix);
        continue;
      }

      dummy.position.set(x, y, z);
      dummy.rotation.set(rot, t * 0.3, rot);
      dummy.scale.set(spacing * 2.4, sy, spacing * 2.4);
      dummy.updateMatrix();
      instancedMesh.setMatrixAt(idx++, dummy.matrix);
    }
  }
  instancedMesh.instanceMatrix.needsUpdate = true;

  renderer.render(scene, camera);

  // 更新 Draw Calls 與 FPS
  mCalls.textContent = renderer.info.render.calls;
  frames++;
  const now = performance.now();
  if (now - lastFps >= 400) {
    mFps.textContent = Math.round((frames * 1000) / (now - lastFps));
    frames = 0;
    lastFps = now;
  }
}

animate();
