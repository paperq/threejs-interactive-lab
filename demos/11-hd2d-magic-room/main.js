// ==========================================
// 11 · HD-2D 魔法小屋 2.5D 視差＋GPU 法線即時重打光
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

function isMobileLayout() {
  return (
    window.innerWidth <= 960 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
}

function getAspectScale() {
  const aspect = window.innerWidth / window.innerHeight;
  return aspect < 1.2 ? Math.min(1.9, 1.35 / Math.max(aspect, 0.5)) : 1.0;
}

const camera = new THREE.PerspectiveCamera(
  42,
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
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// ==========================================
// 1. 共用 2.5D 即時法線重打光 Shader Uniforms
// ==========================================
const sharedUniforms = {
  uTime: { value: 0 },
  uShowNormals: { value: 0.0 },
  uAmbient: { value: 0.42 },
  // 主掃光方向燈 (Sweep Directional Light)
  uDirLightDir: { value: new THREE.Vector3(-0.8, 0.35, 0.65).normalize() },
  uDirLightColor: { value: new THREE.Color('#ffcb85') },
  uDirLightIntensity: { value: 1.55 },
  // 3 粒動態 3D 點光源光球（復刻 Threads 影片！）
  uOrb1Pos: { value: new THREE.Vector3(-2.5, 0.4, 1.2) },
  uOrb1Col: { value: new THREE.Color('#ffbe55') },
  uOrb1Int: { value: 0.0 },

  uOrb2Pos: { value: new THREE.Vector3(2.2, 0.9, 1.4) },
  uOrb2Col: { value: new THREE.Color('#38f2ff') },
  uOrb2Int: { value: 0.0 },

  uOrb3Pos: { value: new THREE.Vector3(0.4, -1.2, 1.6) },
  uOrb3Col: { value: new THREE.Color('#ff5e9c') },
  uOrb3Int: { value: 0.0 },
};

// 為每一層建立 GPU 即時 Sobel 法線推導＋動態重打光 ShaderMaterial
function createRelightMaterial(texture, normalStrength = 2.6, selfGlow = 0.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uNormalStrength: { value: normalStrength },
      uSelfGlow: { value: selfGlow },
      uTime: sharedUniforms.uTime,
      uShowNormals: sharedUniforms.uShowNormals,
      uAmbient: sharedUniforms.uAmbient,
      uDirLightDir: sharedUniforms.uDirLightDir,
      uDirLightColor: sharedUniforms.uDirLightColor,
      uDirLightIntensity: sharedUniforms.uDirLightIntensity,
      uOrb1Pos: sharedUniforms.uOrb1Pos,
      uOrb1Col: sharedUniforms.uOrb1Col,
      uOrb1Int: sharedUniforms.uOrb1Int,
      uOrb2Pos: sharedUniforms.uOrb2Pos,
      uOrb2Col: sharedUniforms.uOrb2Col,
      uOrb2Int: sharedUniforms.uOrb2Int,
      uOrb3Pos: sharedUniforms.uOrb3Pos,
      uOrb3Col: sharedUniforms.uOrb3Col,
      uOrb3Int: sharedUniforms.uOrb3Int,
    },
    transparent: true,
    depthWrite: selfGlow === 0.0,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vGeomNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vGeomNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform float uNormalStrength;
      uniform float uSelfGlow;
      uniform float uTime;
      uniform float uShowNormals;
      uniform float uAmbient;

      uniform vec3 uDirLightDir;
      uniform vec3 uDirLightColor;
      uniform float uDirLightIntensity;

      uniform vec3 uOrb1Pos; uniform vec3 uOrb1Col; uniform float uOrb1Int;
      uniform vec3 uOrb2Pos; uniform vec3 uOrb2Col; uniform float uOrb2Int;
      uniform vec3 uOrb3Pos; uniform vec3 uOrb3Col; uniform float uOrb3Int;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vGeomNormal;

      float luma(vec3 c) {
        return dot(c, vec3(0.299, 0.587, 0.114));
      }

      vec3 calcPointLight(vec3 pPos, vec3 pCol, float pInt, vec3 worldP, vec3 N, vec3 V) {
        if (pInt <= 0.001) return vec3(0.0);
        vec3 toL = pPos - worldP;
        float dist = length(toL);
        vec3 L = toL / max(dist, 0.001);
        float atten = pInt / (1.0 + 0.14 * dist * dist);
        float diff = max(dot(N, L), 0.0);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 22.0) * 0.35;
        return pCol * (diff + spec) * atten;
      }

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.04) discard;

        // GPU 即時 Sobel 亮度梯度計算法線圖 (Tangent-Space Normal)
        vec2 stepUv = vec2(1.0 / 640.0, 1.0 / 360.0);
        float hL = luma(texture2D(uMap, vUv - vec2(stepUv.x, 0.0)).rgb);
        float hR = luma(texture2D(uMap, vUv + vec2(stepUv.x, 0.0)).rgb);
        float hD = luma(texture2D(uMap, vUv - vec2(0.0, stepUv.y)).rgb);
        float hU = luma(texture2D(uMap, vUv + vec2(0.0, stepUv.y)).rgb);

        vec3 N = normalize(vec3(
          (hL - hR) * uNormalStrength,
          (hD - hU) * uNormalStrength,
          1.0
        ));
        // 混合幾何曲面法線（令背景木屋側牆與地板角度正確吃光）
        N = normalize(mix(N, normalize(vGeomNormal), 0.32));

        // 🔬 法線圖透視模式
        if (uShowNormals > 0.5) {
          gl_FragColor = vec4(N * 0.5 + 0.5, tex.a);
          return;
        }

        vec3 V = normalize(cameraPosition - vWorldPos);

        // 1. 基礎環境光
        vec3 lighting = vec3(uAmbient);

        // 2. 掃描方向光（左右掃光重打光）
        float ndl = max(dot(N, normalize(uDirLightDir)), 0.0);
        vec3 Hdir = normalize(normalize(uDirLightDir) + V);
        float specDir = pow(max(dot(N, Hdir), 0.0), 18.0) * 0.25;
        lighting += uDirLightColor * (ndl + specDir) * uDirLightIntensity;

        // 3. 三粒 3D 浮動彩色魔法光球
        lighting += calcPointLight(uOrb1Pos, uOrb1Col, uOrb1Int, vWorldPos, N, V);
        lighting += calcPointLight(uOrb2Pos, uOrb2Col, uOrb2Int, vWorldPos, N, V);
        lighting += calcPointLight(uOrb3Pos, uOrb3Col, uOrb3Int, vWorldPos, N, V);

        vec3 finalRgb = tex.rgb * lighting;

        // 魔杖層自發光微脈衝
        if (uSelfGlow > 0.01) {
          float pulse = 0.85 + 0.25 * sin(uTime * 3.5);
          finalRgb += tex.rgb * uSelfGlow * pulse;
        }

        gl_FragColor = vec4(finalRgb, tex.a);
      }
    `,
  });
}

// ==========================================
// 2. 建立 5 層 3D 景深立牌結構（空木屋微曲背景 + 4 透明前景層）
// ==========================================
const stage = new THREE.Group();
stage.position.x = isMobileLayout() ? 0 : 0.65;
scene.add(stage);

const texLoader = new THREE.TextureLoader();
const W = 12.8;
const H = 7.2;

// 建立微曲凹面木屋背景網格（左右牆微前傾＋地板微前傾，製造自然 3D 房間透視！）
function createCurvedRoomGeo(w, h) {
  const geo = new THREE.PlaneGeometry(w, h, 32, 18);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (w * 0.5); // -1..1
    const ny = y / (h * 0.5); // -1..1
    // 左右牆緣微微向前彎 + 下方木地板向前延伸
    const wallCurve = nx * nx * 0.85;
    const floorCurve = ny < 0 ? ny * ny * 0.95 : ny * ny * 0.25;
    pos.setZ(i, wallCurve + floorCurve);
  }
  geo.computeVertexNormals();
  return geo;
}

const LAYER_CONFIGS = [
  { name: 'room',   src: './assets/layer0_room.jpg',   zBase: -1.45, zExp: -3.2, scale: 1.15, normalStr: 3.2, glow: 0.0,  curved: true },
  { name: 'wizard', src: './assets/layer1_wizard.png', zBase: -0.20, zExp: -0.7, scale: 1.04, normalStr: 2.8, glow: 0.0,  curved: false },
  { name: 'broom',  src: './assets/layer2_broom.png',  zBase:  0.42, zExp:  1.1, scale: 0.99, normalStr: 2.5, glow: 0.0,  curved: false },
  { name: 'duster', src: './assets/layer3_duster.png', zBase:  0.90, zExp:  2.5, scale: 0.96, normalStr: 2.4, glow: 0.0,  curved: false },
  { name: 'wand',   src: './assets/layer4_wand.png',   zBase:  1.32, zExp:  3.8, scale: 0.94, normalStr: 1.4, glow: 0.55, curved: false },
];

const layers = [];
LAYER_CONFIGS.forEach((cfg, idx) => {
  const tex = texLoader.load(cfg.src);
  tex.encoding = THREE.sRGBEncoding;
  tex.minFilter = THREE.LinearFilter;
  const mat = createRelightMaterial(tex, cfg.normalStr, cfg.glow);
  const geo = cfg.curved ? createCurvedRoomGeo(W, H) : new THREE.PlaneGeometry(W, H);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = cfg.zBase;
  mesh.scale.setScalar(cfg.scale);
  mesh.renderOrder = idx;
  stage.add(mesh);
  layers.push({ mesh, cfg });
});

// ==========================================
// 3. 3 粒可見發光 3D 魔法光球 + 3D 魔法星塵粒子
// ==========================================
function makeOrbMesh(hexColor, radius = 0.16) {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 20, 20),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 2.4, 20, 20),
    new THREE.MeshBasicMaterial({
      color: hexColor,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  g.add(core, halo);
  stage.add(g);
  return g;
}

const orbMesh1 = makeOrbMesh(0xffbe55, 0.14);
const orbMesh2 = makeOrbMesh(0x38f2ff, 0.13);
const orbMesh3 = makeOrbMesh(0xff5e9c, 0.12);

// 3D 金藍魔法星塵穿梭於 5 層之間
const spCount = 180;
const spPos = new Float32Array(spCount * 3);
const spPhase = new Float32Array(spCount);
for (let i = 0; i < spCount; i++) {
  spPos[i * 3] = (Math.random() - 0.5) * 11.5;
  spPos[i * 3 + 1] = (Math.random() - 0.5) * 6.2;
  spPos[i * 3 + 2] = -0.8 + Math.random() * 2.8;
  spPhase[i] = Math.random() * Math.PI * 2;
}
const spGeo = new THREE.BufferGeometry();
spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3));
const sparkles = new THREE.Points(
  spGeo,
  new THREE.PointsMaterial({
    color: 0xffe299,
    size: 0.09,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
stage.add(sparkles);

// ==========================================
// 4. 互動模式、視差相機與 UI 控制
// ==========================================
let lightMode = 'sweep'; // 'sweep' | 'orbs' | 'cursor' | 'cozy'
let isExploded = false;
let showNormals = false;
let animEnabled = true;

const camCtrl = {
  yaw: 0,
  pitch: 0,
  targetYaw: 0,
  targetPitch: 0,
  radius: 10.6 * getAspectScale(),
  targetRadius: 10.6 * getAspectScale(),
};

const cursorWorld = new THREE.Vector3(0.5, 0.6, 1.4);
const pointers = new Map();
let lastPinchDist = null;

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
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (isMobileLayout() && panel.classList.contains('sheet-open')) closeSheet();
});

window.addEventListener('pointermove', (e) => {
  const nx = (e.clientX / window.innerWidth) * 2 - 1;
  const ny = -(e.clientY / window.innerHeight) * 2 + 1;

  // 更新滑鼠魔法火炬 3D 位置
  cursorWorld.set(nx * 5.2, ny * 2.9, 1.35);

  if (pointers.size === 0 && !isExploded && !isMobileLayout()) {
    // 柔和 2.5D 滑鼠視差擺動
    camCtrl.targetYaw = nx * 0.22;
    camCtrl.targetPitch = ny * 0.12;
    return;
  }

  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const curr = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, curr);

  if (pointers.size === 1) {
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    const maxYaw = isExploded ? 1.25 : 0.42;
    camCtrl.targetYaw = THREE.MathUtils.clamp(camCtrl.targetYaw - dx * 0.005, -maxYaw, maxYaw);
    camCtrl.targetPitch = THREE.MathUtils.clamp(camCtrl.targetPitch + dy * 0.004, -0.35, 0.35);
  } else if (pointers.size === 2) {
    const arr = Array.from(pointers.values());
    const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
    if (lastPinchDist !== null) {
      camCtrl.targetRadius = THREE.MathUtils.clamp(camCtrl.targetRadius + (lastPinchDist - d) * 0.03, 5.5, 24);
    }
    lastPinchDist = d;
  }
});

function clearPtr(e) {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) lastPinchDist = null;
}
window.addEventListener('pointerup', clearPtr);
window.addEventListener('pointercancel', clearPtr);

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camCtrl.targetRadius = THREE.MathUtils.clamp(camCtrl.targetRadius + e.deltaY * 0.008, 5.5, 24);
  },
  { passive: false }
);

function setLightMode(mode) {
  lightMode = mode;
  document.querySelectorAll('[data-lmode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.lmode === mode);
  });
}

document.getElementById('light-mode-btns').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lmode]');
  if (b) setLightMode(b.dataset.lmode);
});
mobileBar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-lmode]');
  if (b) setLightMode(b.dataset.lmode);
});

const btnExplode = document.getElementById('btn-explode');
const mBtnExplode = document.getElementById('m-btn-explode');
function toggleExplode() {
  isExploded = !isExploded;
  btnExplode.classList.toggle('active', isExploded);
  mBtnExplode.classList.toggle('active', isExploded);
  btnExplode.textContent = isExploded ? '📐 收合回 2.5D' : '📐 展開 5 層景深';
  if (isExploded) {
    camCtrl.targetYaw = 0.72;
    camCtrl.targetPitch = 0.14;
    camCtrl.targetRadius = 13.8 * getAspectScale();
  } else {
    camCtrl.targetYaw = 0;
    camCtrl.targetPitch = 0;
    camCtrl.targetRadius = 10.6 * getAspectScale();
  }
}
btnExplode.addEventListener('click', toggleExplode);
mBtnExplode.addEventListener('click', toggleExplode);

const btnNormal = document.getElementById('btn-normal');
btnNormal.addEventListener('click', () => {
  showNormals = !showNormals;
  sharedUniforms.uShowNormals.value = showNormals ? 1.0 : 0.0;
  btnNormal.classList.toggle('active', showNormals);
});

const btnAnim = document.getElementById('btn-anim');
btnAnim.addEventListener('click', () => {
  animEnabled = !animEnabled;
  btnAnim.classList.toggle('active', animEnabled);
  btnAnim.textContent = animEnabled ? '物件魔法動畫：開' : '物件魔法動畫：關';
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (isExploded) toggleExplode();
  camCtrl.targetYaw = 0;
  camCtrl.targetPitch = 0;
  camCtrl.targetRadius = 10.6 * getAspectScale();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  stage.position.x = isMobileLayout() ? 0 : 0.65;
  if (!isMobileLayout()) closeSheet();
});

// ==========================================
// 5. 主動畫與重打光迴圈
// ==========================================
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  sharedUniforms.uTime.value = t;

  // 1. 更新 5 個圖層的 Z 景深與各自魔法微動畫
  layers.forEach(({ mesh, cfg }) => {
    const targetZ = isExploded ? cfg.zExp : cfg.zBase;
    mesh.position.z += (targetZ - mesh.position.z) * Math.min(dt * 6, 1);

    if (animEnabled) {
      if (cfg.name === 'wizard') {
        mesh.position.y = Math.sin(t * 1.4) * 0.04;
      } else if (cfg.name === 'broom') {
        mesh.position.x = Math.sin(t * 2.4) * 0.14;
        mesh.position.y = Math.abs(Math.sin(t * 2.4)) * 0.09;
        mesh.rotation.z = Math.sin(t * 2.4) * 0.032;
      } else if (cfg.name === 'duster') {
        mesh.position.x = Math.cos(t * 2.0) * 0.16;
        mesh.position.y = Math.sin(t * 4.0) * 0.08;
        mesh.rotation.z = Math.cos(t * 2.0) * 0.04;
      } else if (cfg.name === 'wand') {
        mesh.position.y = Math.sin(t * 2.2 + 1.0) * 0.12;
        mesh.position.x = Math.cos(t * 1.5) * 0.07;
      }
    } else {
      mesh.position.x *= 0.9;
      mesh.position.y *= 0.9;
      mesh.rotation.z *= 0.9;
    }
  });

  // 2. 更新重打光光源模式
  let tAmb = 0.42;
  let tDirInt = 0.0;
  let tOrb1 = 0, tOrb2 = 0, tOrb3 = 0;

  if (lightMode === 'sweep') {
    // 復刻 Threads 影片：光從左掃到右，法線貼圖換邊發亮！
    tAmb = 0.34;
    tDirInt = 1.65;
    const sweepX = Math.sin(t * 1.15) * 1.6;
    sharedUniforms.uDirLightDir.value.set(sweepX, 0.38, 0.65).normalize();
    sharedUniforms.uDirLightColor.value.set('#ffcf86');
  } else if (lightMode === 'orbs') {
    // 復刻 Threads 影片：3 粒彩色光球在 3D 景深之間漂浮照亮房間與角色！
    tAmb = 0.28;
    tDirInt = 0.25;
    tOrb1 = 2.6; tOrb2 = 2.4; tOrb3 = 2.1;
    sharedUniforms.uOrb1Pos.value.set(Math.sin(t * 0.9) * 3.8, Math.cos(t * 1.2) * 1.4 + 0.5, 0.6 + Math.sin(t * 0.7) * 0.9);
    sharedUniforms.uOrb2Pos.value.set(Math.cos(t * 0.75) * 4.2, Math.sin(t * 1.1) * 1.6 + 0.3, 0.9 + Math.cos(t * 0.8) * 0.7);
    sharedUniforms.uOrb3Pos.value.set(Math.sin(t * 1.1 + 2.0) * 3.0, Math.cos(t * 0.85) * 1.3 - 0.6, 1.1);
  } else if (lightMode === 'cursor') {
    // 滑鼠／手指拖動魔法光球即時打光
    tAmb = 0.28;
    tDirInt = 0.22;
    tOrb1 = 3.2;
    sharedUniforms.uOrb1Pos.value.lerp(cursorWorld, Math.min(dt * 12, 1));
  } else if (lightMode === 'cozy') {
    // 魔法全開（魔杖暖光＋柔和藍光＋緩慢掃光）
    tAmb = 0.52;
    tDirInt = 0.95;
    tOrb1 = 2.0; tOrb2 = 1.4;
    sharedUniforms.uDirLightDir.value.set(Math.sin(t * 0.45), 0.45, 0.75).normalize();
    sharedUniforms.uOrb1Pos.value.set(0.2 + Math.sin(t * 1.3) * 0.6, 1.55 + Math.cos(t * 1.6) * 0.3, 1.55);
    sharedUniforms.uOrb2Pos.value.set(-2.2 + Math.cos(t * 0.9) * 0.8, 0.5, 0.9);
  }

  const lk = Math.min(dt * 6, 1);
  sharedUniforms.uAmbient.value += (tAmb - sharedUniforms.uAmbient.value) * lk;
  sharedUniforms.uDirLightIntensity.value += (tDirInt - sharedUniforms.uDirLightIntensity.value) * lk;
  sharedUniforms.uOrb1Int.value += (tOrb1 - sharedUniforms.uOrb1Int.value) * lk;
  sharedUniforms.uOrb2Int.value += (tOrb2 - sharedUniforms.uOrb2Int.value) * lk;
  sharedUniforms.uOrb3Int.value += (tOrb3 - sharedUniforms.uOrb3Int.value) * lk;

  // 同步可見光球位置與顯示
  orbMesh1.visible = sharedUniforms.uOrb1Int.value > 0.15;
  orbMesh2.visible = sharedUniforms.uOrb2Int.value > 0.15;
  orbMesh3.visible = sharedUniforms.uOrb3Int.value > 0.15;
  orbMesh1.position.copy(sharedUniforms.uOrb1Pos.value);
  orbMesh2.position.copy(sharedUniforms.uOrb2Pos.value);
  orbMesh3.position.copy(sharedUniforms.uOrb3Pos.value);

  // 3. 3D 魔法星塵漂浮
  const sArr = spGeo.attributes.position.array;
  for (let i = 0; i < spCount; i++) {
    sArr[i * 3 + 1] += dt * 0.18;
    sArr[i * 3] += Math.sin(t * 1.2 + spPhase[i]) * dt * 0.12;
    if (sArr[i * 3 + 1] > 3.5) sArr[i * 3 + 1] = -3.3;
  }
  spGeo.attributes.position.needsUpdate = true;

  // 4. 更新相機 2.5D 視差角度
  const ck = Math.min(dt * 6, 1);
  camCtrl.yaw += (camCtrl.targetYaw - camCtrl.yaw) * ck;
  camCtrl.pitch += (camCtrl.targetPitch - camCtrl.pitch) * ck;
  camCtrl.radius += (camCtrl.targetRadius - camCtrl.radius) * ck;

  const cx = stage.position.x + Math.sin(camCtrl.yaw) * Math.cos(camCtrl.pitch) * camCtrl.radius;
  const cy = Math.sin(camCtrl.pitch) * camCtrl.radius;
  const cz = Math.cos(camCtrl.yaw) * Math.cos(camCtrl.pitch) * camCtrl.radius;
  camera.position.set(cx, cy, cz);
  camera.lookAt(stage.position.x, 0, 0.2);

  renderer.render(scene, camera);
}

animate();
