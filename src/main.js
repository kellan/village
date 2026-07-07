// ABOUTME: entry point — scene, camera, lights, drag-to-retether interaction,
// ABOUTME: speech-bubble labels, chimney smoke, and the control panel wiring

import * as THREE from "three";
import { OrbitControls } from "../vendor/OrbitControls.js";
import { PALETTE } from "./palette.js";
import { Village } from "./village.js";

const mount = document.getElementById("canvas-mount");
const labelsContainer = document.getElementById("labels");

// --- Renderer / scene / camera ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.sky);
scene.fog = new THREE.Fog(PALETTE.sky, 18, 40);

const camera = new THREE.PerspectiveCamera(36, mount.clientWidth / mount.clientHeight, 0.1, 100);
// Pull back on narrow (portrait/phone) screens so the island fits the frame.
const fit = Math.pow(Math.max(1, 1.2 / camera.aspect), 0.75);
camera.position.set(8.2 * fit, 7.2 * fit, 10.2 * fit);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(mount.clientWidth, mount.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.2, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 4.5;
controls.maxDistance = 24;
controls.maxPolarAngle = Math.PI * 0.46;

// --- Warm afternoon light ---
scene.add(new THREE.HemisphereLight(0xfff2d8, 0xb8a878, 0.85));
const sun = new THREE.DirectionalLight(0xffeecb, 1.9);
sun.position.set(6, 10, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -9;
sun.shadow.camera.right = 9;
sun.shadow.camera.top = 9;
sun.shadow.camera.bottom = -9;
sun.shadow.bias = -0.0004;
scene.add(sun);

// --- State + village lifecycle ---
const state = {
  seed: 1,
  count: 6,
  showLabels: true,
  village: null,
};

function regenerate() {
  if (state.village) state.village.dispose();
  state.village = new Village(scene, state.seed, state.count);
  syncLabelCount(0); // force label rebuild for new building set
  hidePicker();
}

// --- Chimney smoke: a small pool of puffs looping upward ---
const smokeMat = new THREE.MeshLambertMaterial({
  color: PALETTE.smoke,
  transparent: true,
  opacity: 0.85,
});
const smokeGeom = new THREE.SphereGeometry(0.05, 8, 6);
const PUFFS_PER_CHIMNEY = 3;
const smokePool = [];
for (let i = 0; i < 12; i++) {
  const puff = new THREE.Mesh(smokeGeom, smokeMat);
  puff.visible = false;
  scene.add(puff);
  smokePool.push(puff);
}
const anchorWorld = new THREE.Vector3();

function updateSmoke(t) {
  const anchors = state.village ? state.village.smokeAnchors : [];
  let puffIdx = 0;
  for (let a = 0; a < anchors.length; a++) {
    const { building, local } = anchors[a];
    anchorWorld.copy(local);
    building.localToWorld(anchorWorld);
    for (let i = 0; i < PUFFS_PER_CHIMNEY && puffIdx < smokePool.length; i++, puffIdx++) {
      const puff = smokePool[puffIdx];
      const phase = ((t * 0.25 + i / PUFFS_PER_CHIMNEY + a * 0.37) % 1 + 1) % 1;
      puff.visible = true;
      puff.position.set(
        anchorWorld.x + Math.sin(t * 1.7 + i * 2.1) * 0.05 * phase,
        anchorWorld.y + phase * 0.55,
        anchorWorld.z + Math.cos(t * 1.3 + i * 1.7) * 0.05 * phase
      );
      const s = 0.5 + phase * 1.1;
      puff.scale.set(s, s, s);
    }
  }
  for (; puffIdx < smokePool.length; puffIdx++) smokePool[puffIdx].visible = false;
}

// --- Drag-to-retether ---
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const dragPoint = new THREE.Vector3();
let dragging = null;

function setPointer(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
}

function pickBuilding() {
  if (!state.village) return null;
  const hits = raycaster.intersectObjects(state.village.buildings, true);
  if (!hits.length) return null;
  let obj = hits[0].object;
  while (obj.parent && !obj.userData.isBuilding) obj = obj.parent;
  return obj.userData.isBuilding ? obj : null;
}

renderer.domElement.addEventListener("pointerdown", (e) => {
  setPointer(e);
  const hit = pickBuilding();
  if (hit) {
    dragging = hit;
    controls.enabled = false;
    renderer.domElement.style.cursor = "grabbing";
    // Drag on the horizontal plane at the building's current height.
    groundPlane.constant = -hit.position.y;
  }
});

renderer.domElement.addEventListener("pointermove", (e) => {
  setPointer(e);
  if (dragging) {
    if (raycaster.ray.intersectPlane(groundPlane, dragPoint)) {
      const { x, z } = state.village.constrain(dragPoint.x, dragPoint.z);
      dragging.userData.coord.x = x;
      dragging.userData.coord.z = z;
      state.village.retether();
    }
  } else {
    renderer.domElement.style.cursor = pickBuilding() ? "grab" : "default";
  }
});

window.addEventListener("pointerup", () => {
  dragging = null;
  controls.enabled = true;
  renderer.domElement.style.cursor = "default";
});

// --- Speech-bubble labels (matching the sketch's floating icons) ---
// Tapping a bubble opens a picker to reassign that building's icon —
// handy for trying out different shop/role concepts.
const ICON_CHOICES = [
  "🍜", "🔨", "💤", "🍓", "🍇", "🐟",
  "🍞", "🧪", "📚", "⚔️", "🏹", "🎣",
  "🕯️", "🎵", "💰", "🛡️", "⭐", "🌙",
];
const picker = document.getElementById("icon-picker");
let pickerTarget = null; // building whose icon is being edited

for (const emoji of ICON_CHOICES) {
  const btn = document.createElement("button");
  btn.textContent = emoji;
  btn.addEventListener("click", () => {
    if (pickerTarget) pickerTarget.userData.icon = emoji;
    hidePicker();
  });
  picker.appendChild(btn);
}

function hidePicker() {
  picker.style.display = "none";
  pickerTarget = null;
}

function showPicker(building, x, y) {
  pickerTarget = building;
  picker.style.display = "grid";
  const rect = picker.getBoundingClientRect();
  picker.style.left = `${Math.min(Math.max(8, x - rect.width / 2), window.innerWidth - rect.width - 8)}px`;
  picker.style.top = `${Math.max(8, y - rect.height - 14)}px`;
}

window.addEventListener("pointerdown", (e) => {
  if (picker.style.display !== "none" && !picker.contains(e.target)) hidePicker();
});

const labelEls = [];

function syncLabelCount(n) {
  while (labelEls.length < n) {
    const el = document.createElement("div");
    el.className = "label";
    const icon = document.createElement("span");
    icon.className = "label-icon";
    const tail = document.createElement("span");
    tail.className = "label-tail";
    el.appendChild(icon);
    el.appendChild(tail);
    const entry = { el, icon };
    el.addEventListener("click", (e) => {
      const i = labelEls.indexOf(entry);
      const buildings = state.village ? state.village.buildings : [];
      if (i >= 0 && i < buildings.length) {
        showPicker(buildings[i], e.clientX, e.clientY);
        e.stopPropagation();
      }
    });
    labelsContainer.appendChild(el);
    labelEls.push(entry);
  }
  while (labelEls.length > n) {
    labelsContainer.removeChild(labelEls.pop().el);
  }
}

const labelWorld = new THREE.Vector3();

function updateLabels(t) {
  const buildings = state.village ? state.village.buildings : [];
  syncLabelCount(state.showLabels ? buildings.length : 0);
  if (!state.showLabels) return;
  const w = renderer.domElement.clientWidth;
  const h = renderer.domElement.clientHeight;
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    const bob = Math.sin(t * 1.6 + i * 1.3) * 0.04;
    labelWorld.set(b.position.x, b.position.y + 1.15 + bob, b.position.z);
    labelWorld.project(camera);
    const entry = labelEls[i];
    if (labelWorld.z > 1) {
      entry.el.style.display = "none";
      continue;
    }
    entry.el.style.display = "";
    const sx = (labelWorld.x * 0.5 + 0.5) * w;
    const sy = (-labelWorld.y * 0.5 + 0.5) * h;
    entry.el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
    entry.icon.textContent = b.userData.icon;
  }
}

// --- Panel wiring ---
const seedInput = document.getElementById("seed-input");
const seedBump = document.getElementById("seed-bump");
const countInput = document.getElementById("count-input");
const countDisplay = document.getElementById("count-display");
const labelsToggle = document.getElementById("labels-toggle");
const sketchToggle = document.getElementById("sketch-toggle");
const sketchOverlay = document.getElementById("sketch-overlay");

seedInput.addEventListener("input", (e) => {
  state.seed = parseInt(e.target.value, 10) || 0;
  regenerate();
});
seedBump.addEventListener("click", () => {
  state.seed += 1;
  seedInput.value = state.seed;
  regenerate();
});
countInput.addEventListener("input", (e) => {
  state.count = parseInt(e.target.value, 10);
  countDisplay.textContent = state.count;
  regenerate();
});
labelsToggle.addEventListener("click", () => {
  state.showLabels = !state.showLabels;
  labelsToggle.textContent = state.showLabels ? "hide" : "show";
});
sketchToggle.addEventListener("click", () => {
  const showing = getComputedStyle(sketchOverlay).display !== "none";
  sketchOverlay.style.display = showing ? "none" : "block";
  sketchToggle.textContent = showing ? "show" : "hide";
});

window.addEventListener("resize", () => {
  camera.aspect = mount.clientWidth / mount.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(mount.clientWidth, mount.clientHeight);
});

// --- Go ---
regenerate();
window.__village = { state, camera, renderer }; // debug/testing handle

const clock = new THREE.Clock();
function loop() {
  const t = clock.getElapsedTime();
  updateLabels(t);
  updateSmoke(t);
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();
