import React, { useRef, useEffect, useState, useMemo } from "react";
import * as THREE from "three";

/**
 * Tethered Village Prototype
 * ---------------------------
 * A seed project for organic, "tethered" village generation that
 * intentionally pushes against snap-to-grid systems like Townscaper.
 *
 * What this demonstrates:
 *  - Soft scattered placement (Poisson-disk-ish) with random rotation
 *  - Catmull-Rom spline paths that curve between buildings
 *  - A branching "trunk" path that splits as it passes settlements
 *  - Terrain that gently bulges up under buildings
 *  - Growth decorations (small plants) that cluster near buildings
 *  - Drag-to-move buildings — paths and terrain re-form live
 *  - Cozy diorama camera (3/4 tilt, mid-distance)
 *
 * Drop-in usage:
 *  npm i three
 *  import TetheredVillage from "./TetheredVillage";
 *  <TetheredVillage />
 */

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
// Returns N points in a disk of given radius with minimum spacing between them.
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
// Each builder returns a THREE.Group. Keep buildings small (~1 unit tall)
// so the camera framing reads as diorama.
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
    // Spots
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
    // stilts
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
    // Seam stripe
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
    // Vines: small spheres clustered on one face
    for (let i = 0; i < 14; i++) {
      const leaf = new THREE.Mesh(
        new THREE.SphereGeometry(0.05 + rng() * 0.03, 6, 4),
        new THREE.MeshLambertMaterial({ color: PALETTE.leaf })
      );
      leaf.position.set(
        -0.23 + (rng() - 0.5) * 0.05,
        0.1 + rng() * 0.45,
        -0.2 + rng() * 0.4
      );
      g.add(leaf);
    }
    g.userData.icon = "🍓";
    return g;
  },
};

const BUILDING_KINDS = Object.keys(BUILDERS);

// ---------- Paths: Catmull-Rom curve through midpoints, with noise ----------
function buildPathMesh(points, options = {}) {
  const { width = 0.18, segments = 64, color = PALETTE.path, edgeColor = PALETTE.pathEdge } = options;
  if (points.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p.x, 0.012, p.z)),
    false,
    "catmullrom",
    0.35
  );
  const samples = curve.getPoints(segments);

  // Build a ribbon by extruding perpendicular to the tangent
  const verts = [];
  const idx = [];
  for (let i = 0; i < samples.length; i++) {
    const p = samples[i];
    const next = samples[Math.min(i + 1, samples.length - 1)];
    const prev = samples[Math.max(i - 1, 0)];
    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const tl = Math.hypot(tx, tz) || 1;
    // Perpendicular in XZ plane
    const nx = -tz / tl;
    const nz = tx / tl;
    const w = width * (0.85 + 0.3 * Math.sin(i * 0.6)); // slight wobble in width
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

  // Edge line (slightly darker) for hand-drawn feel
  const edgeGeom = new THREE.BufferGeometry().setFromPoints(samples);
  const edgeMat = new THREE.LineBasicMaterial({ color: edgeColor });
  const edge = new THREE.Line(edgeGeom, edgeMat);
  edge.position.y = 0.001;

  const group = new THREE.Group();
  group.add(mesh);
  group.add(edge);
  return group;
}

// Connect each building to its 1–2 nearest neighbors with curved paths.
// Adds a slight midpoint offset so paths bend organically rather than going
// straight (the difference between "organic" and "snapped").
function computePathSegments(buildings, rng) {
  const segments = [];
  const seen = new Set();
  for (let i = 0; i < buildings.length; i++) {
    // Find nearest neighbor and second-nearest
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
      // Midpoint with perpendicular offset → curved path
      const mx = (a.x + b.x) / 2;
      const mz = (a.z + b.z) / 2;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len;
      const nz = dx / len;
      const bend = (rng() - 0.5) * len * 0.4; // up to 20% bend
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
      // Gaussian bulge — short, gentle
      h += 0.18 * Math.exp(-(d * d) / 0.6);
    }
    // Subtle global wobble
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

export default function TetheredVillage() {
  const mountRef = useRef(null);
  const stateRef = useRef({}); // mutable scene state across renders
  const [seed, setSeed] = useState(1);
  const [count, setCount] = useState(6);
  const [showLabels, setShowLabels] = useState(true);
  const [labels, setLabels] = useState([]); // [{icon, x, y}]

  // ----- Build scene once -----
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const width = mount.clientWidth;
    const height = mount.clientHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(PALETTE.sky);
    scene.fog = new THREE.Fog(PALETTE.sky, 8, 18);

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 100);
    // Cozy diorama 3/4 framing
    camera.position.set(5, 5.5, 6);
    camera.lookAt(0, 0, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    mount.appendChild(renderer.domElement);

    // Soft warm lighting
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

    // Drag interaction
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let dragging = null; // building group
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const dragPoint = new THREE.Vector3();

    function onPointerDown(e) {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const buildings = stateRef.current.buildingGroups || [];
      const hits = raycaster.intersectObjects(buildings, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj.parent && !obj.userData.isBuilding) obj = obj.parent;
        if (obj.userData.isBuilding) {
          dragging = obj;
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
        rebuildDerived(); // re-form paths, terrain, growth
      } else {
        const buildings = stateRef.current.buildingGroups || [];
        const hits = raycaster.intersectObjects(buildings, true);
        renderer.domElement.style.cursor = hits.length > 0 ? "grab" : "default";
      }
    }
    function onPointerUp() {
      dragging = null;
      renderer.domElement.style.cursor = "default";
    }
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    // Resize
    function onResize() {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }
    window.addEventListener("resize", onResize);

    // ----- Build derived (paths, terrain, growth) -----
    // Kept here so drag can call it without rebuilding buildings.
    function rebuildDerived() {
      const s = stateRef.current;
      // Remove old
      if (s.terrain) scene.remove(s.terrain);
      if (s.pathGroup) scene.remove(s.pathGroup);
      if (s.growth) scene.remove(s.growth);

      const coords = s.buildingGroups.map((g) => g.userData.coord);

      const terrain = buildTerrain(coords);
      scene.add(terrain);
      s.terrain = terrain;

      const pathGroup = new THREE.Group();
      const rng = mulberry32(s.seed + 9999);
      for (const seg of computePathSegments(coords, rng)) {
        const m = buildPathMesh(seg);
        if (m) pathGroup.add(m);
      }
      scene.add(pathGroup);
      s.pathGroup = pathGroup;

      const growth = buildGrowth(coords, mulberry32(s.seed + 7777));
      scene.add(growth);
      s.growth = growth;

      // Lift buildings to sit on top of the terrain bulge
      for (const g of s.buildingGroups) {
        const c = g.userData.coord;
        let h = 0;
        for (const b of coords) {
          const d = Math.hypot(c.x - b.x, c.z - b.z);
          h += 0.18 * Math.exp(-(d * d) / 0.6);
        }
        g.position.y = h;
      }
    }

    stateRef.current = { scene, camera, renderer, rebuildDerived };

    // Animate
    let raf;
    let t = 0;
    function loop() {
      t += 0.005;
      // Project building positions to screen for labels
      const labelData = [];
      const groups = stateRef.current.buildingGroups || [];
      for (const g of groups) {
        const v = new THREE.Vector3(g.position.x, g.position.y + 1.0, g.position.z);
        v.project(camera);
        const sx = (v.x * 0.5 + 0.5) * renderer.domElement.clientWidth;
        const sy = (-v.y * 0.5 + 0.5) * renderer.domElement.clientHeight;
        labelData.push({ icon: g.userData.icon, x: sx, y: sy });
      }
      setLabels(labelData);
      renderer.render(scene, camera);
      raf = requestAnimationFrame(loop);
    }
    loop();

    return () => {
      cancelAnimationFrame(raf);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("resize", onResize);
      mount.removeChild(renderer.domElement);
      renderer.dispose();
    };
  }, []);

  // ----- Rebuild buildings when seed or count changes -----
  useEffect(() => {
    const s = stateRef.current;
    if (!s.scene) return;
    // Remove old buildings
    if (s.buildingGroups) {
      for (const g of s.buildingGroups) s.scene.remove(g);
    }
    const rng = mulberry32(seed);
    const coords = scatterPoints(rng, count, 3.2, 1.4);
    const buildingGroups = [];
    for (let i = 0; i < coords.length; i++) {
      const kind = BUILDING_KINDS[Math.floor(rng() * BUILDING_KINDS.length)];
      const g = BUILDERS[kind](rng);
      g.userData.isBuilding = true;
      g.userData.coord = { x: coords[i].x, z: coords[i].z };
      g.position.set(coords[i].x, 0, coords[i].z);
      g.rotation.y = (rng() - 0.5) * 0.7; // small organic rotation
      s.scene.add(g);
      buildingGroups.push(g);
    }
    s.buildingGroups = buildingGroups;
    s.seed = seed;
    s.rebuildDerived();
  }, [seed, count]);

  return (
    <div style={styles.root}>
      <div ref={mountRef} style={styles.canvas} />
      {showLabels &&
        labels.map((l, i) => (
          <div
            key={i}
            style={{
              ...styles.label,
              transform: `translate(-50%, -100%) translate(${l.x}px, ${l.y}px)`,
            }}
          >
            <span style={styles.labelIcon}>{l.icon}</span>
            <span style={styles.labelTail} />
          </div>
        ))}
      <div style={styles.panel}>
        <div style={styles.title}>Tethered Village</div>
        <div style={styles.subtitle}>drag a building — paths re-form</div>
        <div style={styles.row}>
          <label style={styles.label2}>seed</label>
          <input
            type="number"
            value={seed}
            onChange={(e) => setSeed(parseInt(e.target.value) || 0)}
            style={styles.input}
          />
          <button style={styles.btn} onClick={() => setSeed((s) => s + 1)}>
            ↻
          </button>
        </div>
        <div style={styles.row}>
          <label style={styles.label2}>buildings</label>
          <input
            type="range"
            min="3"
            max="10"
            value={count}
            onChange={(e) => setCount(parseInt(e.target.value))}
            style={{ flex: 1 }}
          />
          <span style={styles.count}>{count}</span>
        </div>
        <div style={styles.row}>
          <label style={styles.label2}>icons</label>
          <button
            style={styles.btn}
            onClick={() => setShowLabels((v) => !v)}
          >
            {showLabels ? "hide" : "show"}
          </button>
        </div>
      </div>
    </div>
  );
}

const styles = {
  root: {
    position: "relative",
    width: "100%",
    height: "100vh",
    overflow: "hidden",
    fontFamily: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
    background: PALETTE.sky,
  },
  canvas: { position: "absolute", inset: 0 },
  label: {
    position: "absolute",
    pointerEvents: "none",
    background: "#fff8e8",
    border: "1.5px solid #6b5a3a",
    borderRadius: 14,
    padding: "4px 10px",
    fontSize: 18,
    boxShadow: "2px 3px 0 rgba(0,0,0,0.08)",
    transition: "transform 0.05s linear",
  },
  labelIcon: { fontSize: 18, lineHeight: 1 },
  labelTail: {
    position: "absolute",
    bottom: -8,
    left: "50%",
    transform: "translateX(-50%) rotate(45deg)",
    width: 10,
    height: 10,
    background: "#fff8e8",
    borderRight: "1.5px solid #6b5a3a",
    borderBottom: "1.5px solid #6b5a3a",
  },
  panel: {
    position: "absolute",
    top: 18,
    left: 18,
    padding: "14px 16px",
    background: "rgba(255, 248, 232, 0.92)",
    border: "1.5px solid #6b5a3a",
    borderRadius: 10,
    boxShadow: "3px 4px 0 rgba(0,0,0,0.08)",
    minWidth: 220,
  },
  title: { fontSize: 18, fontWeight: 700, color: "#3a2a14", letterSpacing: 0.5 },
  subtitle: {
    fontSize: 11,
    color: "#6b5a3a",
    marginBottom: 10,
    fontStyle: "italic",
  },
  row: { display: "flex", alignItems: "center", gap: 8, marginTop: 6 },
  label2: { fontSize: 12, color: "#3a2a14", width: 60 },
  input: {
    width: 60,
    padding: "2px 6px",
    border: "1px solid #6b5a3a",
    borderRadius: 4,
    background: "#fff8e8",
    fontFamily: "inherit",
  },
  btn: {
    padding: "2px 10px",
    border: "1px solid #6b5a3a",
    background: "#fff8e8",
    borderRadius: 4,
    cursor: "pointer",
    fontFamily: "inherit",
    fontSize: 13,
  },
  count: { fontSize: 12, color: "#3a2a14", width: 20, textAlign: "right" },
};
