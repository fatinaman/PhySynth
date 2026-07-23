# Effect Before Collision

`EFFECT_BEFORE_COLLISION` is PhySynth's first temporal-causal intervention. Its
taxonomy label is `TEMPORAL_CAUSAL / EFFECT_BEFORE_CAUSE`.

## Event ordering

The correct sample follows:

```text
object_001 motion -> collision/contact -> object_002 response
```

Its collision event is the cause. The response event is the effect and occurs
at or immediately after contact.

The incorrect sample follows:

```text
object_001 motion -> object_002 response -> collision/contact
```

No frames are inserted, removed, shifted, or edited after rendering. Both
variants preserve frame count, FPS, resolution, identities, materials, physical
parameters, initial conditions, camera, light, world, and pair seed.

## Blender intervention

The generator creates Blender rigid-body objects and a shared deterministic
scenario. The correct trajectory uses a one-dimensional restitution-and-mass
collision solve at geometrically verified contact. The incorrect trajectory
uses a kinematic handoff for `object_002`: it starts a conservative positive-X
response at `observed_effect_frame`, while `object_001` continues toward it.
The collision frame is then derived from the first frame at which their
collision extents overlap. After contact both objects receive the same
mass/restitution response calculation.

This controlled state intervention is part of the invalid scene. It is not a
post-production video edit.

## Temporal fields

- `violation_start_frame`: first intentionally invalid frame; inclusive.
- `violation_end_frame`: last intervention-window frame; inclusive.
- `observed_effect_frame`: first early response frame.
- `cause_frame`: verified collision/contact frame.
- `expected_effect_frame`: response frame expected after the collision.

For an incorrect sample:

```text
1 <= observed_effect_frame < cause_frame <= total_frames
violation_start_frame <= violation_end_frame < cause_frame
```

Correct samples keep violation start/end null, but still record ordinary
collision and response events.

## Research interpretation

The target signal is causal ordering, not the presence or absence of objects or
frames. A model should learn that object response is physically plausible only
after contact with the incoming object. The paired construction minimizes
visual and configuration differences outside that temporal intervention.
