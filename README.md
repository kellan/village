# Tethered Village

A cozy 3D diorama village generator based on a hand-drawn sketch
(`sketch.webp`). Organic and "tethered", not snapped to a grid: buildings
scatter softly across an island, the terrain bulges up to *hold* each one,
growth clusters around every homestead, and a branching river carves its
way through the middle — matching the sketch's branching blue channels.

![the original sketch](sketch.webp)

## Run it

No build step. Serve the folder statically and open it:

```bash
python3 -m http.server        # or: npx serve
# then open http://localhost:8000
```

Three.js is vendored in `vendor/`, so it works offline.

## Try this first

**Drag a building.** Click and hold any building and pull it across the
island: the terrain mound follows underneath it, its garden comes along,
every other building re-settles onto the reshaped ground, and it refuses
to be dropped in the river. That's the "tethered organic" feel — the
buildings are objects in a soft world, not positions on a lattice.

Other controls:

- **seed** — every village is fully determined by its seed; the ↻ button
  bumps it for a fresh layout
- **buildings** — 3 to 9; every kind appears once before any repeats
- **icons** — the floating speech-bubble icons from the sketch
  (🍜 mushroom noodle house, 🔨 workshop cottage, 💤 stilted inn,
  🍓 strawberry A-frame, 🍇 vineyard tent)
- **sketch** — overlay the original drawing for comparison

## What's here

- **Island diorama** — a circular heightfield with a dirt skirt and base,
  so the village reads as a hand-built model sitting on the page
- **Branching river** — a main channel plus a fork, carved into the
  terrain heightfield (no decal/ribbon meshes, so nothing z-fights),
  with sandy banks, lily pads, and a little arched plank bridge that
  picks a straight, building-free stretch to cross
- **Five hand-modeled buildings** from the sketch, each with a door,
  windows, and its own "settled-in" decoration: mini mushrooms, a log
  pile, a glowing lantern, strawberry bushes, rows of grape vines
- **Live re-tethering** — terrain bulges and building heights update
  in place while dragging (cached static heights + per-building
  gaussian bulges), no geometry reallocation
- **Ambient life** — chimney smoke, bobbing icon bubbles, trees, rocks,
  meadow tufts, flowers

## Architecture

```
index.html            shell page, control panel, label styling
src/
  main.js             scene, camera, lights, drag interaction, labels, smoke
  village.js          placement: buildings, scenery, lily pads, bridge; retether
  world.js            heightfield: hills + river carve + building bulges
  buildings.js        the five building builders
  decor.js            growth recipes, trees, rocks, lily pads, bridge mesh
  palette.js          the warm paper-diorama palette
  rng.js              seeded RNG helpers
vendor/               three.js r160 + OrbitControls (vendored)
```

The load-bearing idea (kept from the first prototype, see `NOTES.md`):
everything except the buildings is *derived from building positions* and
re-derives cheaply when they move. `world.heightAt(x, z)` is the single
source of truth — terrain vertices, building feet, scenery, and the
bridge all sample the same function, so nothing floats and nothing sinks.

Paths between buildings were deliberately dropped from this version;
the river + bridge carry the "connected settlement" reading instead.
