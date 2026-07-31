# Synchronized Pair and Frame Inspector (M12)

Selecting a pair opens its correct and incorrect variants side by side. The
inspector has two modes:

- **Video** uses the persisted H.264 files and maps media time to canonical,
  one-based frames using the pair FPS.
- **Frame** uses exact persisted `frame_XXXXXX.png` files. Bounding boxes,
  stable object IDs, and object classes can be toggled without altering the
  source annotation.

Synchronization is enabled by default. Seeking the correct video seeks the
incorrect video to the same canonical frame. The researcher can disable
synchronization for independent comparison. Previous/next controls and the
left/right arrow keys clamp to frames `1..total_frames`; Space toggles video
playback while video mode is active.

Object selection exposes canonical metadata and a field-by-field
correct/incorrect comparison for location, rotation, linear velocity, angular
velocity, projected bounding box, and visibility. Persisted parameters,
reproducibility fields, raw annotations, and pair-validator issues remain
available in collapsible panels.

Bounding boxes use the canonical inclusive pixel contract. The overlay uses
source-resolution percentages so it stays aligned as the frame display scales.
No interpolation or CV inference is performed.
