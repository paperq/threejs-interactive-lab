// ==========================================
// 10 · 深海大白鯊 × 生物發光水母（電影級 Shader + UnrealBloomPass）
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x021221);
scene.fog = new THREE.FogExp2(0x021629, 0.032);

function isMobileLayout() {
  return (
    window.innerWidth <= 960 ||
    window.matchMedia('(hover: none) and (pointer: coarse)').matches
  );
}

const camera = new THREE.PerspectiveCamera(
  isMobileLayout() ? 56 : 46,
  window.innerWidth / window.innerHeight,
  0.1,
  140
);

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
container.appendChild(renderer.domElement);

// ==========================================
// 1. 電影級後製管線 (EffectComposer + UnrealBloomPass)
// ==========================================
let composer = null;
let bloomPass = null;
let cinematicOn = true;

if (typeof THREE.EffectComposer !== 'undefined' && typeof THREE.UnrealBloomPass !== 'undefined') {
  composer = new THREE.EffectComposer(renderer);
  composer.addPass(new THREE.RenderPass(scene, camera));
  bloomPass = new THREE.UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.42,  // Bloom 強度（柔和發光，避免白色肚皮過曝）
    0.45,  // 柔光半徑
    0.85   // 亮度門檻（只令水母與高光泛光，唔會令 Baby Shark 過光）
  );
  composer.addPass(bloomPass);
}

// 共用 Shader Uniforms（同步驅動海床焦散、鯊魚背部焦散、光柱同水母）
const sharedUniforms = {
  uTime: { value: 0 },
  uCinematic: { value: 1.0 },
};

// ==========================================
// 2. 深海大氣環境反射 + 燈光
// ==========================================
function createOceanEnv() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x031b30);

  const topLight = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({ color: 0x56e4ff, side: THREE.DoubleSide })
  );
  topLight.position.set(0, 8, 0);
  topLight.rotation.x = Math.PI / 2;
  envScene.add(topLight);

  const sideGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 6),
    new THREE.MeshBasicMaterial({ color: 0x1680b8, side: THREE.DoubleSide })
  );
  sideGlow.position.set(8, 1, 6);
  sideGlow.lookAt(0, 0, 0);
  envScene.add(sideGlow);

  const rt = pmrem.fromScene(envScene, 0.05);
  pmrem.dispose();
  return rt.texture;
}
scene.environment = createOceanEnv();

scene.add(new THREE.HemisphereLight(0x6ae4ff, 0x021426, 0.55));

const sunLight = new THREE.DirectionalLight(0x9cf3ff, 1.15);
sunLight.position.set(8, 24, 6);
scene.add(sunLight);

const rimLight = new THREE.DirectionalLight(0x00d9ff, 0.55);
rimLight.position.set(-10, -4, -10);
scene.add(rimLight);

// ==========================================
// 3. 動態水波焦散海床 (Animated Caustics Seabed Shader)
// ==========================================
const floorGeo = new THREE.PlaneGeometry(90, 90, 64, 64);
floorGeo.rotateX(-Math.PI / 2);
const fPos = floorGeo.attributes.position;
for (let i = 0; i < fPos.count; i++) {
  const x = fPos.getX(i);
  const z = fPos.getZ(i);
  fPos.setY(i, Math.sin(x * 0.22) * 0.55 + Math.cos(z * 0.26) * 0.45 + Math.sin((x + z) * 0.14) * 0.3);
}
floorGeo.computeVertexNormals();

const seabedMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: sharedUniforms.uTime,
    uCinematic: sharedUniforms.uCinematic,
    uFogColor: { value: new THREE.Color(0x021629) },
  },
  vertexShader: /* glsl */ `
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uCinematic;
    uniform vec3 uFogColor;
    varying vec3 vWorldPos;
    varying vec3 vNormal;

    // 雙層交錯水波焦散網格函式
    float causticPattern(vec2 p, float t) {
      vec2 i = p;
      float c = 0.0;
      float inten = 0.045;
      for (int n = 0; n < 3; n++) {
        float time = t * (1.0 - (3.0 / float(n + 1)));
        i = p + vec2(
          cos(time - i.x) + sin(time + i.y),
          sin(time - i.y) + cos(time + i.x)
        );
        c += 1.0 / max(0.06, length(vec2(
          p.x / (sin(i.x + time) / inten),
          p.y / (cos(i.y + time) / inten)
        )));
      }
      c /= 3.0;
      c = 1.15 - pow(c, 1.35);
      return pow(clamp(abs(c), 0.0, 1.0), 7.0);
    }

    void main() {
      vec3 baseSand = vec3(0.03, 0.16, 0.25);
      float diff = max(dot(vNormal, normalize(vec3(0.3, 1.0, 0.25))), 0.0);
      vec3 col = baseSand * (0.45 + 0.65 * diff);

      float caustics = causticPattern(vWorldPos.xz * 0.22, uTime * 0.55);
      col += vec3(0.16, 0.78, 0.96) * caustics * 0.95 * uCinematic;

      // 距離指數霧效
      float dist = length(cameraPosition - vWorldPos);
      float fogFactor = 1.0 - exp(-pow(dist * 0.034, 2.0));
      col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const seabed = new THREE.Mesh(floorGeo, seabedMat);
seabed.position.y = -6.2;
scene.add(seabed);

// ==========================================
// 4. 柔和漸隱陽光光柱 (Soft Volumetric God Rays Shader)
// ==========================================
const godRayMat = new THREE.ShaderMaterial({
  uniforms: {
    uTime: sharedUniforms.uTime,
    uCinematic: sharedUniforms.uCinematic,
  },
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vNormal = normalize(mat3(modelMatrix) * normal);
      vViewDir = normalize(cameraPosition - wp.xyz);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform float uCinematic;
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    void main() {
      // 上下柔和漸隱 + 圓柱邊緣柔和淡出（完全無硬邊！）
      float vertFade = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
      float edgeFade = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
      float shimmer = 0.72 + 0.28 * sin(uTime * 0.9 + vUv.x * 12.56);
      float alpha = vertFade * edgeFade * shimmer * 0.14 * uCinematic;
      gl_FragColor = vec4(0.32, 0.88, 1.0, alpha);
    }
  `,
});

const rayGroup = new THREE.Group();
scene.add(rayGroup);
for (let i = 0; i < 10; i++) {
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.9, 26, 18, 1, true), godRayMat);
  cone.position.set((i - 4.5) * 3.1, 5.5, ((i % 3) - 1) * 5.0 - 2.5);
  cone.rotation.z = -0.24;
  cone.rotation.x = 0.12;
  rayGroup.add(cone);
}

// ==========================================
// 5. 4 隻生物發光水母（GLSL 傘蓋脈動 + Fresnel 霓虹光 + 飄逸波浪觸手！）
// ==========================================
const jellyGroup = new THREE.Group();
scene.add(jellyGroup);
const jellyAnchors = [];

function createBioluminescentJellyfish(pos, scale, colorA, colorB, phase) {
  const grp = new THREE.Group();
  grp.position.copy(pos);
  grp.scale.setScalar(scale);

  // 1. 半透明脈動傘蓋 (LatheGeometry 鐘型水母傘 + GPU 脈動 Vertex Shader)
  const bellPts = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const angle = t * Math.PI * 0.62;
    const r = Math.sin(angle) * 0.95 + Math.pow(t, 3.0) * 0.18;
    const y = Math.cos(angle) * 0.82;
    bellPts.push(new THREE.Vector2(r, y));
  }
  const bellGeo = new THREE.LatheGeometry(bellPts, 40);

  const bellMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uPhase: { value: phase },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vHeight;
      varying float vPulse;

      void main() {
        vec3 p = position;
        // 水母傘蓋真實收縮脈動（底部邊緣波動幅度最大）
        float rimFactor = clamp(1.0 - (p.y + 0.35) / 1.2, 0.0, 1.0);
        float pulse = sin(uTime * 2.1 + uPhase - rimFactor * 2.0);
        float expand = 1.0 + pulse * 0.18 * rimFactor;
        p.x *= expand;
        p.z *= expand;
        p.y += sin(uTime * 2.1 + uPhase) * 0.08 * (1.0 - rimFactor);

        // 傘緣細微花邊波浪
        float angle = atan(p.z, p.x);
        p.y += sin(angle * 12.0 + uTime * 2.5) * 0.03 * rimFactor * rimFactor;

        vec4 wp = modelMatrix * vec4(p, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - wp.xyz);
        vHeight = clamp((p.y + 0.35) / 1.2, 0.0, 1.0);
        vPulse = 0.5 + 0.5 * pulse;

        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying float vHeight;
      varying float vPulse;

      void main() {
        // Fresnel 邊緣發光 + 果凍半透明質感
        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, 2.3);
        float rimGlow = smoothstep(0.35, 0.0, vHeight) * 0.9;

        vec3 col = mix(uColorB, uColorA, vHeight);
        col = mix(col, vec3(0.85, 0.98, 1.0), fresnel * 0.55);
        float intensity = 0.38 + fresnel * 1.45 + rimGlow * (0.65 + 0.45 * vPulse);
        float alpha = clamp(0.18 + fresnel * 0.78 + rimGlow * 0.45, 0.0, 0.95);

        gl_FragColor = vec4(col * intensity, alpha);
      }
    `,
  });

  const bell = new THREE.Mesh(bellGeo, bellMat);
  grp.add(bell);

  // 內部發光核心（內臟光球）
  const innerCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 16),
    new THREE.MeshBasicMaterial({
      color: colorB,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  innerCore.position.y = 0.25;
  innerCore.scale.set(0.85, 1.15, 0.85);
  grp.add(innerCore);

  // 2. 10 條飄逸波浪發光觸手（GPU Vertex Shader 波動）
  const tentacleMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: sharedUniforms.uTime,
      uPhase: { value: phase },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPhase;
      attribute float aSeed;
      varying float vT;
      void main() {
        vec3 p = position;
        // p.y 從 0 向下延伸到 -2.6
        float t = clamp(-p.y / 2.6, 0.0, 1.0);
        vT = t;
        float sway = t * t * 0.55;
        p.x += sin(uTime * 2.4 + uPhase + aSeed * 6.28 - t * 5.0) * sway;
        p.z += cos(uTime * 1.9 + uPhase + aSeed * 9.42 - t * 4.5) * sway;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      varying float vT;
      void main() {
        vec3 col = mix(uColorB, uColorA, vT) * 1.35;
        float alpha = (1.0 - vT) * 0.72;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  for (let i = 0; i < 10; i++) {
    const isCenter = i < 4;
    const ang = (i / (isCenter ? 4 : 6)) * Math.PI * 2;
    const rad = isCenter ? 0.18 : 0.62;
    const len = isCenter ? 2.5 : 2.1;
    const segs = 22;
    const tGeo = new THREE.CylinderGeometry(0.016, 0.004, len, 5, segs, true);
    tGeo.translate(Math.cos(ang) * rad, -len / 2 + 0.05, Math.sin(ang) * rad);

    const seeds = new Float32Array(tGeo.attributes.position.count).fill(i / 10);
    tGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    grp.add(new THREE.Mesh(tGeo, tentacleMat));
  }

  jellyGroup.add(grp);
  jellyAnchors.push({ grp, basePos: pos.clone(), phase });
}

createBioluminescentJellyfish(new THREE.Vector3(-5.2, 1.6, -2.8), 1.05, '#00f5ff', '#b44cff', 0.0);
createBioluminescentJellyfish(new THREE.Vector3(-3.6, 0.2, -4.4), 0.78, '#22e3ff', '#ff4fd8', 1.7);
createBioluminescentJellyfish(new THREE.Vector3(5.8, 2.2, -4.2), 0.92, '#00ffbb', '#4d88ff', 3.1);
createBioluminescentJellyfish(new THREE.Vector3(4.2, -0.5, 4.6), 0.72, '#38f2ff', '#a855f7', 4.6);

// 上升發光氣泡與浮游生物
const bubbleCount = 320;
const bubblePos = new Float32Array(bubbleCount * 3);
const bubbleSpeed = new Float32Array(bubbleCount);
for (let i = 0; i < bubbleCount; i++) {
  bubblePos[i * 3] = (Math.random() - 0.5) * 38;
  bubblePos[i * 3 + 1] = -6 + Math.random() * 19;
  bubblePos[i * 3 + 2] = (Math.random() - 0.5) * 38;
  bubbleSpeed[i] = 0.25 + Math.random() * 0.85;
}
const bubbleGeo = new THREE.BufferGeometry();
bubbleGeo.setAttribute('position', new THREE.BufferAttribute(bubblePos, 3));
scene.add(
  new THREE.Points(
    bubbleGeo,
    new THREE.PointsMaterial({
      color: 0x9bf4ff,
      size: 0.11,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  )
);

// ==========================================
// 6. 180 條 InstancedMesh 銀色魚群（自動閃避鯊魚）
// ==========================================
const FISH_COUNT = 180;
const fishGeo = new THREE.ConeGeometry(0.075, 0.42, 5);
fishGeo.rotateX(Math.PI / 2);
const fishMat = new THREE.MeshStandardMaterial({
  color: 0xaceeff,
  emissive: 0x0a4d6e,
  metalness: 0.88,
  roughness: 0.18,
});
const fishSchool = new THREE.InstancedMesh(fishGeo, fishMat, FISH_COUNT);
scene.add(fishSchool);

const fishData = [];
for (let i = 0; i < FISH_COUNT; i++) {
  const angle = Math.random() * Math.PI * 2;
  const r = 4.8 + Math.random() * 9.5;
  fishData.push({
    pos: new THREE.Vector3(Math.cos(angle) * r, (Math.random() - 0.5) * 5.2, Math.sin(angle) * r),
    vel: new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)).multiplyScalar(1.6 + Math.random()),
    phase: Math.random() * Math.PI * 2,
  });
}
const fishDummy = new THREE.Object3D();

const targetRing = new THREE.Mesh(
  new THREE.RingGeometry(0.32, 0.44, 32),
  new THREE.MeshBasicMaterial({
    color: 0x22e3ff,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
  })
);
targetRing.rotation.x = -Math.PI / 2;
targetRing.visible = false;
scene.add(targetRing);

// ==========================================
// 7. 載入 Blender 骨架綁定大白鯊 + 注入「背部動態焦散 & Fresnel 邊緣光」Shader！
// ==========================================
const sharkRig = new THREE.Group();
scene.add(sharkRig);

let sharkModel = null;
let mixer = null;
let skeletonHelper = null;
const metaEl = document.getElementById('model-meta');

function enhanceSharkMaterial(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = sharedUniforms.uTime;
    shader.uniforms.uCinematic = sharedUniforms.uCinematic;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         varying vec3 vSharkWorldPos;
         varying vec3 vSharkWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec4 swp = modelMatrix * vec4(transformed, 1.0);
         vSharkWorldPos = swp.xyz;
         vSharkWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uTime;
         uniform float uCinematic;
         varying vec3 vSharkWorldPos;
         varying vec3 vSharkWorldNormal;

         float sharkCaustics(vec2 p, float t) {
           float w1 = sin(p.x * 3.1 + t * 1.4 + sin(p.y * 2.4 - t * 1.1));
           float w2 = cos(p.y * 3.4 - t * 1.2 + cos(p.x * 2.8 + t * 0.9));
           float c = 0.5 + 0.5 * (w1 * w2);
           return pow(clamp(c, 0.0, 1.0), 4.0);
         }`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 wn = normalize(vSharkWorldNormal);
         vec3 viewD = normalize(cameraPosition - vSharkWorldPos);
         // 1. 陽光水波焦散直接投射喺鯊魚背部
         float topMask = smoothstep(-0.05, 0.78, wn.y);
         float caust = sharkCaustics(vSharkWorldPos.xz * 0.85, uTime);
         gl_FragColor.rgb += vec3(0.22, 0.85, 1.0) * caust * topMask * 0.18 * uCinematic;

         // 2. 水下青藍 Fresnel 輪廓光（柔和立體邊緣，保持原本天藍與紅暈色彩）
         float fres = pow(1.0 - max(dot(wn, viewD), 0.0), 3.0);
         gl_FragColor.rgb += vec3(0.12, 0.72, 0.95) * fres * 0.22 * uCinematic;

         #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
}

function onSharkLoaded(gltf) {
  sharkModel = gltf.scene;
  sharkModel.rotation.y = Math.PI;
  sharkModel.scale.setScalar(1.3);

  let tris = 0;
  let boneCount = 0;
  sharkModel.traverse((o) => {
    if (o.isBone) boneCount++;
    if (o.isMesh) {
      if (o.geometry.index) tris += o.geometry.index.count / 3;
      else if (o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3;

      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        if (m && (m.name === 'Painted coat' || m.name === 'Lagoon gradient' || m.name === 'BabyShark_Skin_Mat' || m.name === 'BabyShark_FinBlue' || m.name === 'Shark_Skin_PBR')) {
          enhanceSharkMaterial(m);
        }
      });
    }
  });

  sharkRig.add(sharkModel);

  skeletonHelper = new THREE.SkeletonHelper(sharkModel);
  skeletonHelper.visible = false;
  scene.add(skeletonHelper);

  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(sharkModel);
    gltf.animations.forEach((clip) => mixer.clipAction(clip).play());
  }

  metaEl.textContent = `GLB 307 KB • ${Math.round(tris).toLocaleString()} Tris • ${boneCount} Bones`;
}

function loadSharkGLB() {
  const loader = new THREE.GLTFLoader();
  const dracoLoader = new THREE.DRACOLoader();
  dracoLoader.setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/libs/draco/');
  loader.setDRACOLoader(dracoLoader);
  if (window.location.protocol === 'file:' && window.EMBEDDED_SHARK_GLB_B64) {
    const bin = atob(window.EMBEDDED_SHARK_GLB_B64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onSharkLoaded, (e) => console.error(e));
  } else {
    loader.load('./great-white-shark.glb?v=5', onSharkLoaded, undefined, () => {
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
// 8. 導航、互動與相機控制
// ==========================================
let swimMode = 'follow';
let camMode = 'orbit'; // 'orbit' | 'chase' | 'jelly'
let boostTimer = 0;
let wireframeOn = false;

const sharkPos = new THREE.Vector3(0, 0, 0);
const sharkDir = new THREE.Vector3(0, 0, 1);
const desiredTarget = new THREE.Vector3(3, 0.2, 2);

const raycaster = new THREE.Raycaster();
const swimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hitPt = new THREE.Vector3();

function updatePointerTarget(clientX, clientY) {
  if (swimMode !== 'follow' || camMode === 'jelly') return;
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

const camCtrl = {
  theta: 0.65,
  phi: 1.16,
  radius: isMobileLayout() ? 13.0 : 9.8,
  targetTheta: 0.65,
  targetPhi: 1.16,
  targetRadius: isMobileLayout() ? 13.0 : 9.8,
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
  if (isMobileLayout() && panel.classList.contains('sheet-open')) closeSheet();
});

window.addEventListener('pointermove', (e) => {
  if (pointers.size === 0 && !isMobileLayout()) {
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
    if (camMode !== 'chase') {
      camCtrl.targetTheta -= dx * 0.0065;
      camCtrl.targetPhi = Math.max(0.3, Math.min(1.48, camCtrl.targetPhi - dy * 0.0055));
    }
  } else if (pointers.size === 2) {
    const pts = Array.from(pointers.values());
    const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (lastPinchDist !== null) {
      camCtrl.targetRadius = Math.max(4.0, Math.min(24, camCtrl.targetRadius + (lastPinchDist - dist) * 0.03));
    }
    lastPinchDist = dist;
  }
});

function onPtrEnd(e) {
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
    camCtrl.targetRadius = Math.max(4.0, Math.min(24, camCtrl.targetRadius + e.deltaY * 0.009));
  },
  { passive: false }
);

// 電影特效開關（即時對比 Caustics + Fresnel + Bloom + 水母發光）
const btnCinema = document.getElementById('btn-cinema');
const mBtnCinema = document.getElementById('m-btn-cinema');

function toggleCinematic() {
  cinematicOn = !cinematicOn;
  sharedUniforms.uCinematic.value = cinematicOn ? 1.0 : 0.0;
  jellyGroup.visible = cinematicOn;
  btnCinema.classList.toggle('active', cinematicOn);
  btnCinema.textContent = cinematicOn ? '🎬 電影級 Shader + Bloom：開' : '🎬 電影級 Shader + Bloom：關';
  mBtnCinema.classList.toggle('active', cinematicOn);
  mBtnCinema.textContent = cinematicOn ? '🎬 電影特效：開' : '🎬 標準模式';
}
btnCinema.addEventListener('click', toggleCinematic);
mBtnCinema.addEventListener('click', toggleCinematic);

document.getElementById('mode-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  swimMode = b.dataset.mode;
  document.querySelectorAll('#mode-btns .btn').forEach((x) => x.classList.toggle('active', x === b));
  if (swimMode === 'cruise') targetRing.visible = false;
});

document.getElementById('cam-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  camMode = b.dataset.cam;
  document.querySelectorAll('#cam-btns .btn').forEach((x) => x.classList.toggle('active', x === b));
  if (camMode === 'jelly') {
    camCtrl.targetRadius = isMobileLayout() ? 7.5 : 5.6;
    targetRing.visible = false;
  } else if (camMode === 'orbit') {
    camCtrl.targetRadius = isMobileLayout() ? 13.0 : 9.8;
  }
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
  btnSkel.textContent = skeletonHelper.visible ? '🦴 骨骼透視：開' : '🦴 骨骼透視：關';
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
  camera.fov = isMobileLayout() ? 56 : 46;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (composer) composer.setSize(window.innerWidth, window.innerHeight);
  if (!isMobileLayout()) closeSheet();
});

// ==========================================
// 9. 主渲染迴圈
// ==========================================
const clock = new THREE.Clock();
const toTarget = new THREE.Vector3();
const chaseCamPos = new THREE.Vector3();
const lookTarget = new THREE.Vector3();
const focusPt = new THREE.Vector3();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  sharedUniforms.uTime.value = t;

  if (boostTimer > 0) boostTimer = Math.max(0, boostTimer - dt);
  const boostMult = boostTimer > 0 ? 2.35 : 1.0;

  if (swimMode === 'cruise' || camMode === 'jelly') {
    desiredTarget.set(
      Math.sin(t * 0.42) * 8.5,
      Math.sin(t * 0.7) * 1.1,
      Math.sin(t * 0.84) * 5.5
    );
  }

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
  lookTarget.copy(sharkPos).add(sharkDir);
  sharkRig.lookAt(lookTarget);

  if (mixer) {
    mixer.update(dt * (0.85 + moveSpeed * 0.28));
  }

  // 水母優雅上下漂浮與微傾
  jellyAnchors.forEach((j) => {
    j.grp.position.y = j.basePos.y + Math.sin(t * 2.1 + j.phase - 1.2) * 0.35 + Math.sin(t * 0.5 + j.phase) * 0.5;
    j.grp.rotation.z = Math.sin(t * 0.7 + j.phase) * 0.14;
    j.grp.rotation.x = Math.cos(t * 0.6 + j.phase) * 0.1;
  });

  if (targetRing.visible) {
    targetRing.scale.setScalar(1 + Math.sin(t * 5) * 0.16);
  }

  // 180 條魚群閃避大白鯊
  for (let i = 0; i < FISH_COUNT; i++) {
    const f = fishData[i];
    const tx = -f.pos.z;
    const tz = f.pos.x;
    const len = Math.hypot(tx, tz) || 1;
    f.vel.x += (tx / len) * dt * 1.4;
    f.vel.z += (tz / len) * dt * 1.4;
    f.vel.y += Math.sin(t * 2 + f.phase) * dt * 0.4;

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

  // 氣泡上升
  const bArr = bubbleGeo.attributes.position.array;
  for (let i = 0; i < bubbleCount; i++) {
    bArr[i * 3 + 1] += bubbleSpeed[i] * dt;
    if (bArr[i * 3 + 1] > 12) bArr[i * 3 + 1] = -6;
  }
  bubbleGeo.attributes.position.needsUpdate = true;

  // 相機控制（大白鯊 360° / 電影跟拍 / 發光水母特寫）
  const damp = Math.min(dt * 5.5, 1);
  if (camMode === 'chase') {
    chaseCamPos.copy(sharkPos).addScaledVector(sharkDir, -7.0);
    chaseCamPos.y += 2.1;
    camera.position.lerp(chaseCamPos, Math.min(dt * 3.2, 1));
    camera.lookAt(sharkPos.x + sharkDir.x * 2, sharkPos.y, sharkPos.z + sharkDir.z * 2);
  } else {
    camCtrl.theta += (camCtrl.targetTheta - camCtrl.theta) * damp;
    camCtrl.phi += (camCtrl.targetPhi - camCtrl.phi) * damp;
    camCtrl.radius += (camCtrl.targetRadius - camCtrl.radius) * damp;

    const targetCenter = camMode === 'jelly' ? jellyAnchors[0].grp.position : sharkPos;
    focusPt.lerp(targetCenter, damp);

    camera.position.set(
      focusPt.x + camCtrl.radius * Math.sin(camCtrl.phi) * Math.sin(camCtrl.theta),
      focusPt.y + camCtrl.radius * Math.cos(camCtrl.phi),
      focusPt.z + camCtrl.radius * Math.sin(camCtrl.phi) * Math.cos(camCtrl.theta)
    );
    camera.lookAt(focusPt);
  }

  // 電影模式用 UnrealBloomPass 後製；標準模式直接渲染（方便一鍵對比差別！）
  if (cinematicOn && composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

animate();
