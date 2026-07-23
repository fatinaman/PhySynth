# Initial CV Ground Truth

M10 records privileged Blender state; it does not infer annotations from
pixels.

## Stable identities and tracks

The two physical objects are always `object_001` and `object_002`. IDs are
assigned in `PairScenarioConfig` before either variant is generated and remain
stable across every frame and both variants. The object ID is also the track
identity; no unrelated tracking identifier is introduced.

## Transforms and velocities

Transforms use Blender world coordinates:

- right-handed coordinates;
- Z is up;
- locations and scale are XYZ arrays;
- rotations are quaternions stored as WXYZ.

Linear and angular velocities correspond to the persisted frame.

## 2D bounding boxes

Every object's eight evaluated mesh-bound corners are projected through the
known Blender camera with `world_to_camera_view`. Boxes use inclusive integer
pixel coordinates:

```text
x_min, y_min, x_max, y_max
```

The origin is the top-left pixel. X increases right and Y increases down.
Partially visible boxes are clipped to `[0,width-1] × [0,height-1]`. An object
with no projected in-front geometry receives `visible: false` and a null box.
This is frustum visibility, not full occlusion estimation.

## Selection behavior

The real generator supports every current `ANNOTATION_IDS` entry. Core identity,
temporal evidence, event relationships, media metadata, and reproducibility
remain present for validation. Optional object properties and per-frame values
are emitted when selected. Segmentation, depth, optical flow, surface normals,
and 3D boxes remain unavailable.
