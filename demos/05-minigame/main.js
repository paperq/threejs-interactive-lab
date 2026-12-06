// ==========================================
// 05 · 3D 麻將記憶配對桌（Raycasting + 翻牌動畫）
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  window.innerWidth < window.innerHeight ? 66 : 44,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.set(0, 8.6, 5.8);
camera.lookAt(0, 0, 0.3);

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// 暖色麻將桌頂燈 + 環境光
scene.add(new THREE.AmbientLight(0xd8f3dc, 0.65));

const spotLight = new THREE.SpotLight(0xfff4d6, 1.8, 35, Math.PI / 3.2, 0.45);
spotLight.position.set(0, 13, 3);
spotLight.castShadow = true;
spotLight.shadow.mapSize.set(1024, 1024);
scene.add(spotLight);

const rimLight = new THREE.PointLight(0x00e699, 0.8, 22);
rimLight.position.set(-6, 4, -5);
scene.add(rimLight);

// ==========================================
// 3D 麻將桌底座（絨布桌面 + 實木邊框）
// ==========================================
const tableGroup = new THREE.Group();
scene.add(tableGroup);

const felt = new THREE.Mesh(
  new THREE.BoxGeometry(9.2, 0.3, 9.2),
  new THREE.MeshStandardMaterial({
    color: 0x0f5132,
    roughness: 0.92,
    metalness: 0.05,
  })
);
felt.position.y = -0.22;
felt.receiveShadow = true;
tableGroup.add(felt);

const woodMat = new THREE.MeshStandardMaterial({
  color: 0x3b2314,
  roughness: 0.55,
  metalness: 0.15,
});

const framePositions = [
  [0, -0.1, -4.8, 10.0, 0.55, 0.45],
  [0, -0.1, 4.8, 10.0, 0.55, 0.45],
  [-4.8, -0.1, 0, 0.45, 0.55, 9.2],
  [4.8, -0.1, 0, 0.45, 0.55, 9.2],
];
framePositions.forEach(([x, y, z, w, h, d]) => {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), woodMat);
  bar.position.set(x, y, z);
  bar.receiveShadow = true;
  tableGroup.add(bar);
});

// ==========================================
// 動態生成麻將牌面貼圖 (CanvasTexture)
// ==========================================
const TILE_TYPES = [
  { id: 'fa', label: '發', color: '#0f7b3e', sub: '綠發' },
  { id: 'zhong', label: '中', color: '#c92a2a', sub: '紅中' },
  { id: 'dong', label: '東', color: '#1b263b', sub: '東風' },
  { id: 'nan', label: '南', color: '#1b263b', sub: '南風' },
  { id: 'xi', label: '西', color: '#1b263b', sub: '西風' },
  { id: 'bei', label: '北', color: '#1b263b', sub: '北風' },
  { id: 'wan', label: '九萬', color: '#c92a2a', sub: '萬子' },
  { id: 'tong', label: '一筒', color: '#1864ab', sub: '筒子' },
];

function createFrontTexture(tile) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 340;
  const ctx = c.getContext('2d');

  // 象牙白底
  ctx.fillStyle = '#faf6ee';
  ctx.fillRect(0, 0, c.width, c.height);

  // 細框線
  ctx.strokeStyle = '#d8cfc0';
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, c.width - 24, c.height - 24);

  // 文字
  ctx.fillStyle = tile.color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = tile.label.length > 1
    ? 'bold 88px "Microsoft JhengHei", "PingFang HK", serif'
    : 'bold 148px "Microsoft JhengHei", "PingFang HK", serif';
  ctx.fillText(tile.label, c.width / 2, c.height / 2 - 10);

  // 底部小字
  ctx.fillStyle = '#8b8375';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(tile.sub, c.width / 2, c.height - 46);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

function createBackTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 340;
  const ctx = c.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 256, 340);
  grad.addColorStop(0, '#138a57');
  grad.addColorStop(1, '#095234');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 340);

  ctx.strokeStyle = 'rgba(255, 224, 130, 0.55)';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 220, 304);

  ctx.fillStyle = 'rgba(255, 224, 130, 0.35)';
  ctx.font = 'bold 72px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('雀', 128, 170);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  return tex;
}

const backTex = createBackTexture();
const sideMat = new THREE.MeshStandardMaterial({ color: 0xf4eee1, roughness: 0.35 });
const backMat = new THREE.MeshStandardMaterial({ map: backTex, roughness: 0.3, metalness: 0.1 });

// ==========================================
// 遊戲狀態與牌組生成
// ==========================================
const tilesGroup = new THREE.Group();
scene.add(tilesGroup);

let tiles = [];
let flipped = [];
let isLocked = false;
let score = 0;
let combo = 0;
let moves = 0;
let matchedCount = 0;

const scoreEl = document.getElementById('score');
const comboEl = document.getElementById('combo');
const movesEl = document.getElementById('moves');
const toastEl = document.getElementById('toast');
const winModal = document.getElementById('win-modal');
const winSummary = document.getElementById('win-summary');

// 配對成功粒子特效
const burstParticles = [];
function spawnBurst(pos) {
  for (let i = 0; i < 18; i++) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 8, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xffd166 : 0x00ffaa })
    );
    p.position.copy(pos);
    p.position.y += 0.3;
    p.userData.vel = new THREE.Vector3(
      (Math.random() - 0.5) * 4.5,
      2.5 + Math.random() * 3.0,
      (Math.random() - 0.5) * 4.5
    );
    p.userData.life = 1.0;
    scene.add(p);
    burstParticles.push(p);
  }
}

function updateHUD() {
  scoreEl.textContent = score;
  comboEl.textContent = `x${combo}`;
  movesEl.textContent = moves;
}

function initGame() {
  // 清空舊牌
  while (tilesGroup.children.length > 0) {
    tilesGroup.remove(tilesGroup.children[0]);
  }
  tiles = [];
  flipped = [];
  isLocked = false;
  score = 0;
  combo = 0;
  moves = 0;
  matchedCount = 0;
  winModal.classList.add('hidden');
  toastEl.textContent = '點擊 3D 麻將牌翻開配對！';
  updateHUD();

  // 洗牌（8 種牌各 2 隻 = 16 隻）
  const deck = [...TILE_TYPES, ...TILE_TYPES];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  const tileGeo = new THREE.BoxGeometry(1.3, 0.34, 1.72);
  const gapX = 1.65;
  const gapZ = 2.02;

  deck.forEach((tileInfo, index) => {
    const row = Math.floor(index / 4);
    const col = index % 4;
    const frontMat = new THREE.MeshStandardMaterial({
      map: createFrontTexture(tileInfo),
      roughness: 0.32,
    });

    // BoxGeometry 面順序: +x, -x, +y(牌面), -y(牌背), +z, -z
    const mats = [sideMat, sideMat, frontMat, backMat, sideMat, sideMat];
    const mesh = new THREE.Mesh(tileGeo, mats);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    const x = (col - 1.5) * gapX;
    const z = (row - 1.5) * gapZ;
    mesh.position.set(x, 0.17, z);
    mesh.rotation.z = Math.PI; // 蓋牌狀態（牌背朝上）

    mesh.userData = {
      typeId: tileInfo.id,
      label: tileInfo.label,
      isFlipped: false,
      isMatched: false,
      targetRotZ: Math.PI,
      targetY: 0.17,
      baseX: x,
      baseZ: z,
    };

    tilesGroup.add(mesh);
    tiles.push(mesh);
  });
}

initGame();

// ==========================================
// Raycaster 滑鼠懸停與點擊翻牌
// ==========================================
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(-99, -99);
let hoveredTile = null;

window.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

renderer.domElement.addEventListener('click', () => {
  if (isLocked || !hoveredTile) return;
  const data = hoveredTile.userData;
  if (data.isFlipped || data.isMatched) return;

  // 翻開這張牌
  data.isFlipped = true;
  data.targetRotZ = 0;
  flipped.push(hoveredTile);

  if (flipped.length === 2) {
    moves++;
    isLocked = true;
    const [a, b] = flipped;

    if (a.userData.typeId === b.userData.typeId) {
      // 配對成功！
      combo++;
      const gain = 100 * combo;
      score += gain;
      matchedCount += 2;
      a.userData.isMatched = true;
      b.userData.isMatched = true;
      toastEl.textContent = `碰！「${a.userData.label}」配對成功 +${gain} 分（連擊 x${combo}）`;
      updateHUD();

      setTimeout(() => {
        spawnBurst(a.position);
        spawnBurst(b.position);
        a.userData.targetY = 6.5;
        b.userData.targetY = 6.5;
        flipped = [];
        isLocked = false;

        if (matchedCount === tiles.length) {
          setTimeout(() => {
            winSummary.textContent = `總分 ${score} 分 • 共用 ${moves} 步完成清台！`;
            winModal.classList.remove('hidden');
          }, 550);
        }
      }, 420);
    } else {
      // 配對失敗，蓋回
      combo = 0;
      toastEl.textContent = '唔啱一對，再記清楚啲位！';
      updateHUD();
      setTimeout(() => {
        a.userData.isFlipped = false;
        b.userData.isFlipped = false;
        a.userData.targetRotZ = Math.PI;
        b.userData.targetRotZ = Math.PI;
        flipped = [];
        isLocked = false;
      }, 800);
    }
  }
});

document.getElementById('btn-restart').addEventListener('click', initGame);
document.getElementById('btn-play-again').addEventListener('click', initGame);

window.addEventListener('resize', () => {
  camera.fov = window.innerWidth < window.innerHeight ? 66 : 44;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ==========================================
// 主動畫迴圈
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);

  // 輕微滑鼠視差鏡頭
  const targetCamX = pointer.x > -10 ? pointer.x * 0.9 : 0;
  camera.position.x += (targetCamX - camera.position.x) * dt * 4;
  camera.lookAt(0, 0, 0.25);

  // Raycaster 偵測懸停牌
  raycaster.setFromCamera(pointer, camera);
  const activeTiles = tiles.filter((t) => !t.userData.isMatched);
  const hits = raycaster.intersectObjects(activeTiles);
  hoveredTile = hits.length > 0 ? hits[0].object : null;
  renderer.domElement.style.cursor =
    hoveredTile && !hoveredTile.userData.isFlipped && !isLocked ? 'pointer' : 'default';

  // 更新每隻麻將牌的翻轉與高度動畫
  tiles.forEach((tile) => {
    const d = tile.userData;
    tile.rotation.z += (d.targetRotZ - tile.rotation.z) * Math.min(dt * 11, 1);

    let desiredY = d.targetY;
    if (!d.isMatched) {
      if (tile === hoveredTile && !d.isFlipped) {
        desiredY = 0.48;
      } else if (d.isFlipped) {
        desiredY = 0.32;
      } else {
        desiredY = 0.17;
      }
    } else {
      tile.rotation.y += dt * 4;
      tile.scale.lerp(new THREE.Vector3(0.01, 0.01, 0.01), dt * 3.5);
    }
    tile.position.y += (desiredY - tile.position.y) * Math.min(dt * 10, 1);
  });

  // 更新粒子特效
  for (let i = burstParticles.length - 1; i >= 0; i--) {
    const p = burstParticles[i];
    p.userData.vel.y -= 9.8 * dt;
    p.position.addScaledVector(p.userData.vel, dt);
    p.userData.life -= dt * 1.4;
    p.scale.setScalar(Math.max(0.001, p.userData.life));
    if (p.userData.life <= 0) {
      scene.remove(p);
      burstParticles.splice(i, 1);
    }
  }

  renderer.render(scene, camera);
}

animate();
