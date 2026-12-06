// ==========================================
// 08 · Blender MCP → GLB → Three.js 黑膠唱片機互動展示
// ==========================================
const container = document.getElementById('canvas-container');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  40,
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
renderer.toneMappingExposure = 1.18;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

// ==========================================
// 1. 程序化攝影棚反射環境（令黃銅與金屬自然反光）
// ==========================================
function createStudioEnv() {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x16141a);

  const panels = [
    { pos: [6, 5, 6], scale: [6, 4, 0.2], color: 0xfff3de },
    { pos: [-7, 4, -4], scale: [5, 4, 0.2], color: 0x7cb8ff },
    { pos: [0, 8, 0], scale: [8, 0.2, 8], color: 0xffe4b8 },
    { pos: [0, -4, 6], scale: [6, 2, 0.2], color: 0xff9a44 },
  ];
  panels.forEach((p) => {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ color: p.color })
    );
    m.position.set(...p.pos);
    m.scale.set(...p.scale);
    m.lookAt(0, 0, 0);
    envScene.add(m);
  });

  const envRT = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return envRT.texture;
}
scene.environment = createStudioEnv();

// ==========================================
// 2. 攝影棚燈光與桌面舞台
// ==========================================
scene.add(new THREE.AmbientLight(0xfff1dc, 0.35));

const keyLight = new THREE.DirectionalLight(0xfff4e0, 1.8);
keyLight.position.set(5, 8, 6);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x6bb8ff, 0.9);
rimLight.position.set(-6, 4, -5);
scene.add(rimLight);

// 真空管內部暖橘光點
const tubeLight = new THREE.PointLight(0xff8a2b, 2.4, 6, 1.6);
tubeLight.position.set(1.1, 1.35, -1.18);
scene.add(tubeLight);

const stageGroup = new THREE.Group();
stageGroup.position.x = window.innerWidth > 820 ? 0.75 : 0;
scene.add(stageGroup);
stageGroup.add(tubeLight);

// 深色展示圓台
const floor = new THREE.Mesh(
  new THREE.CylinderGeometry(4.2, 4.4, 0.14, 64),
  new THREE.MeshStandardMaterial({
    color: 0x121116,
    metalness: 0.45,
    roughness: 0.35,
  })
);
floor.position.y = -0.07;
floor.receiveShadow = true;
stageGroup.add(floor);

// 暖光微粒（營造黑膠室氛圍）
const dustCount = 120;
const dustPos = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3] = (Math.random() - 0.5) * 10;
  dustPos[i * 3 + 1] = 0.2 + Math.random() * 4.5;
  dustPos[i * 3 + 2] = (Math.random() - 0.5) * 10;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dust = new THREE.Points(
  dustGeo,
  new THREE.PointsMaterial({
    color: 0xffcf82,
    size: 0.04,
    transparent: true,
    opacity: 0.45,
  })
);
scene.add(dust);

// ==========================================
// 3. 載入 Blender MCP 匯出嘅 aurelia-turntable.glb
// ==========================================
let modelRoot = null;
let mixer = null;
let woodMat = null;
let filamentMats = [];
let tonearmPivot = null;
let tonearmBaseRotY = 0;

let isPlaying = true;
let armDropped = true;
let tubesOn = true;
let wireframeOn = false;
let rpmSpeed = 1.0;

const metaPill = document.getElementById('model-meta');

function onGLBLoaded(gltf) {
  modelRoot = gltf.scene;
  let tris = 0;
  let meshes = 0;

  modelRoot.traverse((obj) => {
    if (obj.name === 'Tonearm_Pivot') {
      tonearmPivot = obj;
      tonearmBaseRotY = obj.rotation.y;
    }
    if (obj.isMesh) {
      meshes++;
      obj.castShadow = true;
      obj.receiveShadow = true;

      if (obj.geometry.index) tris += obj.geometry.index.count / 3;
      else if (obj.geometry.attributes.position) tris += obj.geometry.attributes.position.count / 3;

      if (obj.name === 'Plinth_Wood' && obj.material) {
        woodMat = obj.material;
      }
      if (obj.name.startsWith('TubeGlow_') && obj.material) {
        filamentMats.push(obj.material);
      }
      if (obj.name.startsWith('Tube_Glass') && obj.material) {
        obj.material.transparent = true;
        obj.material.opacity = 0.24;
        obj.material.roughness = 0.05;
        obj.material.depthWrite = false;
      }
    }
  });

  stageGroup.add(modelRoot);

  // 啟動 Blender 內嵌的 360° 黑膠旋轉動畫
  if (gltf.animations && gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(modelRoot);
    gltf.animations.forEach((clip) => {
      const action = mixer.clipAction(clip);
      action.play();
    });
  }

  metaPill.textContent = `Blender GLB • ${meshes} Meshes • ${Math.round(tris).toLocaleString()} Tris`;
}

function loadTurntableGLB() {
  const loader = new THREE.GLTFLoader();

  // 若直接 Double Click (file://) 開啟，自動解碼內嵌 Base64 GLB（零 CORS 限制）
  if (window.location.protocol === 'file:' && window.EMBEDDED_GLB_BASE64) {
    const bin = atob(window.EMBEDDED_GLB_BASE64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    loader.parse(bytes.buffer, '', onGLBLoaded, (err) => console.error(err));
  } else {
    loader.load(
      './aurelia-turntable.glb',
      onGLBLoaded,
      undefined,
      (err) => {
        console.warn('Direct fetch failed, falling back to embedded GLB:', err);
        if (window.EMBEDDED_GLB_BASE64) {
          const bin = atob(window.EMBEDDED_GLB_BASE64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          loader.parse(bytes.buffer, '', onGLBLoaded);
        }
      }
    );
  }
}

loadTurntableGLB();

// ==========================================
// 4. 鏡頭預設與 360° 拖曳控制
// ==========================================
const CAM_PRESETS = {
  hero: { theta: 0.56, phi: 1.06, radius: 6.4, target: new THREE.Vector3(0.4, 0.55, 0) },
  top: { theta: 0.0, phi: 0.22, radius: 6.2, target: new THREE.Vector3(0.3, 0.6, 0) },
  tubes: { theta: 0.88, phi: 1.18, radius: 3.1, target: new THREE.Vector3(1.55, 1.05, -1.05) },
};

const camCtrl = {
  theta: CAM_PRESETS.hero.theta,
  phi: CAM_PRESETS.hero.phi,
  radius: CAM_PRESETS.hero.radius,
  targetTheta: CAM_PRESETS.hero.theta,
  targetPhi: CAM_PRESETS.hero.phi,
  targetRadius: CAM_PRESETS.hero.radius,
  target: CAM_PRESETS.hero.target.clone(),
  desiredTarget: CAM_PRESETS.hero.target.clone(),
  dragging: false,
  lastX: 0,
  lastY: 0,
};

renderer.domElement.addEventListener('pointerdown', (e) => {
  camCtrl.dragging = true;
  camCtrl.lastX = e.clientX;
  camCtrl.lastY = e.clientY;
});

window.addEventListener('pointermove', (e) => {
  if (!camCtrl.dragging) return;
  camCtrl.targetTheta -= (e.clientX - camCtrl.lastX) * 0.007;
  camCtrl.targetPhi = Math.max(0.18, Math.min(1.48, camCtrl.targetPhi - (e.clientY - camCtrl.lastY) * 0.006));
  camCtrl.lastX = e.clientX;
  camCtrl.lastY = e.clientY;
});

window.addEventListener('pointerup', () => (camCtrl.dragging = false));

renderer.domElement.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    camCtrl.targetRadius = Math.max(2.4, Math.min(12, camCtrl.targetRadius + e.deltaY * 0.005));
  },
  { passive: false }
);

// ==========================================
// 5. UI 互動綁定
// ==========================================
const btnPlay = document.getElementById('btn-play');
btnPlay.addEventListener('click', () => {
  isPlaying = !isPlaying;
  btnPlay.classList.toggle('active', isPlaying);
  btnPlay.textContent = isPlaying ? '⏸ 暫停播放' : '▶ 播放黑膠';
});

const btnArm = document.getElementById('btn-arm');
btnArm.addEventListener('click', () => {
  armDropped = !armDropped;
  btnArm.classList.toggle('active', !armDropped);
  btnArm.textContent = armDropped ? '唱臂：已落針' : '唱臂：已抬起';
});

document.getElementById('rpm-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  document.querySelectorAll('#rpm-btns .btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  rpmSpeed = parseFloat(b.dataset.rpm);
});

const targetWoodColor = new THREE.Color('#3b1f10');
document.getElementById('wood-swatches').addEventListener('click', (e) => {
  const s = e.target.closest('.swatch');
  if (!s) return;
  document.querySelectorAll('#wood-swatches .swatch').forEach((x) => x.classList.remove('active'));
  s.classList.add('active');
  targetWoodColor.set(s.dataset.color);
});

document.getElementById('cam-btns').addEventListener('click', (e) => {
  const b = e.target.closest('.btn');
  if (!b) return;
  document.querySelectorAll('#cam-btns .btn').forEach((x) => x.classList.remove('active'));
  b.classList.add('active');
  const p = CAM_PRESETS[b.dataset.cam];
  if (p) {
    camCtrl.targetTheta = p.theta;
    camCtrl.targetPhi = p.phi;
    camCtrl.targetRadius = p.radius;
    camCtrl.desiredTarget.copy(p.target);
    if (window.innerWidth <= 820) camCtrl.desiredTarget.x = 0;
  }
});

const btnTubes = document.getElementById('btn-tubes');
btnTubes.addEventListener('click', () => {
  tubesOn = !tubesOn;
  btnTubes.classList.toggle('active', tubesOn);
  btnTubes.textContent = tubesOn ? '真空管暖光：開' : '真空管暖光：關';
});

const btnWire = document.getElementById('btn-wire');
btnWire.addEventListener('click', () => {
  wireframeOn = !wireframeOn;
  btnWire.classList.toggle('active', wireframeOn);
  btnWire.textContent = wireframeOn ? 'Blender 線框：開' : 'Blender 線框：關';
  if (modelRoot) {
    modelRoot.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        obj.material.wireframe = wireframeOn;
      }
    });
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  stageGroup.position.x = window.innerWidth > 820 ? 0.75 : 0;
});

// ==========================================
// 6. 主渲染迴圈
// ==========================================
const clock = new THREE.Clock();
let currentSpeed = 1.0;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // 平滑加減速唱片播放（模擬真實轉盤慣性）
  const desiredSpeed = isPlaying && armDropped ? rpmSpeed : 0.0;
  currentSpeed += (desiredSpeed - currentSpeed) * Math.min(dt * 3.5, 1);
  if (mixer) {
    mixer.update(dt * currentSpeed);
  }

  // 唱臂落針 / 抬起平滑動畫
  if (tonearmPivot) {
    const desiredArmRot = armDropped ? tonearmBaseRotY : tonearmBaseRotY - 0.34;
    tonearmPivot.rotation.y += (desiredArmRot - tonearmPivot.rotation.y) * Math.min(dt * 5, 1);
  }

  // 木紋顏色平滑過渡
  if (woodMat) {
    woodMat.color.lerp(targetWoodColor, dt * 6);
  }

  // 真空管暖橘燈絲呼吸光
  const pulse = tubesOn ? 2.2 + Math.sin(t * 3.2) * 0.25 : 0.0;
  tubeLight.intensity += (pulse - tubeLight.intensity) * Math.min(dt * 6, 1);
  filamentMats.forEach((m) => {
    const targetEm = tubesOn ? 1.8 : 0.0;
    m.emissiveIntensity += (targetEm - m.emissiveIntensity) * Math.min(dt * 6, 1);
  });

  // 相機平滑阻尼
  const damp = Math.min(dt * 6, 1);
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

  dust.rotation.y += dt * 0.03;

  renderer.render(scene, camera);
}

animate();
