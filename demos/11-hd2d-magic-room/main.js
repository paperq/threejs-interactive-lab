// ==========================================
// 11 · HD-2D 魔法小屋 2.5D 真深度位移＋法線圖即時重打光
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
// 1. 共用 Shader Uniforms（支援真 Depth Displacement + Normal Map）
// ==========================================
const sharedUniforms = {
  uTime: { value: 0 },
  uViewMode: { value: 0.0 },   // 0=正常渲染, 1=法線圖, 2=深度圖
  uDepthScale: { value: 1.8 }, // 3D 深度凹凸強度
  uAmbient: { value: 0.36 },

  uDirLightDir: { value: new THREE.Vector3(-0.8, 0.35, 0.65).normalize() },
  uDirLightColor: { value: new THREE.Color('#ffcb85') },
  uDirLightIntensity: { value: 1.65 },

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

// 空白佔位貼圖（俾未有獨立深度/法線圖嘅小道具層用）
const dummyTex = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1, THREE.RGBAFormat);
dummyTex.needsUpdate = true;

function createHD2DMaterial(colorTex, depthTex, normalTex, normalStrength = 2.6, selfGlow = 0.0) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: colorTex },
      uDepthMap: { value: depthTex || dummyTex },
      uHasDepth: { value: depthTex ? 1.0 : 0.0 },
      uNormalMap: { value: normalTex || dummyTex },
      uHasNormal: { value: normalTex ? 1.0 : 0.0 },
      uNormalStrength: { value: normalStrength },
      uSelfGlow: { value: selfGlow },
      uTime: sharedUniforms.uTime,
      uViewMode: sharedUniforms.uViewMode,
      uDepthScale: sharedUniforms.uDepthScale,
      uAmbient: sharedUniforms.uAmbient,
      uDirLightDir: sharedUniforms.uDirLightDir,
      uDirLightColor: sharedUniforms.uDirLightColor,
      uDirLightIntensity: sharedUniforms.uDirLightIntensity,
      uOrb1Pos: sharedUniforms.uOrb1Pos, uOrb1Col: sharedUniforms.uOrb1Col, uOrb1Int: sharedUniforms.uOrb1Int,
      uOrb2Pos: sharedUniforms.uOrb2Pos, uOrb2Col: sharedUniforms.uOrb2Col, uOrb2Int: sharedUniforms.uOrb2Int,
      uOrb3Pos: sharedUniforms.uOrb3Pos, uOrb3Col: sharedUniforms.uOrb3Col, uOrb3Int: sharedUniforms.uOrb3Int,
    },
    transparent: true,
    depthWrite: selfGlow === 0.0,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform sampler2D uDepthMap;
      uniform float uHasDepth;
      uniform float uDepthScale;
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vDepthVal;
      void main() {
        vUv = uv;
        vec3 pos = position;
        float d = uHasDepth > 0.5 ? texture2D(uDepthMap, uv).r : 0.5;
        vDepthVal = d;
        // 真 3D 深度圖頂點位移（背景木屋形成真實 3D 房間透視！）
        if (uHasDepth > 0.5) {
          pos.z += (d - 0.5) * uDepthScale;
        }
        vec4 wp = modelMatrix * vec4(pos, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform sampler2D uDepthMap;
      uniform float uHasDepth;
      uniform sampler2D uNormalMap;
      uniform float uHasNormal;
      uniform float uNormalStrength;
      uniform float uSelfGlow;
      uniform float uTime;
      uniform float uViewMode;
      uniform float uAmbient;

      uniform vec3 uDirLightDir;
      uniform vec3 uDirLightColor;
      uniform float uDirLightIntensity;

      uniform vec3 uOrb1Pos; uniform vec3 uOrb1Col; uniform float uOrb1Int;
      uniform vec3 uOrb2Pos; uniform vec3 uOrb2Col; uniform float uOrb2Int;
      uniform vec3 uOrb3Pos; uniform vec3 uOrb3Col; uniform float uOrb3Int;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying float vDepthVal;

      float luma(vec3 c) {
        return dot(c, vec3(0.299, 0.587, 0.114));
      }

      vec3 calcPointLight(vec3 pPos, vec3 pCol, float pInt, vec3 worldP, vec3 N, vec3 V) {
        if (pInt <= 0.001) return vec3(0.0);
        vec3 toL = pPos - worldP;
        float dist = length(toL);
        vec3 L = toL / max(dist, 0.001);
        float atten = pInt / (1.0 + 0.13 * dist * dist);
        float diff = max(dot(N, L), 0.0);
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 22.0) * 0.35;
        return pCol * (diff + spec) * atten;
      }

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        if (tex.a < 0.04) discard;

        // 1. 使用 Nano Banana 3 原裝 Normal Map（R 為 -X，G 為 +Y，B 為 +Z）
        vec3 N;
        if (uHasNormal > 0.5) {
          vec3 nm = texture2D(uNormalMap, vUv).rgb * 2.0 - 1.0;
          N = normalize(vec3(-nm.x, nm.y, max(0.12, nm.z)));
        } else {
          vec2 stepUv = vec2(1.0 / 640.0, 1.0 / 360.0);
          float hL = luma(texture2D(uMap, vUv - vec2(stepUv.x, 0.0)).rgb);
          float hR = luma(texture2D(uMap, vUv + vec2(stepUv.x, 0.0)).rgb);
          float hD = luma(texture2D(uMap, vUv - vec2(0.0, stepUv.y)).rgb);
          float hU = luma(texture2D(uMap, vUv + vec2(0.0, stepUv.y)).rgb);
          N = normalize(vec3((hL - hR) * uNormalStrength, (hD - hU) * uNormalStrength, 1.0));
        }

        // 🔬 法線圖視角（直接顯示標準 RGB 法線色彩）
        if (uViewMode > 0.5 && uViewMode < 1.5) {
          gl_FragColor = vec4(texture2D(uNormalMap, vUv).rgb, tex.a);
          return;
        }

        // 🗺️ 深度圖視角
        if (uViewMode > 1.5) {
          float dv = uHasDepth > 0.5 ? texture2D(uDepthMap, vUv).r : clamp((vWorldPos.z + 2.0) / 4.0, 0.0, 1.0);
          gl_FragColor = vec4(vec3(dv), tex.a);
          return;
        }

        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 lighting = vec3(uAmbient);

        // 掃描方向光
        vec3 Ldir = normalize(uDirLightDir);
        float ndl = max(dot(N, Ldir), 0.0);
        vec3 Hdir = normalize(Ldir + V);
        float specDir = pow(max(dot(N, Hdir), 0.0), 18.0) * 0.28;
        lighting += uDirLightColor * (ndl + specDir) * uDirLightIntensity;

        // 3 粒浮動 3D 彩色魔法光球
        lighting += calcPointLight(uOrb1Pos, uOrb1Col, uOrb1Int, vWorldPos, N, V);
        lighting += calcPointLight(uOrb2Pos, uOrb2Col, uOrb2Int, vWorldPos, N, V);
        lighting += calcPointLight(uOrb3Pos, uOrb3Col, uOrb3Int, vWorldPos, N, V);

        vec3 finalRgb = tex.rgb * lighting;
        if (uSelfGlow > 0.01) {
          finalRgb += tex.rgb * uSelfGlow * (0.85 + 0.25 * sin(uTime * 3.5));
        }
        gl_FragColor = vec4(finalRgb, tex.a);
      }
    `,
  });
}

// ==========================================
// 2. 載入 5 層顏色圖 + 木屋深度圖 + 木屋法線圖 + 魔法師立體法線圖
// ==========================================
const stage = new THREE.Group();
stage.position.x = isMobileLayout() ? 0 : 0.65;
scene.add(stage);

const magicGroup = new THREE.Group();
stage.add(magicGroup);

const bearCaveGroup = new THREE.Group();
bearCaveGroup.visible = false;
stage.add(bearCaveGroup);

const playgroundGroup = new THREE.Group();
playgroundGroup.visible = false;
stage.add(playgroundGroup);

// 3D 主題共用即時重打光燈組（對應掃光 / 彩色光球 / 滑鼠光球 / 魔法全開）
const themeLights = new THREE.Group();
themeLights.visible = false;
stage.add(themeLights);

const themeHemi = new THREE.HemisphereLight(0xaad4ff, 0x2b221a, 0.55);
themeLights.add(themeHemi);

const themeDirLight = new THREE.DirectionalLight(0xffcb85, 1.5);
themeDirLight.position.set(-4, 6, 5);
themeLights.add(themeDirLight);

const themeOrbLight1 = new THREE.PointLight(0xffbe55, 0, 14, 1.4);
const themeOrbLight2 = new THREE.PointLight(0x38f2ff, 0, 14, 1.4);
const themeOrbLight3 = new THREE.PointLight(0xff5e9c, 0, 14, 1.4);
themeLights.add(themeOrbLight1, themeOrbLight2, themeOrbLight3);

// 營火點光源（大熊山洞專用）
const campfireLight = new THREE.PointLight(0xff7b29, 2.0, 9, 1.6);
campfireLight.position.set(-0.85, 0.65, -0.55);
bearCaveGroup.add(campfireLight);

// 公園路燈點光源（遊樂場專用）
const parkLampLight = new THREE.PointLight(0xffcf7a, 0.9, 14, 1.5);
parkLampLight.position.set(3.64, 3.3, -1.4);
playgroundGroup.add(parkLampLight);

// PMREM 天空反射（遊樂場不鏽鋼滑梯用）
function createParkEnv() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x8bc9f2);
  const gMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 24),
    new THREE.MeshBasicMaterial({ color: 0x3f683c, side: THREE.DoubleSide })
  );
  gMesh.rotation.x = -Math.PI / 2;
  gMesh.position.y = -4;
  envScene.add(gMesh);
  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}
const parkSkyEnv = createParkEnv();
const normalOverrideMat = new THREE.MeshNormalMaterial();
const depthOverrideMat = new THREE.MeshDepthMaterial();

// 3D GLB 延遲載入（Draco + Base64 雙支援）
let bearMixer = null;
let parkMixer = null;
let bearLoaded = false;
let parkLoaded = false;

function loadEmbeddedOrUrlGLB(url, b64, onDone) {
  const loader = new THREE.GLTFLoader();
  const dracoLoader = new THREE.DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/libs/draco/');
  loader.setDRACOLoader(dracoLoader);

  if (window.location.protocol === 'file:' && b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onDone, (e) => console.error(e));
  } else {
    loader.load(url, onDone, undefined, () => {
      if (b64) {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loader.parse(bytes.buffer, '', onDone);
      }
    });
  }
}

function ensureBearLoaded() {
  if (bearLoaded) return;
  bearLoaded = true;
  // 草地底座
  const caveGround = new THREE.Mesh(
    new THREE.CircleGeometry(14, 36),
    new THREE.MeshStandardMaterial({ color: 0x2c4a34, roughness: 0.92 })
  );
  caveGround.rotation.x = -Math.PI / 2;
  caveGround.position.y = -0.32;
  bearCaveGroup.add(caveGround);

  loadEmbeddedOrUrlGLB('./assets/bear-cave.glb', window.EMBEDDED_BEAR_CAVE_GLB_B64, (gltf) => {
    const m = gltf.scene;
    m.rotation.y = Math.PI;
    bearCaveGroup.add(m);
    if (gltf.animations && gltf.animations.length > 0) {
      bearMixer = new THREE.AnimationMixer(m);
      gltf.animations.forEach((c) => bearMixer.clipAction(c).play());
    }
  });
}

function ensureParkLoaded() {
  if (parkLoaded) return;
  parkLoaded = true;
  const lawn = new THREE.Mesh(
    new THREE.CircleGeometry(18, 40),
    new THREE.MeshStandardMaterial({ color: 0x3b6e38, roughness: 0.92 })
  );
  lawn.rotation.x = -Math.PI / 2;
  lawn.position.y = -0.002;
  playgroundGroup.add(lawn);

  loadEmbeddedOrUrlGLB('./assets/playground.glb', window.EMBEDDED_PLAYGROUND_GLB_B64, (gltf) => {
    const m = gltf.scene;
    m.rotation.y = Math.PI;
    playgroundGroup.add(m);
    if (gltf.animations && gltf.animations.length > 0) {
      parkMixer = new THREE.AnimationMixer(m);
      gltf.animations.forEach((c) => parkMixer.clipAction(c).play());
    }
  });
}

const texLoader = new THREE.TextureLoader();
function loadTex(url, isColor = true) {
  const t = texLoader.load(url);
  if (isColor) t.encoding = THREE.sRGBEncoding;
  t.minFilter = THREE.LinearFilter;
  return t;
}

const roomDepthTex   = loadTex('./assets/nb_room_depth.jpg?v=3', false);
const roomNormalTex  = loadTex('./assets/nb_room_normal.jpg?v=3', false);
const fullDepthTex   = loadTex('./assets/nb_depth_full.jpg?v=3', false);
const fullNormalTex  = loadTex('./assets/nb_normal_full.jpg?v=3', false);

const W = 12.8;
const H = 7.2;

const LAYER_CONFIGS = [
  { name: 'room',   src: './assets/layer0_room.jpg',   depth: roomDepthTex, normal: roomNormalTex, zBase: -1.35, zExp: -3.2, scale: 1.15, segX: 160, segY: 90, glow: 0.0 },
  { name: 'wizard', src: './assets/layer1_wizard.png', depth: null,         normal: fullNormalTex, zBase: -0.10, zExp: -0.6, scale: 1.04, segX: 1,   segY: 1,  glow: 0.0 },
  { name: 'broom',  src: './assets/layer2_broom.png',  depth: null,         normal: fullNormalTex, zBase:  0.52, zExp:  1.1, scale: 0.99, segX: 1,   segY: 1,  glow: 0.0 },
  { name: 'duster', src: './assets/layer3_duster.png', depth: null,         normal: fullNormalTex, zBase:  0.98, zExp:  2.5, scale: 0.96, segX: 1,   segY: 1,  glow: 0.0 },
  { name: 'wand',   src: './assets/layer4_wand.png',   depth: null,         normal: fullNormalTex, zBase:  1.42, zExp:  3.8, scale: 0.94, segX: 1,   segY: 1,  glow: 0.55 },
];

const layers = [];
LAYER_CONFIGS.forEach((cfg, idx) => {
  const colTex = loadTex(cfg.src, true);
  const mat = createHD2DMaterial(colTex, cfg.depth, cfg.normal, 2.5, cfg.glow);
  const geo = new THREE.PlaneGeometry(W, H, cfg.segX, cfg.segY);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = cfg.zBase;
  mesh.scale.setScalar(cfg.scale);
  mesh.renderOrder = idx;
  magicGroup.add(mesh);
  layers.push({ mesh, cfg });
});

// ==========================================
// 3. 3 粒可見 3D 魔法光球 + 星塵粒子
// ==========================================
function makeOrbMesh(hexColor, radius = 0.14) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 20), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  g.add(new THREE.Mesh(
    new THREE.SphereGeometry(radius * 2.4, 20, 20),
    new THREE.MeshBasicMaterial({ color: hexColor, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
  ));
  stage.add(g);
  return g;
}

const orbMesh1 = makeOrbMesh(0xffbe55, 0.14);
const orbMesh2 = makeOrbMesh(0x38f2ff, 0.13);
const orbMesh3 = makeOrbMesh(0xff5e9c, 0.12);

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
magicGroup.add(new THREE.Points(spGeo, new THREE.PointsMaterial({
  color: 0xffe299, size: 0.09, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false
})));

// ==========================================
// 4. 互動模式、視差相機與 UI 控制
// ==========================================
let currentTheme = 'magic'; // 'magic' | 'bear' | 'playground'
let lightMode = 'sweep';
let isExploded = false;
let animEnabled = true;

const camCtrl = {
  yaw: 0, pitch: 0, targetYaw: 0, targetPitch: 0,
  radius: 10.6 * getAspectScale(), targetRadius: 10.6 * getAspectScale(),
};

const cursorWorld = new THREE.Vector3(0.5, 0.6, 1.4);
const pointers = new Map();
let lastPinchDist = null;

const panel = document.getElementById('control-panel');
const mobileBar = document.getElementById('mobile-bar');

function openSheet() { panel.classList.add('sheet-open'); mobileBar.classList.add('hidden'); }
function closeSheet() { panel.classList.remove('sheet-open'); mobileBar.classList.remove('hidden'); }
document.getElementById('m-btn-sheet').addEventListener('click', openSheet);
document.getElementById('btn-close-sheet').addEventListener('click', closeSheet);

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (isMobileLayout() && panel.classList.contains('sheet-open')) closeSheet();
});

window.addEventListener('pointermove', (e) => {
  const nx = (e.clientX / window.innerWidth) * 2 - 1;
  const ny = -(e.clientY / window.innerHeight) * 2 + 1;
  cursorWorld.set(nx * 5.2, ny * 2.9, 1.35);

  if (pointers.size === 0 && !isExploded && currentTheme === 'magic' && !isMobileLayout()) {
    camCtrl.targetYaw = nx * 0.22;
    camCtrl.targetPitch = ny * 0.12;
    return;
  }
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const curr = { x: e.clientX, y: e.clientY };
  pointers.set(e.pointerId, curr);

  if (pointers.size === 1) {
    const is3D = currentTheme !== 'magic';
    const maxYaw = is3D ? Math.PI : (isExploded ? 1.25 : 0.45);
    const maxPitch = is3D ? 1.15 : 0.35;
    const minPitch = is3D ? 0.05 : -0.35;
    camCtrl.targetYaw = THREE.MathUtils.clamp(camCtrl.targetYaw - (curr.x - prev.x) * 0.006, -maxYaw, maxYaw);
    camCtrl.targetPitch = THREE.MathUtils.clamp(camCtrl.targetPitch + (curr.y - prev.y) * 0.005, minPitch, maxPitch);
  } else if (pointers.size === 2) {
    const arr = Array.from(pointers.values());
    const d = Math.hypot(arr[0].x - arr[1].x, arr[0].y - arr[1].y);
    if (lastPinchDist !== null) camCtrl.targetRadius = THREE.MathUtils.clamp(camCtrl.targetRadius + (lastPinchDist - d) * 0.03, 3.5, 24);
    lastPinchDist = d;
  }
});

function clearPtr(e) { pointers.delete(e.pointerId); if (pointers.size < 2) lastPinchDist = null; }
window.addEventListener('pointerup', clearPtr);
window.addEventListener('pointercancel', clearPtr);

renderer.domElement.addEventListener('wheel', (e) => {
  e.preventDefault();
  camCtrl.targetRadius = THREE.MathUtils.clamp(camCtrl.targetRadius + e.deltaY * 0.008, 3.5, 24);
}, { passive: false });

function setLightMode(mode) {
  lightMode = mode;
  document.querySelectorAll('[data-lmode]').forEach((b) => b.classList.toggle('active', b.dataset.lmode === mode));
}
document.getElementById('light-mode-btns').addEventListener('click', (e) => {
  const b = e.target.closest('[data-lmode]'); if (b) setLightMode(b.dataset.lmode);
});
mobileBar.addEventListener('click', (e) => {
  const b = e.target.closest('[data-lmode]'); if (b) setLightMode(b.dataset.lmode);
});

// 深度滑桿
const depthSlider = document.getElementById('depth-slider');
const depthVal = document.getElementById('depth-val');
depthSlider.addEventListener('input', () => {
  const v = parseFloat(depthSlider.value);
  sharedUniforms.uDepthScale.value = v;
  depthVal.textContent = `${v.toFixed(1)}x`;
});

// 主題切換（🔮 魔法小屋 / 🐻 大熊山洞 / 🛝 遊樂場）
const themeMeta = {
  magic: {
    label: '🔮 魔法屋',
    pill: '5 Layers + Depth + Normal Maps',
    title: '魔法小屋 2.5D<br /><span>即時重打光與景深視差</span>',
    bg: null,
    yaw: 0, pitch: 0, radius: 10.6,
  },
  bear: {
    label: '🐻 大熊山洞',
    pill: 'Cartoon 3D • GLB 170 KB',
    title: '大熊嘅山洞屋企<br /><span>卡通 3D × 即時重打光</span>',
    bg: 0x111528,
    yaw: 0.32, pitch: 0.32, radius: 8.6,
  },
  playground: {
    label: '🛝 遊樂場',
    pill: 'Realistic PBR • GLB 98 KB',
    title: '寫實戶外遊樂場<br /><span>PBR 材質 × 即時重打光</span>',
    bg: 0x62a8d8,
    yaw: 0.42, pitch: 0.38, radius: 11.8,
  },
};

const themeOrder = ['magic', 'bear', 'playground'];
const mBtnTheme = document.getElementById('m-btn-theme');
const metaPillEl = document.getElementById('meta-pill');
const panelTitleEl = document.getElementById('panel-title');

function switchTheme(nextTheme) {
  currentTheme = nextTheme;
  const info = themeMeta[nextTheme];

  magicGroup.visible = nextTheme === 'magic';
  bearCaveGroup.visible = nextTheme === 'bear';
  playgroundGroup.visible = nextTheme === 'playground';
  themeLights.visible = nextTheme !== 'magic';

  if (nextTheme === 'bear') ensureBearLoaded();
  if (nextTheme === 'playground') ensureParkLoaded();

  scene.background = info.bg !== null ? new THREE.Color(info.bg) : null;
  scene.environment = nextTheme === 'playground' ? parkSkyEnv : null;

  // 若處於 3D 主題且開啟咗深度/法線檢視，維持 overrideMaterial
  const vm = sharedUniforms.uViewMode.value;
  if (nextTheme === 'magic') {
    scene.overrideMaterial = null;
  } else {
    scene.overrideMaterial = vm > 1.5 ? depthOverrideMat : (vm > 0.5 ? normalOverrideMat : null);
  }

  document.querySelectorAll('.magic-only').forEach((el) => {
    el.style.display = nextTheme === 'magic' ? '' : 'none';
  });

  document.querySelectorAll('#theme-btns .btn').forEach((b) => b.classList.toggle('active', b.dataset.theme === nextTheme));
  mBtnTheme.textContent = info.label;
  metaPillEl.textContent = info.pill;
  panelTitleEl.innerHTML = info.title;

  camCtrl.targetYaw = info.yaw;
  camCtrl.targetPitch = info.pitch;
  camCtrl.targetRadius = info.radius * getAspectScale();
}

document.getElementById('theme-btns').addEventListener('click', (e) => {
  const b = e.target.closest('[data-theme]');
  if (b) switchTheme(b.dataset.theme);
});
mBtnTheme.addEventListener('click', () => {
  const idx = (themeOrder.indexOf(currentTheme) + 1) % themeOrder.length;
  switchTheme(themeOrder[idx]);
});

// 檢視模式：0 渲染 / 1 法線圖 / 2 深度圖
document.getElementById('view-mode-btns').addEventListener('click', (e) => {
  const b = e.target.closest('[data-vmode]');
  if (!b) return;
  const vm = parseFloat(b.dataset.vmode);
  sharedUniforms.uViewMode.value = vm;
  if (currentTheme !== 'magic') {
    scene.overrideMaterial = vm > 1.5 ? depthOverrideMat : (vm > 0.5 ? normalOverrideMat : null);
  } else {
    scene.overrideMaterial = null;
  }
  document.querySelectorAll('#view-mode-btns .btn').forEach((x) => x.classList.toggle('active', x === b));
});

const btnExplode = document.getElementById('btn-explode');
function toggleExplode() {
  if (currentTheme !== 'magic') return;
  isExploded = !isExploded;
  btnExplode.classList.toggle('active', isExploded);
  btnExplode.textContent = isExploded ? '📐 收合回 2.5D' : '📐 展開 5 層景深';
  if (isExploded) {
    camCtrl.targetYaw = 0.72; camCtrl.targetPitch = 0.14; camCtrl.targetRadius = 13.8 * getAspectScale();
  } else {
    camCtrl.targetYaw = 0; camCtrl.targetPitch = 0; camCtrl.targetRadius = 10.6 * getAspectScale();
  }
}
btnExplode.addEventListener('click', toggleExplode);

const btnAnim = document.getElementById('btn-anim');
btnAnim.addEventListener('click', () => {
  animEnabled = !animEnabled;
  btnAnim.classList.toggle('active', animEnabled);
  btnAnim.textContent = animEnabled ? '物件魔法動畫：開' : '物件魔法動畫：關';
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (isExploded) toggleExplode();
  const info = themeMeta[currentTheme];
  camCtrl.targetYaw = info.yaw;
  camCtrl.targetPitch = info.pitch;
  camCtrl.targetRadius = info.radius * getAspectScale();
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
      mesh.position.x *= 0.9; mesh.position.y *= 0.9; mesh.rotation.z *= 0.9;
    }
  });

  let tAmb = 0.36, tDirInt = 0.0, tOrb1 = 0, tOrb2 = 0, tOrb3 = 0;

  if (lightMode === 'sweep') {
    tAmb = 0.30; tDirInt = 1.75;
    sharedUniforms.uDirLightDir.value.set(Math.sin(t * 1.15) * 1.75, 0.35, 0.62).normalize();
    sharedUniforms.uDirLightColor.value.set('#ffcf86');
  } else if (lightMode === 'orbs') {
    tAmb = 0.24; tDirInt = 0.22;
    tOrb1 = 2.8; tOrb2 = 2.6; tOrb3 = 2.3;
    sharedUniforms.uOrb1Pos.value.set(Math.sin(t * 0.9) * 3.8, Math.cos(t * 1.2) * 1.4 + 0.5, 0.6 + Math.sin(t * 0.7) * 0.9);
    sharedUniforms.uOrb2Pos.value.set(Math.cos(t * 0.75) * 4.2, Math.sin(t * 1.1) * 1.6 + 0.3, 0.9 + Math.cos(t * 0.8) * 0.7);
    sharedUniforms.uOrb3Pos.value.set(Math.sin(t * 1.1 + 2.0) * 3.0, Math.cos(t * 0.85) * 1.3 - 0.6, 1.1);
  } else if (lightMode === 'cursor') {
    tAmb = 0.24; tDirInt = 0.20; tOrb1 = 3.4;
    sharedUniforms.uOrb1Pos.value.lerp(cursorWorld, Math.min(dt * 12, 1));
  } else if (lightMode === 'cozy') {
    tAmb = 0.48; tDirInt = 0.95; tOrb1 = 2.2; tOrb2 = 1.5;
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

  orbMesh1.visible = sharedUniforms.uOrb1Int.value > 0.15;
  orbMesh2.visible = sharedUniforms.uOrb2Int.value > 0.15;
  orbMesh3.visible = sharedUniforms.uOrb3Int.value > 0.15;
  orbMesh1.position.copy(sharedUniforms.uOrb1Pos.value);
  orbMesh2.position.copy(sharedUniforms.uOrb2Pos.value);
  orbMesh3.position.copy(sharedUniforms.uOrb3Pos.value);

  // 同步驅動 3D 主題（大熊山洞 / 遊樂場）嘅真實燈光與動畫
  if (currentTheme !== 'magic') {
    themeHemi.intensity = sharedUniforms.uAmbient.value * 1.6;
    themeDirLight.position.copy(sharedUniforms.uDirLightDir.value).multiplyScalar(10);
    themeDirLight.color.copy(sharedUniforms.uDirLightColor.value);
    themeDirLight.intensity = sharedUniforms.uDirLightIntensity.value * 0.95;
    themeOrbLight1.position.copy(sharedUniforms.uOrb1Pos.value);
    themeOrbLight1.intensity = sharedUniforms.uOrb1Int.value * 1.4;
    themeOrbLight2.position.copy(sharedUniforms.uOrb2Pos.value);
    themeOrbLight2.intensity = sharedUniforms.uOrb2Int.value * 1.4;
    themeOrbLight3.position.copy(sharedUniforms.uOrb3Pos.value);
    themeOrbLight3.intensity = sharedUniforms.uOrb3Int.value * 1.4;

    if (currentTheme === 'bear') {
      campfireLight.intensity = 1.8 + Math.sin(t * 9.5) * 0.25 + Math.cos(t * 14.0) * 0.15;
      if (bearMixer && animEnabled) bearMixer.update(dt);
    } else if (currentTheme === 'playground') {
      if (parkMixer && animEnabled) parkMixer.update(dt);
    }
  }

  const sArr = spGeo.attributes.position.array;
  for (let i = 0; i < spCount; i++) {
    sArr[i * 3 + 1] += dt * 0.18;
    sArr[i * 3] += Math.sin(t * 1.2 + spPhase[i]) * dt * 0.12;
    if (sArr[i * 3 + 1] > 3.5) sArr[i * 3 + 1] = -3.3;
  }
  spGeo.attributes.position.needsUpdate = true;

  const ck = Math.min(dt * 6, 1);
  camCtrl.yaw += (camCtrl.targetYaw - camCtrl.yaw) * ck;
  camCtrl.pitch += (camCtrl.targetPitch - camCtrl.pitch) * ck;
  camCtrl.radius += (camCtrl.targetRadius - camCtrl.radius) * ck;

  camera.position.set(
    stage.position.x + Math.sin(camCtrl.yaw) * Math.cos(camCtrl.pitch) * camCtrl.radius,
    Math.sin(camCtrl.pitch) * camCtrl.radius,
    Math.cos(camCtrl.yaw) * Math.cos(camCtrl.pitch) * camCtrl.radius
  );
  camera.lookAt(stage.position.x, 0, 0.2);

  renderer.render(scene, camera);
}

animate();
