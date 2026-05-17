# Tethered Village — Prototype Seed

A small Three.js + React prototype demonstrating **organic, "tethered" village generation** — the opposite philosophy from snap-to-grid systems like Townscaper.

## What it shows

- **Soft scattered placement** of buildings (Poisson-disk-ish), each at a small random rotation
- **Curved Catmull-Rom paths** that connect each building to its nearest neighbors with an organic mid-point bend
- **Terrain that bulges up** under each building, so the land *holds* the settlement instead of the buildings sitting on a flat plane
- **Growth/decoration tufts** that cluster near buildings — the lived-in look
- **Live re-tethering**: drag a building with the mouse and paths, terrain, and growth all re-form in real time
- **Cozy diorama camera** — 3/4 tilt, mid-distance, warm paper-craft palette
- **Building icons** that float above each structure, matching your kiddo's sketch (mushroom-noodles, cottage-workshop, hut-inn, vined-strawberry, tent-vineyard)

## Try this first

The killer demo is dragging. Click and hold a building, drag it across the world, and watch:
- the paths re-curve to reach it
- the terrain bulge follows underneath it
- nearby growth re-clusters around the new position

That's the visceral difference between *tethered organic* and *snapped together*. Townscaper can't do this — its buildings are positions on a fixed lattice. Yours are objects in a soft world.

## Seed it into a new project

```bash
npm create vite@latest tethered-village -- --template react
cd tethered-village
npm install
npm install three
# copy TetheredVillage.jsx into src/
```

In `src/App.jsx`:
```jsx
import TetheredVillage from "./TetheredVillage";
export default function App() {
  return <TetheredVillage />;
}
```

Then `npm run dev`.

## Where to take it next

A few obvious extensions, roughly ordered by impact:

1. **Replace the placeholder buildings** with proper low-poly models (Blender → glTF). The current cubes-and-cones versions are intentionally rough; they're standing in for "where the hand-crafted models will go." Keep the silhouette small (~1 unit tall) so the diorama framing reads.

2. **Add the third path tier — soft growth tethers.** Right now growth is just scattered tufts. The sketch shows vines literally growing *between* nearby buildings. Adding a small spline from each building toward its closest neighbor, decorated with leaf-spheres, would directly mirror the sketch.

3. **Building rules / placement intelligence.** Instead of uniform random placement, give each building type preferences: vineyards want to be on slopes, mushroom houses near water, the inn at the end of a path. This is what makes the village feel *settled* rather than *scattered*.

4. **Camera state machine.** This prototype uses a single fixed camera. To realize the overview ↔ traversal ↔ intimacy idea from the earlier conversation, add three camera presets and lerp between them based on player action (clicking a building → intimacy framing, scroll wheel → overview).

5. **Water and rivers.** The sketch has a branching river. A second curve system — wider, slower-bending, with a blue water-shader plane — would split this from a "village on grass" into your actual pond civilization.

6. **Time-aging.** Each building has a "settled-in" age. Older buildings sprout more vines, develop more surrounding decoration, and acquire more tethers to neighbors. New buildings start bare. This makes the world *evolve* rather than just *exist*.

## Revisit later

- **Context-aware placement rules** (Townscaper-style adjacency decisions). Each building type would have soft preferences — mushroom near water, vineyard on slope, inn at path's end. Each candidate position gets a fitness score per kind, and the best-fit kind is chosen. This is the "B" framing from the design conversation; we deferred it because we want to land the spatial-tether feel first.
  - **Wave Function Collapse** is the candidate algorithm here. The classic WFC is grid-based and Townscaper essentially is WFC at heart, but ours isn't a grid — so the translation is *graph WFC*: when placing a building, look at its already-placed near-neighbors and pick a kind whose adjacency rules permit those neighbors. Adjacency rules become the place where "mushroom near water" lives. Worth sketching out before committing.
- **Time/aging**. Each building has a "settled-in" age that drives accumulating decoration, more vines, more tethers. Older buildings feel more rooted than newer ones. Deferred for the same reason — get the tether system feeling right first, then add time as a multiplier.
- **Anti-grid jitter for placement.** Penalize candidate positions in `scatterPoints` that line up on an axis with already-placed buildings. Pure D-style imperfection — invisible until you stop noticing it. Worth trying if cluster-bias scatter still feels too uniform.
- **Vines on the strawberry cottage.** Removed for now — the original implementation was 14 small green spheres clustered on one wall, which read as warts rather than ivy. When we come back, candidate approaches:
  1. Thin dark-green stem cylinder up the wall with leaves clustered around it.
  2. Bias the leaves into a column that thins toward the top (climbing growth).
  3. Flatten the leaves (`scale.set(1, 0.4, 1)`) so they read as surface foliage, not bumps.
  4. Darker green at the base, lighter at the top, to imply new growth.
  Combining #2 + #3 is probably the cheapest visible win.

## File structure

A single file on purpose. When you grow this past ~600 lines, the natural split is:

```
src/
  TetheredVillage.jsx        # the main component & lifecycle
  village/
    placement.js             # scatterPoints, computePathSegments
    builders.js              # BUILDERS, BUILDING_KINDS
    terrain.js               # buildTerrain, buildGrowth
    paths.js                 # buildPathMesh
    palette.js               # PALETTE
```

Keep the *derived rebuild* pattern (paths, terrain, and growth all regenerate from building positions). That's what makes dragging feel right and it's the architectural backbone of "organic, not snapped."
