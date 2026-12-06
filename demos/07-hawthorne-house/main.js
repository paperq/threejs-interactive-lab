// ==========================================
// 07 · Hawthorne House — 程序化 3D 建築日夜展示
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x131b30, 0.015);

const camera = new THREE.PerspectiveCamera(
  window.innerWidth < window.innerHeight ? 58 : 42,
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
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
container.appendChild(renderer.domElement);

// ==========================================
// 1. 大氣漸層天空球 (Sky Dome Shader)
// ==========================================
const skyUniforms = {
  uTopColor: { value: new THREE.Color('#0c1328') },
  uHorizonColor: { value: new THREE.Color('#23304f') },
  uBottomColor: { value: new THREE.Color('#0c101d') },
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
// 2. 燈光系統（日光/夕陽/夜景切換）
// ==========================================
const hemiLight = new THREE.HemisphereLight(0x88a4d8, 0x263128, 0.5);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0x9fb8ff, 0.65);
sunLight.position.set(16, 22, 14);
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

const fillDir = new THREE.DirectionalLight(0x5577aa, 0.25);
fillDir.position.set(-14, 10, -12);
scene.add(fillDir);

// ==========================================
// 3. 程序化貼圖與共用材質
// ==========================================
function createSidingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ece6db';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    ctx.fillStyle = 'rgba(130, 120, 106, 0.22)';
    ctx.fillRect(0, y, 256, 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.fillRect(0, y + 2, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function createShingleTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d323b';
  ctx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 16; row++) {
    const y = row * 16;
    ctx.fillStyle = row % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(0, y, 256, 14);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, y + 14, 256, 2);
    const offset = (row % 2) * 16;
    for (let x = offset; x < 256; x += 32) {
      ctx.fillRect(x, y, 1, 16);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 3);
  return tex;
}

const sidingMat = new THREE.MeshStandardMaterial({
  map: createSidingTexture(),
  color: 0xf4efe6,
  roughness: 0.82,
  metalness: 0.04,
});

const trimMat = new THREE.MeshStandardMaterial({
  color: 0xf7f5f0,
  roughness: 0.65,
});

const foundationMat = new THREE.MeshStandardMaterial({
  color: 0x5c5b59,
  roughness: 0.92,
});

const roofMat = new THREE.MeshStandardMaterial({
  map: createShingleTexture(),
  color: 0x353b45,
  roughness: 0.88,
});

const gutterMat = new THREE.MeshStandardMaterial({
  color: 0x262a31,
  roughness: 0.5,
  metalness: 0.4,
});

const woodDoorMat = new THREE.MeshStandardMaterial({
  color: 0x7c4324,
  roughness: 0.55,
  metalness: 0.08,
});

const brassMat = new THREE.MeshStandardMaterial({
  color: 0xd9a74a,
  metalness: 0.85,
  roughness: 0.25,
});

const brickMat = new THREE.MeshStandardMaterial({
  color: 0x8f4232,
  roughness: 0.9,
});

const windowGlassMat = new THREE.MeshStandardMaterial({
  color: 0xffd599,
  emissive: new THREE.Color('#ffaa44'),
  emissiveIntensity: 1.15,
  roughness: 0.18,
  metalness: 0.1,
});

const lanternGlassMat = new THREE.MeshStandardMaterial({
  color: 0xfff3cc,
  emissive: new THREE.Color('#ffbe55'),
  emissiveIntensity: 2.2,
  roughness: 0.2,
});

// ==========================================
// 4. 輔助建立函式（人字屋頂、窗戶、花槽、路燈、樹）
// ==========================================
const world = new THREE.Group();
scene.add(world);

function addBox(parent, w, h, d, x, y, z, mat, cast = true, receive = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

// 建立人字山牆屋頂 (Gable Roof)
// ridgeAlongZ: true 表示屋脊沿 Z 軸（前後山牆）；false 表示屋脊沿 X 軸（左右山牆）
function createGableRoof(width, height, depth, ridgeAlongZ = false) {
  const group = new THREE.Group();
  const halfW = ridgeAlongZ ? width / 2 : depth / 2;
  const runLen = ridgeAlongZ ? depth : width;
  const slopeLen = Math.hypot(halfW + 0.45, height);
  const angle = Math.atan2(height, halfW);

  // 山牆三角牆體
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(0, height);
  shape.closePath();

  const gableGeo = new THREE.ExtrudeGeometry(shape, {
    depth: runLen - 0.08,
    bevelEnabled: false,
  });
  gableGeo.translate(0, 0, -(runLen - 0.08) / 2);
  const gableMesh = new THREE.Mesh(gableGeo, sidingMat);
  gableMesh.castShadow = true;
  gableMesh.receiveShadow = true;
  if (!ridgeAlongZ) gableMesh.rotation.y = Math.PI / 2;
  group.add(gableMesh);

  // 兩側屋頂坡面
  const roofThick = 0.16;
  const overhangRun = runLen + 0.65;
  [-1, 1].forEach((side) => {
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(slopeLen, roofThick, overhangRun),
      roofMat
    );
    slab.castShadow = true;
    slab.receiveShadow = true;

    const midX = side * (halfW / 2 + 0.1);
    const midY = height / 2 + 0.03;
    slab.position.set(midX, midY, 0);
    slab.rotation.z = -side * angle;

    const holder = new THREE.Group();
    holder.add(slab);
    if (!ridgeAlongZ) holder.rotation.y = Math.PI / 2;
    group.add(holder);
  });

  // 屋脊收邊條
  const ridge = new THREE.Mesh(
    new THREE.BoxGeometry(ridgeAlongZ ? 0.2 : overhangRun, 0.14, ridgeAlongZ ? overhangRun : 0.2),
    gutterMat
  );
  ridge.position.y = height + 0.06;
  group.add(ridge);

  return group;
}

// 建立多格白框窗戶 + 可選花槽
function createWindow(w, h, cols = 2, rows = 2, withPlanter = false) {
  const g = new THREE.Group();
  // 玻璃
  addBox(g, w - 0.14, h - 0.14, 0.08, 0, 0, 0.02, windowGlassMat, false, false);
  // 外框
  const t = 0.09;
  addBox(g, w, t, 0.16, 0, h / 2 - t / 2, 0.04, trimMat);
  addBox(g, w, t, 0.16, 0, -h / 2 + t / 2, 0.04, trimMat);
  addBox(g, t, h, 0.16, -w / 2 + t / 2, 0, 0.04, trimMat);
  addBox(g, t, h, 0.16, w / 2 - t / 2, 0, 0.04, trimMat);
  // 窗台
  addBox(g, w + 0.18, 0.1, 0.24, 0, -h / 2 - 0.04, 0.08, trimMat);
  // 內部格條
  for (let c = 1; c < cols; c++) {
    const x = -w / 2 + (w / cols) * c;
    addBox(g, 0.05, h - 0.1, 0.1, x, 0, 0.06, trimMat, false, false);
  }
  for (let r = 1; r < rows; r++) {
    const y = -h / 2 + (h / rows) * r;
    addBox(g, w - 0.1, 0.05, 0.1, 0, y, 0.06, trimMat, false, false);
  }

  if (withPlanter) {
    const planterMat = new THREE.MeshStandardMaterial({ color: 0x382822, roughness: 0.85 });
    addBox(g, w + 0.06, 0.28, 0.34, 0, -h / 2 - 0.24, 0.18, planterMat);
    const flowerColors = [0xff6b8b, 0xffd166, 0xf8f9fa, 0xff595e, 0xff9f1c];
    for (let i = 0; i < 6; i++) {
      const fx = -w * 0.38 + (w * 0.76 * i) / 5;
      const flower = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.1, 0),
        new THREE.MeshStandardMaterial({
          color: flowerColors[i % flowerColors.length],
          roughness: 0.7,
        })
      );
      flower.position.set(fx, -h / 2 - 0.06, 0.22 + (i % 2) * 0.05);
      g.add(flower);
    }
  }
  return g;
}

// 室外燈具（壁燈 / 庭院柱燈）
const warmLights = [];
function createWallLantern(x, y, z, intensity = 1.4, distance = 7) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  addBox(g, 0.16, 0.06, 0.16, 0, 0.2, 0.12, gutterMat, false, false);
  addBox(g, 0.22, 0.05, 0.22, 0, 0.15, 0.12, gutterMat, false, false);
  addBox(g, 0.18, 0.32, 0.18, 0, -0.02, 0.12, lanternGlassMat, false, false);
  addBox(g, 0.2, 0.05, 0.2, 0, -0.19, 0.12, gutterMat, false, false);

  const pt = new THREE.PointLight(0xffb454, intensity, distance, 1.8);
  pt.position.set(0, -0.04, 0.32);
  g.add(pt);
  warmLights.push({ light: pt, baseIntensity: intensity });
  return g;
}

function createPathLantern(x, z) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  addBox(g, 0.1, 0.95, 0.1, 0, 0.47, 0, gutterMat);
  addBox(g, 0.26, 0.07, 0.26, 0, 1.18, 0, gutterMat);
  addBox(g, 0.2, 0.26, 0.2, 0, 1.02, 0, lanternGlassMat, false, false);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.14, 4), gutterMat);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 1.28;
  g.add(cap);

  const pt = new THREE.PointLight(0xffb85c, 1.15, 6.2, 1.9);
  pt.position.set(0, 1.05, 0);
  g.add(pt);
  warmLights.push({ light: pt, baseIntensity: 1.15 });
  world.add(g);
}

// ==========================================
// 5. 建立草地島嶼地基 + 圍欄 + 小徑 + 車道
// ==========================================
// 草地底盤
const lawnTop = addBox(world, 24, 0.4, 21, 0, -0.2, 1, new THREE.MeshStandardMaterial({
  color: 0x3b6e35,
  roughness: 0.94,
}), false, true);
addBox(world, 24.4, 0.55, 21.4, 0, -0.68, 1, new THREE.MeshStandardMaterial({
  color: 0x3b352d,
  roughness: 0.96,
}), false, true);

// InstancedMesh 低多邊形小草叢點綴草地
const grassCount = 420;
const bladeGeo = new THREE.ConeGeometry(0.06, 0.26, 3);
const bladeMat = new THREE.MeshStandardMaterial({ color: 0x4b8742, roughness: 0.9 });
const grassInst = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
const dummy = new THREE.Object3D();
let gIdx = 0;
for (let i = 0; i < grassCount * 2 && gIdx < grassCount; i++) {
  const gx = (Math.random() - 0.5) * 22.5;
  const gz = (Math.random() - 0.5) * 19.5 + 1;
  // 避開房子本體和車道
  if (gx > -6.8 && gx < 7.8 && gz > -5.5 && gz < 3.2) continue;
  if (gx > 2.8 && gx < 7.6 && gz >= 2.5) continue;
  dummy.position.set(gx, 0.12, gz);
  dummy.rotation.set(0, Math.random() * Math.PI, (Math.random() - 0.5) * 0.25);
  const s = 0.7 + Math.random() * 0.9;
  dummy.scale.set(s, s, s);
  dummy.updateMatrix();
  grassInst.setMatrixAt(gIdx++, dummy.matrix);
}
grassInst.count = gIdx;
world.add(grassInst);

// 灰色車道（右前方）
const concreteMat = new THREE.MeshStandardMaterial({ color: 0x8f9499, roughness: 0.9 });
addBox(world, 4.4, 0.08, 8.6, 5.1, 0.04, 7.2, concreteMat, false, true);

// 彎曲石板小徑（門廊台階 -> 庭院前緣）
const stoneMat = new THREE.MeshStandardMaterial({ color: 0xaab0b6, roughness: 0.88 });
const pathCoords = [
  [-0.2, 5.2], [-0.4, 6.2], [-0.9, 7.2], [-1.5, 8.2], [-2.0, 9.2], [-2.3, 10.2], [-2.4, 11.0],
];
pathCoords.forEach(([px, pz], idx) => {
  const slab = addBox(world, 1.55, 0.07, 0.78, px, 0.04, pz, stoneMat, false, true);
  slab.rotation.y = (idx - 2) * 0.09;
});

// 白色木柵欄（左側 + 後方）
function buildFenceLine(x1, z1, x2, z2, segments) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz);
  const angle = Math.atan2(dx, dz);

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    addBox(world, 0.14, 1.25, 0.14, x1 + dx * t, 0.62, z1 + dz * t, trimMat);
  }
  [0.42, 0.92].forEach((ry) => {
    const rail = addBox(world, 0.08, 0.1, len, (x1 + x2) / 2, ry, (z1 + z2) / 2, trimMat);
    rail.rotation.y = angle;
  });
}
buildFenceLine(-11.4, -8.8, -11.4, 9.8, 12);
buildFenceLine(-11.4, -8.8, 11.4, -8.8, 14);

// ==========================================
// 6. 建立 Hawthorne House 建築主體
// ==========================================
const house = new THREE.Group();
world.add(house);

// 地基石座
addBox(house, 10.8, 0.7, 7.6, -1.2, 0.35, -1.2, foundationMat);
addBox(house, 4.8, 0.7, 6.6, 5.2, 0.35, -0.7, foundationMat);

// 主屋兩層樓體
addBox(house, 10.4, 5.6, 7.2, -1.2, 3.5, -1.2, sidingMat);
// 主屋大人字屋頂（屋脊沿 X 軸）
const mainRoof = createGableRoof(10.6, 2.75, 7.5, false);
mainRoof.position.set(-1.2, 6.3, -1.2);
house.add(mainRoof);

// 左前突出兩層山牆翼 (Front-left gable bay)
addBox(house, 4.1, 5.5, 2.3, -4.1, 3.45, 2.6, sidingMat);
addBox(house, 4.3, 0.7, 2.5, -4.1, 0.35, 2.6, foundationMat);
const leftBayRoof = createGableRoof(4.2, 2.15, 2.8, true);
leftBayRoof.position.set(-4.1, 6.2, 2.55);
house.add(leftBayRoof);

// 右側車庫側翼 (Attached Garage Wing)
addBox(house, 4.6, 4.1, 6.4, 5.1, 2.75, -0.6, sidingMat);
const garageRoof = createGableRoof(4.8, 2.05, 6.6, true);
garageRoof.position.set(5.1, 4.8, -0.6);
house.add(garageRoof);

// 紅磚煙囪（左側屋頂）
const chimney = new THREE.Group();
chimney.position.set(-6.0, 5.6, -2.1);
addBox(chimney, 1.05, 4.4, 1.05, 0, 1.6, 0, brickMat);
addBox(chimney, 1.22, 0.16, 1.22, 0, 3.85, 0, foundationMat);
addBox(chimney, 0.3, 0.38, 0.3, -0.22, 4.1, 0, gutterMat);
addBox(chimney, 0.3, 0.38, 0.3, 0.22, 4.1, 0, gutterMat);
house.add(chimney);

// 中央門廊（台階、地板、兩根白柱、護欄、人字雨遮）
const porch = new THREE.Group();
porch.position.set(-0.2, 0, 3.25);
house.add(porch);

// 門廊平台與台階
addBox(porch, 3.8, 0.65, 2.2, 0, 0.32, 0, foundationMat);
addBox(porch, 3.9, 0.12, 2.3, 0, 0.68, 0, stoneMat);
addBox(porch, 2.8, 0.38, 0.6, 0, 0.19, 1.38, stoneMat);
addBox(porch, 2.8, 0.18, 0.55, 0, 0.09, 1.9, stoneMat);

// 兩根白色方柱
[-1.58, 1.58].forEach((px) => {
  addBox(porch, 0.28, 3.1, 0.28, px, 2.25, 0.92, trimMat);
  addBox(porch, 0.38, 0.22, 0.38, px, 0.82, 0.92, trimMat);
  addBox(porch, 0.38, 0.18, 0.38, px, 3.74, 0.92, trimMat);
});

// 門廊左右低護欄
[-1.58, 1.58].forEach((px) => {
  addBox(porch, 0.08, 0.08, 1.9, px, 1.35, 0, trimMat);
  for (let bz = -0.7; bz <= 0.7; bz += 0.35) {
    addBox(porch, 0.06, 0.62, 0.06, px, 1.02, bz, trimMat);
  }
});

// 門廊山牆屋頂
const porchRoof = createGableRoof(3.95, 1.45, 2.4, true);
porchRoof.position.set(0, 3.82, 0.05);
porch.add(porchRoof);

// 排水管細節 (Downspouts)
addBox(house, 0.1, 3.2, 0.1, -1.95, 2.2, 4.15, gutterMat);
addBox(house, 0.1, 3.2, 0.1, 1.55, 2.2, 4.15, gutterMat);
addBox(house, 0.1, 4.2, 0.1, 2.75, 2.5, 2.55, gutterMat);

// 木紋前門 + 玻璃窗 + 銅把手 + 兩側門廊壁燈
const doorGroup = new THREE.Group();
doorGroup.position.set(-0.2, 1.95, 2.42);
addBox(doorGroup, 1.38, 2.58, 0.14, 0, 0, 0, trimMat);
addBox(doorGroup, 1.2, 2.44, 0.18, 0, -0.02, 0.02, woodDoorMat);
addBox(doorGroup, 0.72, 0.42, 0.21, 0, 0.65, 0.03, windowGlassMat, false, false);
addBox(doorGroup, 0.78, 0.42, 0.2, 0, -0.05, 0.04, woodDoorMat);
addBox(doorGroup, 0.78, 0.48, 0.2, 0, -0.72, 0.04, woodDoorMat);
addBox(doorGroup, 0.06, 0.34, 0.08, 0.42, -0.15, 0.14, brassMat, false, false);
house.add(doorGroup);

house.add(createWallLantern(-1.12, 2.45, 2.46, 1.8, 8));
house.add(createWallLantern(0.72, 2.45, 2.46, 1.8, 8));

// 車庫大門（4x3 格木紋車庫門 + 兩側壁燈）
const garageDoor = new THREE.Group();
garageDoor.position.set(5.1, 1.85, 2.62);
addBox(garageDoor, 3.55, 2.65, 0.12, 0, 0, 0, trimMat);
addBox(garageDoor, 3.32, 2.52, 0.16, 0, -0.04, 0.02, woodDoorMat);
// 上排車庫小窗
for (let i = -1.5; i <= 1.5; i += 1) {
  addBox(garageDoor, 0.66, 0.36, 0.19, i * 0.78, 0.85, 0.03, windowGlassMat, false, false);
}
// 下方格紋線條
for (let r = 0; r < 3; r++) {
  addBox(garageDoor, 3.24, 0.05, 0.18, 0, 0.45 - r * 0.62, 0.04, gutterMat, false, false);
}
house.add(garageDoor);
house.add(createWallLantern(3.12, 2.45, 2.66, 1.5, 7.5));
house.add(createWallLantern(7.08, 2.45, 2.66, 1.5, 7.5));

// 各面窗戶配置
function placeWindow(w, h, cols, rows, withPlanter, x, y, z, rotY = 0) {
  const win = createWindow(w, h, cols, rows, withPlanter);
  win.position.set(x, y, z);
  win.rotation.y = rotY;
  house.add(win);
}
// 前面
placeWindow(2.05, 1.75, 2, 2, true, -4.1, 2.35, 3.76, 0);
placeWindow(1.55, 1.45, 2, 2, false, -4.1, 4.9, 3.76, 0);
placeWindow(1.65, 1.75, 2, 2, true, 1.85, 2.35, 2.42, 0);
placeWindow(1.55, 1.55, 2, 2, false, 1.85, 4.85, 2.42, 0);
placeWindow(1.15, 0.95, 2, 2, false, 5.1, 5.45, 2.62, 0);
// 左側面
placeWindow(1.4, 1.5, 2, 2, false, -6.42, 2.4, -1.8, -Math.PI / 2);
placeWindow(1.4, 1.4, 2, 2, false, -6.42, 4.8, -0.5, -Math.PI / 2);
// 右側面
placeWindow(1.3, 1.2, 2, 2, false, 7.42, 2.45, -1.2, Math.PI / 2);
// 背面
placeWindow(1.8, 1.6, 2, 2, false, -3.5, 2.4, -4.82, Math.PI);
placeWindow(2.1, 1.6, 3, 2, false, 0.8, 2.4, -4.82, Math.PI);
placeWindow(1.5, 1.4, 2, 2, false, -3.5, 4.85, -4.82, Math.PI);
placeWindow(1.5, 1.4, 2, 2, false, 0.8, 4.85, -4.82, Math.PI);

// ==========================================
// 7. 庭院樹木、灌木、花朵、長椅、鳥浴盆、信箱與路燈
// ==========================================
function createTree(x, z, scale = 1) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.92 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: 0x2f5e34,
    roughness: 0.88,
    flatShading: true,
  });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18 * scale, 0.3 * scale, 2.5 * scale, 7), trunkMat);
  trunk.position.y = 1.25 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  // 分枝
  const branch = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.14 * scale, 1.3 * scale, 6), trunkMat);
  branch.position.set(0.32 * scale, 2.1 * scale, 0.1 * scale);
  branch.rotation.z = -0.55;
  g.add(branch);

  // 叢生低多邊形樹冠
  const crowns = [
    [0, 3.2, 0, 1.35],
    [-0.85, 2.65, 0.45, 0.95],
    [0.82, 2.75, -0.3, 1.05],
    [0.25, 2.55, 0.8, 0.88],
    [-0.35, 3.65, -0.45, 0.9],
  ];
  crowns.forEach(([cx, cy, cz, cr]) => {
    const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(cr * scale, 1), leafMat);
    leaf.position.set(cx * scale, cy * scale, cz * scale);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    g.add(leaf);
  });
  world.add(g);
}

createTree(-8.6, 6.2, 1.15);
createTree(-9.2, -2.5, 1.0);
createTree(9.2, -5.8, 1.2);

// 灌木與庭院石頭、小花
const bushMat = new THREE.MeshStandardMaterial({ color: 0x27572c, roughness: 0.9, flatShading: true });
const bushCoords = [
  [1.7, 4.1, 0.65], [2.35, 4.3, 0.55], [2.1, 3.7, 0.5],
  [-5.8, 4.2, 0.6], [-6.4, 3.8, 0.5], [8.1, 2.1, 0.58], [-7.2, -4.5, 0.7],
];
bushCoords.forEach(([bx, bz, br]) => {
  const b = new THREE.Mesh(new THREE.IcosahedronGeometry(br, 1), bushMat);
  b.position.set(bx, br * 0.62, bz);
  b.castShadow = true;
  b.receiveShadow = true;
  world.add(b);
});

const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7075, roughness: 0.92, flatShading: true });
[[-4.8, 5.2, 0.34], [-3.5, 5.4, 0.28], [1.6, 5.1, 0.32], [2.6, 5.3, 0.25]].forEach(([rx, rz, rr]) => {
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rr, 0), rockMat);
  rock.scale.set(1.3, 0.65, 1.0);
  rock.position.set(rx, rr * 0.4, rz);
  rock.castShadow = true;
  world.add(rock);
});

// 庭院小花朵
const stemMat = new THREE.MeshStandardMaterial({ color: 0x3b7a3e });
const petalPalette = [0xff6b8b, 0xffd166, 0xff595e, 0xf8f9fa, 0xc77dff];
[
  [-5.3, 4.8], [-4.5, 4.9], [-3.8, 4.8], [-2.5, 4.9],
  [1.3, 4.6], [2.2, 4.7], [2.8, 4.4], [-6.1, 4.8],
].forEach(([fx, fz], i) => {
  addBox(world, 0.04, 0.32, 0.04, fx, 0.16, fz, stemMat, false, false);
  const bud = new THREE.Mesh(
    new THREE.SphereGeometry(0.1, 8, 8),
    new THREE.MeshStandardMaterial({ color: petalPalette[i % petalPalette.length], roughness: 0.6 })
  );
  bud.position.set(fx, 0.36, fz);
  world.add(bud);
});

// 公園長椅（左前草地）
const bench = new THREE.Group();
bench.position.set(-7.1, 0, 2.4);
bench.rotation.y = 0.42;
addBox(bench, 1.9, 0.1, 0.6, 0, 0.5, 0, woodDoorMat);
addBox(bench, 1.9, 0.55, 0.09, 0, 0.85, -0.28, woodDoorMat);
[-0.82, 0.82].forEach((lx) => {
  addBox(bench, 0.1, 0.52, 0.55, lx, 0.26, 0, gutterMat);
  addBox(bench, 0.1, 0.28, 0.52, lx, 0.65, 0, gutterMat);
});
world.add(bench);

// 石頭鳥浴盆（Birdbath）
const birdbath = new THREE.Group();
birdbath.position.set(-6.4, 0, 7.6);
const bbBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 0.95, 12), stoneMat);
bbBase.position.y = 0.47;
bbBase.castShadow = true;
birdbath.add(bbBase);
const bbBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.24, 0.22, 16), stoneMat);
bbBowl.position.y = 1.02;
bbBowl.castShadow = true;
birdbath.add(bbBowl);
const bbWater = new THREE.Mesh(
  new THREE.CylinderGeometry(0.52, 0.52, 0.04, 16),
  new THREE.MeshStandardMaterial({ color: 0x4ea8de, roughness: 0.1, metalness: 0.3 })
);
bbWater.position.y = 1.12;
birdbath.add(bbWater);
world.add(birdbath);

// 車道旁信箱
const mailbox = new THREE.Group();
mailbox.position.set(2.55, 0, 9.8);
addBox(mailbox, 0.12, 1.25, 0.12, 0, 0.62, 0, gutterMat);
addBox(mailbox, 0.34, 0.3, 0.62, 0, 1.32, 0.06, gutterMat);
world.add(mailbox);

// 庭院小徑路燈
createPathLantern(0.95, 5.4);
createPathLantern(-2.65, 7.9);
createPathLantern(-4.5, 9.8);

// ==========================================
// 8. 漂浮螢火蟲 / 光點粒子（夕陽與夜晚浮現）
// ==========================================
const fireflyCount = 90;
const ffPos = new Float32Array(fireflyCount * 3);
const ffPhase = new Float32Array(fireflyCount);
for (let i = 0; i < fireflyCount; i++) {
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
const fireflies = new THREE.Points(ffGeo, ffMat);
world.add(fireflies);

// ==========================================
// 9. 三種日夜光影預設 (Daylight / Sunset / Night)
// ==========================================
const PRESETS = {
  daylight: {
    skyTop: new THREE.Color('#5a92d6'),
    skyHorizon: new THREE.Color('#cfe2f3'),
    skyBottom: new THREE.Color('#9ab2c7'),
    fog: new THREE.Color('#c8dced'),
    sunColor: new THREE.Color('#fff7e8'),
    sunIntensity: 1.85,
    sunPos: new THREE.Vector3(16, 24, 15),
    hemiSky: new THREE.Color('#d8ecff'),
    hemiGround: new THREE.Color('#4a5f42'),
    hemiIntensity: 0.85,
    windowColor: new THREE.Color('#8cb5d8'),
    windowEmissive: new THREE.Color('#3b5f82'),
    windowEmissiveInt: 0.15,
    lanternMult: 0.05,
    lanternGlow: 0.15,
    fireflyOpacity: 0.0,
    exposure: 1.05,
  },
  sunset: {
    skyTop: new THREE.Color('#3d3461'),
    skyHorizon: new THREE.Color('#f09d78'),
    skyBottom: new THREE.Color('#452c3f'),
    fog: new THREE.Color('#d98d73'),
    sunColor: new THREE.Color('#ff9d57'),
    sunIntensity: 1.7,
    sunPos: new THREE.Vector3(-22, 9, 14),
    hemiSky: new THREE.Color('#ffb58a'),
    hemiGround: new THREE.Color('#3b2d38'),
    hemiIntensity: 0.72,
    windowColor: new THREE.Color('#ffd394'),
    windowEmissive: new THREE.Color('#ff9c3b'),
    windowEmissiveInt: 0.75,
    lanternMult: 0.7,
    lanternGlow: 1.4,
    fireflyOpacity: 0.45,
    exposure: 1.06,
  },
  night: {
    skyTop: new THREE.Color('#0a1024'),
    skyHorizon: new THREE.Color('#1d2a48'),
    skyBottom: new THREE.Color('#090d1a'),
    fog: new THREE.Color('#162038'),
    sunColor: new THREE.Color('#7c9ce0'),
    sunIntensity: 0.5,
    sunPos: new THREE.Vector3(12, 18, -14),
    hemiSky: new THREE.Color('#4c669e'),
    hemiGround: new THREE.Color('#161e1c'),
    hemiIntensity: 0.42,
    windowColor: new THREE.Color('#ffe0a8'),
    windowEmissive: new THREE.Color('#ffaa40'),
    windowEmissiveInt: 1.25,
    lanternMult: 1.25,
    lanternGlow: 2.3,
    fireflyOpacity: 0.85,
    exposure: 1.12,
  },
};

let currentPreset = PRESETS.night;

document.getElementById('lighting-btns').addEventListener('click', (e) => {
  const btn = e.target.closest('.mode-btn');
  if (!btn) return;
  setLightingMode(btn.dataset.mode);
});

function setLightingMode(mode) {
  if (!PRESETS[mode]) return;
  currentPreset = PRESETS[mode];
  document.querySelectorAll('#lighting-btns .mode-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
  });
}

// 1-3 快捷鍵切換光影
window.addEventListener('keydown', (e) => {
  if (e.key === '1') setLightingMode('daylight');
  if (e.key === '2') setLightingMode('sunset');
  if (e.key === '3') setLightingMode('night');
});

// ==========================================
// 10. 相機控制（左鍵旋轉 / 滾輪縮放 / 右鍵平移）
// ==========================================
const DEFAULT_CAM = {
  theta: -0.32,
  phi: 1.18,
  radius: 21.5,
  target: new THREE.Vector3(0, 2.2, 0.4),
};

const camCtrl = {
  theta: DEFAULT_CAM.theta,
  phi: DEFAULT_CAM.phi,
  radius: DEFAULT_CAM.radius,
  targetTheta: DEFAULT_CAM.theta,
  targetPhi: DEFAULT_CAM.phi,
  targetRadius: DEFAULT_CAM.radius,
  target: DEFAULT_CAM.target.clone(),
  desiredTarget: DEFAULT_CAM.target.clone(),
  mode: null, // 'orbit' | 'pan'
  lastX: 0,
  lastY: 0,
};

let autoOrbit = false;

renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

renderer.domElement.addEventListener('pointerdown', (e) => {
  camCtrl.mode = e.button === 2 ? 'pan' : 'orbit';
  camCtrl.lastX = e.clientX;
  camCtrl.lastY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (!camCtrl.mode) return;
  const dx = e.clientX - camCtrl.lastX;
  const dy = e.clientY - camCtrl.lastY;
  camCtrl.lastX = e.clientX;
  camCtrl.lastY = e.clientY;

  if (camCtrl.mode === 'orbit') {
    camCtrl.targetTheta -= dx * 0.0065;
    camCtrl.targetPhi = Math.max(0.28, Math.min(1.48, camCtrl.targetPhi - dy * 0.0055));
  } else if (camCtrl.mode === 'pan') {
    const panScale = camCtrl.radius * 0.0014;
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrix, 1);
    camCtrl.desiredTarget.addScaledVector(right, -dx * panScale);
    camCtrl.desiredTarget.addScaledVector(up, dy * panScale);
  }
});

window.addEventListener('pointerup', () => {
  camCtrl.mode = null;
});

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camCtrl.targetRadius = Math.max(7.5, Math.min(38, camCtrl.targetRadius + e.deltaY * 0.014));
  },
  { passive: false }
);

const btnOrbit = document.getElementById('btn-orbit');
btnOrbit.addEventListener('click', () => {
  autoOrbit = !autoOrbit;
  btnOrbit.classList.toggle('active', autoOrbit);
});

document.getElementById('btn-reset').addEventListener('click', () => {
  camCtrl.targetTheta = DEFAULT_CAM.theta;
  camCtrl.targetPhi = DEFAULT_CAM.phi;
  camCtrl.targetRadius = DEFAULT_CAM.radius;
  camCtrl.desiredTarget.copy(DEFAULT_CAM.target);
});

window.addEventListener('resize', () => {
  camera.fov = window.innerWidth < window.innerHeight ? 58 : 42;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ==========================================
// 11. 主渲染迴圈（平滑光影插值 + 螢火蟲 + FPS）
// ==========================================
const clock = new THREE.Clock();
const fpsLabel = document.getElementById('status-fps');
let frames = 0;
let lastFps = performance.now();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  if (autoOrbit && !camCtrl.mode) {
    camCtrl.targetTheta += dt * 0.22;
  }

  // 相機平滑阻尼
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

  // 光影預設平滑過渡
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

  windowGlassMat.color.lerp(p.windowColor, k);
  windowGlassMat.emissive.lerp(p.windowEmissive, k);
  windowGlassMat.emissiveIntensity += (p.windowEmissiveInt - windowGlassMat.emissiveIntensity) * k;

  lanternGlassMat.emissiveIntensity += (p.lanternGlow - lanternGlassMat.emissiveIntensity) * k;
  warmLights.forEach((wl) => {
    const targetI = wl.baseIntensity * p.lanternMult;
    wl.light.intensity += (targetI - wl.light.intensity) * k;
  });

  renderer.toneMappingExposure += (p.exposure - renderer.toneMappingExposure) * k;

  // 螢火蟲漂浮動畫
  ffMat.opacity += (p.fireflyOpacity - ffMat.opacity) * k;
  if (ffMat.opacity > 0.02) {
    const arr = ffGeo.attributes.position.array;
    for (let i = 0; i < fireflyCount; i++) {
      arr[i * 3 + 1] += Math.sin(t * 1.4 + ffPhase[i]) * dt * 0.25;
      arr[i * 3] += Math.cos(t * 0.9 + ffPhase[i]) * dt * 0.18;
    }
    ffGeo.attributes.position.needsUpdate = true;
  }

  renderer.render(scene, camera);

  // FPS 更新
  frames++;
  const now = performance.now();
  if (now - lastFps >= 500) {
    const fps = Math.round((frames * 1000) / (now - lastFps));
    fpsLabel.textContent = `WEBGL2 · ${fps} FPS`;
    frames = 0;
    lastFps = now;
  }
}

animate();
