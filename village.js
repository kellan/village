// ABOUTME: vanilla Three.js prototype for tethered organic village generation
// ABOUTME: ported from TetheredVillage.jsx — no framework, single render loop

import * as THREE from "three";
import { OrbitControls } from "https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js";

// ---------- Palette: warm paper-diorama ----------
const PALETTE = {
  sky: "#f4ead5",
  ground: "#c8c39a",
  groundDark: "#a8a37a",
  path: "#e6d7a8",
  pathEdge: "#b8a374",
  water: "#a8c8d8",
  mushroomCap: "#c8584a",
  mushroomSpot: "#f4ead5",
  mushroomStem: "#f0e4c8",
  thatch: "#c89858",
  thatchDark: "#a07840",
  cottage: "#e8d4a0",
  cottageRoof: "#8c5a3c",
  tent: "#d4b888",
  tentDark: "#a89060",
  vineGreen: "#7a9858",
  vineDark: "#5a7838",
  leaf: "#8cb070",
};

// ---------- Seeded RNG so regenerate is reproducible per seed ----------
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Poisson-disk-ish scattered placement ----------
function scatterPoints(rng, count, radius, minDist) {
  const points = [];
  let attempts = 0;
  const maxAttempts = count * 200;
  while (points.length < count && attempts < maxAttempts) {
    attempts++;
    const r = Math.sqrt(rng()) * radius;
    const theta = rng() * Math.PI * 2;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;
    let ok = true;
    for (const p of points) {
      const dx = p.x - x;
      const dz = p.z - z;
      if (dx * dx + dz * dz < minDist * minDist) {
        ok = false;
        break;
      }
    }
    if (ok) points.push({ x, z });
  }
  return points;
}

// ---------- Building types ----------
const BUILDERS = {
  mushroom(rng) {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.22, 0.5, 12),
      new THREE.MeshLambertMaterial({ color: PALETTE.mushroomStem })
    );
    stem.position.y = 0.25;
    stem.castShadow = true;
    g.add(stem);
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshLambertMaterial({ color: PALETTE.mushroomCap })
    );
    cap.position.y = 0.5;
    cap.scale.y = 0.7;
    cap.castShadow = true;
    g.add(cap);
    for (let i = 0; i < 5; i++) {
      const spot = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 8, 6),
        new THREE.MeshLambertMaterial({ color: PALETTE.mushroomSpot })
      );
      const theta = rng() * Math.PI * 2;
      const r = 0.2 + rng() * 0.18;
      spot.position.set(Math.cos(theta) * r, 0.6, Math.sin(theta) * r);
      g.add(spot);
    }
    g.userData.icon = "🍜";
    return g;
  },
  cottage(rng) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.45, 0.5),
      new THREE.MeshLambertMaterial({ color: PALETTE.cottage })
    );
    body.position.y = 0.225;
    body.castShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.35, 4),
      new THREE.MeshLambertMaterial({ color: PALETTE.cottageRoof })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.62;
    roof.castShadow = true;
    g.add(roof);
    g.userData.icon = "🔨";
    return g;
  },
  hut(rng) {
    const g = new THREE.Group();
    for (const [x, z] of [
      [-0.18, -0.18],
      [0.18, -0.18],
      [-0.18, 0.18],
      [0.18, 0.18],
    ]) {
      const stilt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025, 0.025, 0.2, 6),
        new THREE.MeshLambertMaterial({ color: PALETTE.thatchDark })
      );
      stilt.position.set(x, 0.1, z);
      g.add(stilt);
    }
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.35, 0.45),
      new THREE.MeshLambertMaterial({ color: PALETTE.cottage })
    );
    body.position.y = 0.38;
    body.castShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 0.3, 8),
      new THREE.MeshLambertMaterial({ color: PALETTE.thatch })
    );
    roof.position.y = 0.72;
    roof.castShadow = true;
    g.add(roof);
    g.userData.icon = "💤";
    return g;
  },
  tent(rng) {
    const g = new THREE.Group();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.32, 0.7, 8),
      new THREE.MeshLambertMaterial({ color: PALETTE.tent })
    );
    cone.position.y = 0.35;
    cone.castShadow = true;
    g.add(cone);
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.7, 0.34),
      new THREE.MeshLambertMaterial({ color: PALETTE.tentDark })
    );
    stripe.position.y = 0.35;
    g.add(stripe);
    g.userData.icon = "🍇";
    return g;
  },
  vinedCottage(rng) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.5, 0.45),
      new THREE.MeshLambertMaterial({ color: PALETTE.cottage })
    );
    body.position.y = 0.25;
    body.castShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(0.38, 0.4, 4),
      new THREE.MeshLambertMaterial({ color: PALETTE.cottageRoof })
    );
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 0.7;
    roof.castShadow = true;
    g.add(roof);
    g.userData.icon = "🍓";
    return g;
  },
};

const BUILDING_KINDS = Object.keys(BUILDERS);

// ---------- Paths: Catmull-Rom curve through midpoints, with noise ----------
function buildPathMesh(points, options = {}) {
  const {
    width = 0.18,
    segments = 64,
    color = PALETTE.path,
    edgeColor = PALETTE.pathEdge,
  } = options;
  if (points.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p.x, 0.012, p.z)),
    false,
    "catmullrom",
    0.35
  );
  const samples = curve.getPoints(segments);

  const verts = [];
  const idx = [];
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const next = samples[Math.min(i + 1, samples.length - 1)];
    const prev = samples[Math.max(i - 1, 0)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    const nx = -tz / tl;
    const nz = tx / tl;
    const w = width * (0.85 + 0.3 * Math.sin(i * 0.6));
    verts.push(p.x + nx * w, p.y, p.z + nz * w);
    verts.push(p.x - nx * w, p.y, p.z - nz * w);
  }
  for (let i = 0; i < samples.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geom.setIndex(idx);
  geom.computeVertexNormals();

  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.renderOrder = 1;

  const edgeGeom = new THREE.BufferGeometry().setFromPoints(samples);
  const edgeMat = new THREE.LineBasicMaterial({ color: edgeColor });
  const edge = new THREE.Line(edgeGeom, edgeMat);
  edge.position.y = 0.001;

  const group = new THREE.Group();
  group.add(mesh);
  group.add(edge);
  return group;
}

function computePathSegments(buildings, rng) {
  const segments = [];
  const seen = new Set();
  for (let i = 0; i < buildings.length; i++) {
    const others = buildings
      .map((b, j) => ({ j, d: Math.hypot(b.x - buildings[i].x, b.z - buildings[i].z) }))
      .filter((o) => o.j !== i)
      .sort((a, b) => a.d - b.d)
      .slice(0, 2);

    for (const o of others) {
      const key = i < o.j ? `${i}-${o.j}` : `${o.j}-${i}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const a = buildings[i];
      const b = buildings[o.j];
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const bend = (rng() - 0.5) * len * 0.4;
      const points = [
        { x: a.x, z: a.z },
        { x: mx + nx * bend, z: mz + nz * bend },
        { x: b.x, z: b.z },
      ];
      segments.push(points);
    }
  }
  return segments;
}

// ---------- Terrain: a plane that bulges up under each building ----------
function buildTerrain(buildings) {
  const size = 12;
  const res = 80;
  const geom = new THREE.PlaneGeometry(size, size, res, res);
  geom.rotateX(-Math.PI / 2);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let h = 0;
    for (const b of buildings) {
      const d = Math.hypot(x - b.x, z - b.z);
      h += 0.18 * Math.exp(-(d * d) / 0.6);
    }
    h += 0.02 * Math.sin(x * 1.7) * Math.cos(z * 1.3);
    pos.setY(i, h);
  }
  geom.computeVertexNormals();
  const mat = new THREE.MeshLambertMaterial({ color: PALETTE.ground, flatShading: false });
  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  return mesh;
}

// ---------- Growth: small plants scattered near buildings ----------
function buildGrowth(buildings, rng) {
  const group = new THREE.Group();
  for (const b of buildings) {
    const tufts = 4 + Math.floor(rng() * 5);
    for (let i = 0; i < tufts; i++) {
      const r = 0.35 + rng() * 0.35;
      const theta = rng() * Math.PI * 2;
      const tuft = new THREE.Mesh(
        new THREE.SphereGeometry(0.04 + rng() * 0.04, 6, 4),
        new THREE.MeshLambertMaterial({ color: rng() < 0.5 ? PALETTE.leaf : PALETTE.vineGreen })
      );
      tuft.position.set(b.x + Math.cos(theta) * r, 0.04, b.z + Math.sin(theta) * r);
      group.add(tuft);
    }
  }
  return group;
}

// =====================================================================

const mount = document.getElementById("canvas-mount");
const labelsContainer = document.getElementById("labels");
const width = mount.clientWidth;
const height = mount.clientHeight;

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.sky);
scene.fog = new THREE.Fog(PALETTE.sky, 8, 18);

const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
camera.position.set(5, 5.5, 6);
camera.lookAt(0, 0, 0);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(width, height);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
mount.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 3;
controls.maxDistance = 14;
controls.maxPolarAngle = Math.PI * 0.49; // keep camera above the ground

const ambient = new THREE.AmbientLight(0xfff4d8, 0.6);
scene.add(ambient);
const sun = new THREE.DirectionalLight(0xfff0c8, 0.9);
sun.position.set(4, 8, 3);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -8;
sun.shadow.camera.right = 8;
sun.shadow.camera.top = 8;
sun.shadow.camera.bottom = -8;
scene.add(sun);

// Mutable scene state
const state = {
  seed: 1,
  count: 6,
  showLabels: false,
  buildingGroups: [],
  terrain: null,
  pathGroup: null,
  growth: null,
};

// Drag interaction
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let dragging = null;
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const dragPoint = new THREE.Vector3();

function onPointerDown(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(state.buildingGroups, true);
  if (hits.length > 0) {
    let obj = hits[0].object;
    while (obj.parent && !obj.userData.isBuilding) obj = obj.parent;
    if (obj.userData.isBuilding) {
      dragging = obj;
      controls.enabled = false;
      renderer.domElement.style.cursor = "grabbing";
    }
  }
}
function onPointerMove(e) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (dragging) {
    raycaster.ray.intersectPlane(groundPlane, dragPoint);
    dragging.position.x = dragPoint.x;
    dragging.position.z = dragPoint.z;
    dragging.userData.coord.x = dragPoint.x;
    dragging.userData.coord.z = dragPoint.z;
    rebuildDerived();
  } else {
    const hits = raycaster.intersectObjects(state.buildingGroups, true);
    renderer.domElement.style.cursor = hits.length > 0 ? "grab" : "default";
  }
}
function onPointerUp() {
  dragging = null;
  controls.enabled = true;
  renderer.domElement.style.cursor = "default";
}
renderer.domElement.addEventListener("pointerdown", onPointerDown);
renderer.domElement.addEventListener("pointermove", onPointerMove);
window.addEventListener("pointerup", onPointerUp);

function onResize() {
  const w = mount.clientWidth;
  const h = mount.clientHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}
window.addEventListener("resize", onResize);

function rebuildDerived() {
  if (state.terrain) scene.remove(state.terrain);
  if (state.pathGroup) scene.remove(state.pathGroup);
  if (state.growth) scene.remove(state.growth);

  const coords = state.buildingGroups.map((g) => g.userData.coord);

  const terrain = buildTerrain(coords);
  scene.add(terrain);
  state.terrain = terrain;

  const pathGroup = new THREE.Group();
  const rng = mulberry32(state.seed + 9999);
  for (const seg of computePathSegments(coords, rng)) {
    const m = buildPathMesh(seg);
    if (m) pathGroup.add(m);
  }
  scene.add(pathGroup);
  state.pathGroup = pathGroup;

  const growth = buildGrowth(coords, mulberry32(state.seed + 7777));
  scene.add(growth);
  state.growth = growth;

  for (const g of state.buildingGroups) {
    const c = g.userData.coord;
    let h = 0;
    for (const b of coords) {
      const d = Math.hypot(c.x - b.x, c.z - b.z);
      h += 0.18 * Math.exp(-(d * d) / 0.6);
    }
    g.position.y = h;
  }
}

function rebuildBuildings() {
  for (const g of state.buildingGroups) scene.remove(g);
  const rng = mulberry32(state.seed);
  const coords = scatterPoints(rng, state.count, 3.2, 1.4);

  // Guarantee one of each building kind when there's room; otherwise
  // pick distinct kinds (no duplicates) up to the slot count.
  const kinds = [];
  if (coords.length >= BUILDING_KINDS.length) {
    kinds.push(...BUILDING_KINDS);
    while (kinds.length < coords.length) {
      kinds.push(BUILDING_KINDS[Math.floor(rng() * BUILDING_KINDS.length)]);
    }
  } else {
    const pool = [...BUILDING_KINDS];
    while (kinds.length < coords.length) {
      const idx = Math.floor(rng() * pool.length);
      kinds.push(pool.splice(idx, 1)[0]);
    }
  }
  // Shuffle so guaranteed kinds don't always land in the first N slots.
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
  }

  const buildingGroups = [];
  for (let i = 0; i < coords.length; i++) {
    const g = BUILDERS[kinds[i]](rng);
    g.userData.isBuilding = true;
    g.userData.coord = { x: coords[i].x, z: coords[i].z };
    g.position.set(coords[i].x, 0, coords[i].z);
    g.rotation.y = (rng() - 0.5) * 0.7;
    scene.add(g);
    buildingGroups.push(g);
  }
  state.buildingGroups = buildingGroups;
  rebuildDerived();
}

// ---------- Controls ----------
const seedInput = document.getElementById("seed-input");
const seedBump = document.getElementById("seed-bump");
const countInput = document.getElementById("count-input");
const countDisplay = document.getElementById("count-display");
const labelsToggle = document.getElementById("labels-toggle");

seedInput.addEventListener("input", (e) => {
  state.seed = parseInt(e.target.value) || 0;
  rebuildBuildings();
});
seedBump.addEventListener("click", () => {
  state.seed += 1;
  seedInput.value = state.seed;
  rebuildBuildings();
});
countInput.addEventListener("input", (e) => {
  state.count = parseInt(e.target.value);
  countDisplay.textContent = state.count;
  rebuildBuildings();
});
labelsToggle.addEventListener("click", () => {
  state.showLabels = !state.showLabels;
  labelsToggle.textContent = state.showLabels ? "hide" : "show";
});

// ---------- Labels overlay ----------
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
    labelsContainer.appendChild(el);
    labelEls.push({ el, icon });
  }
  while (labelEls.length > n) {
    const { el } = labelEls.pop();
    labelsContainer.removeChild(el);
  }
}

// ---------- Initial build + render loop ----------
rebuildBuildings();

function loop() {
  syncLabelCount(state.showLabels ? state.buildingGroups.length : 0);
  if (state.showLabels) {
    const w = renderer.domElement.clientWidth;
    const h = renderer.domElement.clientHeight;
    for (let i = 0; i < state.buildingGroups.length; i++) {
      const g = state.buildingGroups[i];
      const v = new THREE.Vector3(g.position.x, g.position.y + 1.0, g.position.z);
      v.project(camera);
      const sx = (v.x * 0.5 + 0.5) * w;
      const sy = (-v.y * 0.5 + 0.5) * h;
      const entry = labelEls[i];
      entry.el.style.transform = `translate(-50%, -100%) translate(${sx}px, ${sy}px)`;
      entry.icon.textContent = g.userData.icon;
    }
  }
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();
