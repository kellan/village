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

**Tap a building.** Each building is a tap target: selecting one
highlights it and opens its card — the stub where the game's building
UI will live. Tap empty ground to dismiss. **Tap an icon bubble** to
reassign that building's role icon from a picker (fishmonger, alchemist,
bakery…), for sketching game concepts.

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
- **Tethered placement** — the terrain bulges up under each building
  (cached static heights + per-building gaussian bulges), so the land
  holds the settlement instead of buildings sitting on a flat plane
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
everything except the buildings is *derived from building positions*.
`world.heightAt(x, z)` is the single source of truth — terrain vertices,
building feet, scenery, and the bridge all sample the same function, so
nothing floats and nothing sinks.

Paths between buildings were deliberately dropped from this version;
the river + bridge carry the "connected settlement" reading instead.
