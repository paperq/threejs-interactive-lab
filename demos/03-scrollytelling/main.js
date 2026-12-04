// ==========================================
// 03 · 捲動敘事 3D 網站 (Scrollytelling)
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x05070f, 0.04);

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// 燈光
scene.add(new THREE.AmbientLight(0xffffff, 0.4));
const mainLight = new THREE.PointLight(0x00f5ff, 3, 25);
mainLight.position.set(4, 5, 6);
scene.add(mainLight);

const accentLight = new THREE.PointLight(0x7b2ff7, 3, 25);
accentLight.position.set(-5, -3, 4);
scene.add(accentLight);

// ==========================================
// 3D 敘事核心雕塑（晶體核心 + 6 塊可展開裝甲 + 雙光環 + 隧道）
// ==========================================
const heroGroup = new THREE.Group();
scene.add(heroGroup);

const coreMat = new THREE.MeshStandardMaterial({
  color: 0x00f5ff,
  emissive: 0x0066aa,
  emissiveIntensity: 0.7,
  metalness: 0.85,
  roughness: 0.15,
  flatShading: true,
});
const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 1), coreMat);
heroGroup.add(core);

// 6 塊環繞裝甲板（隨捲動展開）
const panels = [];
const panelGeo = new THREE.BoxGeometry(0.9, 1.35, 0.14);
const panelMat = new THREE.MeshStandardMaterial({
  color: 0x16223b,
  metalness: 0.85,
  roughness: 0.25,
});

for (let i = 0; i < 6; i++) {
  const angle = (i / 6) * Math.PI * 2;
  const mesh = new THREE.Mesh(panelGeo, panelMat);
  mesh.userData.angle = angle;
  heroGroup.add(mesh);
  panels.push(mesh);
}

// 軌道光環
const ringMat = new THREE.MeshBasicMaterial({
  color: 0x00f5ff,
  wireframe: true,
  transparent: true,
  opacity: 0.35,
});
const outerRing1 = new THREE.Mesh(new THREE.TorusGeometry(2.8, 0.06, 12, 80), ringMat);
outerRing1.rotation.x = Math.PI * 0.38;
heroGroup.add(outerRing1);

const outerRing2 = new THREE.Mesh(new THREE.TorusGeometry(3.5, 0.04, 12, 80), ringMat.clone());
outerRing2.rotation.y = Math.PI * 0.35;
outerRing2.rotation.x = -Math.PI * 0.25;
heroGroup.add(outerRing2);

// 背景空間隧道光環（Chapter 4 視覺重點）
const tunnelGroup = new THREE.Group();
scene.add(tunnelGroup);
for (let i = 0; i < 14; i++) {
  const tRing = new THREE.Mesh(
    new THREE.TorusGeometry(5.5 + (i % 2) * 0.6, 0.02, 8, 64),
    new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0x00f5ff : 0x7b2ff7,
      transparent: true,
      opacity: 0.2,
    })
  );
  tRing.position.z = -i * 2.2 + 4;
  tunnelGroup.add(tRing);
}

// 星空粒子
const starCount = 1500;
const starPos = new Float32Array(starCount * 3);
for (let i = 0; i < starCount; i++) {
  starPos[i * 3] = (Math.random() - 0.5) * 40;
  starPos[i * 3 + 1] = (Math.random() - 0.5) * 30;
  starPos[i * 3 + 2] = (Math.random() - 0.5) * 45 - 8;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
const stars = new THREE.Points(
  starGeo,
  new THREE.PointsMaterial({ color: 0xaad8ff, size: 0.06, transparent: true, opacity: 0.7 })
);
scene.add(stars);

// ==========================================
// 5 個章節的鏡頭與場景關鍵影格 (Keyframes)
// ==========================================
const KEYFRAMES = [
  {
    camPos: new THREE.Vector3(2.2, 0.4, 7.2),
    lookAt: new THREE.Vector3(-0.6, 0, 0),
    expand: 1.55,
    color: new THREE.Color('#00f5ff'),
    emissive: new THREE.Color('#0055aa'),
  },
  {
    camPos: new THREE.Vector3(-4.2, 2.8, 5.4),
    lookAt: new THREE.Vector3(0.6, 0, 0),
    expand: 2.95,
    color: new THREE.Color('#38f2ff'),
    emissive: new THREE.Color('#1d4ed8'),
  },
  {
    camPos: new THREE.Vector3(1.6, -1.6, 4.1),
    lookAt: new THREE.Vector3(-0.3, 0.2, 0),
    expand: 2.15,
    color: new THREE.Color('#ff4d94'),
    emissive: new THREE.Color('#7b2ff7'),
  },
  {
    camPos: new THREE.Vector3(-3.6, 3.8, 10.5),
    lookAt: new THREE.Vector3(0, 0, -4),
    expand: 3.3,
    color: new THREE.Color('#a855f7'),
    emissive: new THREE.Color('#4c1d95'),
  },
  {
    camPos: new THREE.Vector3(0, 0.8, 8.2),
    lookAt: new THREE.Vector3(0, 0, 0),
    expand: 1.85,
    color: new THREE.Color('#00ffaa'),
    emissive: new THREE.Color('#007766'),
  },
];

let targetScroll = 0;
let smoothScroll = 0;

const progressBar = document.getElementById('progress-bar');
const scrollPct = document.getElementById('scroll-pct');
const dotBtns = document.querySelectorAll('.dot-btn');
const chapters = document.querySelectorAll('.chapter');

function updateScrollTarget() {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  targetScroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));
  progressBar.style.width = `${(targetScroll * 100).toFixed(1)}%`;
  scrollPct.textContent = `${Math.round(targetScroll * 100)}%`;

  const activeIdx = Math.round(targetScroll * (KEYFRAMES.length - 1));
  dotBtns.forEach((btn, i) => btn.classList.toggle('active', i === activeIdx));
}

window.addEventListener('scroll', updateScrollTarget, { passive: true });
updateScrollTarget();

dotBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    const idx = parseInt(btn.dataset.index, 10);
    chapters[idx].scrollIntoView({ behavior: 'smooth' });
  });
});

document.getElementById('btn-top').addEventListener('click', () => {
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ==========================================
// 動畫迴圈
// ==========================================
const clock = new THREE.Clock();
const curLookAt = new THREE.Vector3();
const tmpColor = new THREE.Color();
const tmpEmissive = new THREE.Color();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  smoothScroll += (targetScroll - smoothScroll) * Math.min(dt * 6, 1);

  const scaled = smoothScroll * (KEYFRAMES.length - 1);
  const idx = Math.min(KEYFRAMES.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const eased = localT * localT * (3 - 2 * localT); // smoothstep

  const kfA = KEYFRAMES[idx];
  const kfB = KEYFRAMES[idx + 1];

  camera.position.lerpVectors(kfA.camPos, kfB.camPos, eased);
  curLookAt.lerpVectors(kfA.lookAt, kfB.lookAt, eased);
  camera.lookAt(curLookAt);

  // 顏色與燈光過渡
  tmpColor.lerpColors(kfA.color, kfB.color, eased);
  tmpEmissive.lerpColors(kfA.emissive, kfB.emissive, eased);
  coreMat.color.copy(tmpColor);
  coreMat.emissive.copy(tmpEmissive);
  mainLight.color.copy(tmpColor);
  outerRing1.material.color.copy(tmpColor);

  // 裝甲板依捲動進度展開
  const expandR = THREE.MathUtils.lerp(kfA.expand, kfB.expand, eased);
  panels.forEach((p, i) => {
    const a = p.userData.angle + t * 0.45 + smoothScroll * Math.PI * 2;
    p.position.set(
      Math.cos(a) * expandR,
      Math.sin(t * 1.5 + i) * 0.28,
      Math.sin(a) * expandR
    );
    p.lookAt(0, p.position.y, 0);
  });

  core.rotation.y = t * 0.6 + smoothScroll * Math.PI * 4;
  core.rotation.x = t * 0.35;
  outerRing1.rotation.z = t * 0.5;
  outerRing2.rotation.z = -t * 0.35;
  tunnelGroup.rotation.z = smoothScroll * Math.PI * 1.5;
  stars.rotation.y = t * 0.02 + smoothScroll * 0.4;

  renderer.render(scene, camera);
}

animate();
