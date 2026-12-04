// 主目錄頁輕量 3D 星空背景（跟隨滑鼠微幅視差）
const container = document.getElementById('bg-canvas');
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(
  60,
  window.innerWidth / window.innerHeight,
  0.1,
  100
);
camera.position.z = 8;

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
container.appendChild(renderer.domElement);

// 星空粒子
const count = 900;
const positions = new Float32Array(count * 3);
for (let i = 0; i < count; i++) {
  positions[i * 3] = (Math.random() - 0.5) * 28;
  positions[i * 3 + 1] = (Math.random() - 0.5) * 18;
  positions[i * 3 + 2] = (Math.random() - 0.5) * 18 - 2;
}
const geo = new THREE.BufferGeometry();
geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

const mat = new THREE.PointsMaterial({
  color: 0x38f2ff,
  size: 0.055,
  transparent: true,
  opacity: 0.55,
});
const stars = new THREE.Points(geo, mat);
scene.add(stars);

// 背景幾何裝飾
const knot = new THREE.Mesh(
  new THREE.TorusKnotGeometry(2.6, 0.5, 96, 16),
  new THREE.MeshBasicMaterial({
    color: 0x7b2ff7,
    wireframe: true,
    transparent: true,
    opacity: 0.08,
  })
);
knot.position.set(4.5, 0.6, -4);
scene.add(knot);

let mouseX = 0;
let mouseY = 0;
window.addEventListener('pointermove', (e) => {
  mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
  mouseY = (e.clientY / window.innerHeight - 0.5) * 2;
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();

  stars.rotation.y += dt * 0.025;
  knot.rotation.x += dt * 0.08;
  knot.rotation.y += dt * 0.1;

  camera.position.x += (mouseX * 0.6 - camera.position.x) * 0.04;
  camera.position.y += (-mouseY * 0.4 - camera.position.y) * 0.04;
  camera.lookAt(0, 0, 0);

  renderer.render(scene, camera);
}
animate();
