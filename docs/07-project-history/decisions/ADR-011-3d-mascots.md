# ADR-011 — Use only the rigged 3D mascots

The owner requested 3D mascots throughout KwizBox on 2026-12-13.
The v11 site showed SVG characters on a browser without WebGL 2. A failed
renderer could also write a permanent 2D preference for the entire device.

Keep the current four GLBs and Three.js. The normal path uses WebGL 2.
If the context cannot start or is lost, project the skinned vertices with
the same camera and animation mixer. Depth testing, texture sampling and
approximate diffuse lighting run on the CPU. The canvas receives only the
finished pixels. Each instance handles its own errors, including a missing
GLB. No local preference or account flag selects a renderer.

This keeps characters visible where a WebGL-only implementation would
leave a gap. CPU rendering is capped at 256 pixels per side and 10 frames
per second. Reduced motion draws a single pose. Additional meshes or
transparent materials in future exports will need a renderer update.
The fixed GLB appearance does not reflect saved hat, skin or accessory
fields. Those fields remain available in Profile and survive model changes.

The app shell and API contracts are unchanged. Missing GLBs during offline
practice can leave a reserved space. The renderer never substitutes a flat
character and a missing model never blocks answering a question.

## 2026-12-14 — Walk using fixed footprints

The exported rig has no shoe joints. Its hip and knee locations also
differ from the visible legs. Matching the clip speed alone would still
allow the shoes to slide. Keep the source files intact for reactions
and skin a separate copy of each geometry once for walking. Track time
sets horizontal position, orientation and alternating footprints. The
orthographic camera keeps a planted sole level during depth changes.
Use a two-segment leg solver, a small shoulder rotation, weight shift
and a free arm swing where the uniform permits it. Keep hands on bags
and in pockets. The CPU renderer caps walking at 24 frames per second.

This requires calibrating landmarks again for new models. The numerical
test samples the original meshes with their new skinning during contact
and swing. Inspect actual frames too, especially static clothing and turns.
