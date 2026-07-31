# Local Dataset Media Security

Dataset media is served through the private `physynth-media:` protocol. This is
not a general local-file protocol.

When a dataset opens, the main process creates an opaque random token and keeps
the canonical dataset root private. A media request must contain:

- the active token;
- a strict manifest-owned pair ID (`pair_XXXXXX`);
- `correct` or `incorrect`;
- the fixed `VIDEO` or `FRAME` resource kind;
- a positive integer frame for frame resources.

The main process constructs every path from these fields, resolves the existing
file with `realpath`, and confirms the canonical result remains beneath the
canonical opened root. Absolute paths, traversal segments, unknown pair IDs,
wrong tokens, missing files, and symlink escapes are rejected.

The renderer receives only opaque protocol URLs. The preload exposes no generic
filesystem, path, protocol, shell, or process API. The content security policy
allows images and media from only the application and this private scheme.
Video responses support byte ranges for normal media seeking.

The current implementation reads a requested video into main-process memory
before producing the protocol response. This is safe for path containment but
is a scalability risk for very large videos; a future implementation should
use a bounded streaming response while preserving the same authorization and
canonical-path checks.
