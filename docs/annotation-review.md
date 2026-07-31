# Temporal Annotation Review (M13)

The temporal timeline is driven entirely by the canonical incorrect-variant
annotation. It displays:

- the selected canonical frame;
- violation start and end as an interval;
- observed-effect, cause/collision, and expected-effect markers;
- additional structured events;
- expected and observed causal order;
- the relationship violation result.

Clicking the track or any marker jumps both synchronized viewers to that frame.
The track is keyboard accessible with left/right frame navigation. Quick-jump
buttons provide the same navigation for the principal temporal fields.

The event and relationship panels do not infer missing facts. Malformed event
references, frame ranges, media parity, object identities, or temporal evidence
are reported by the reused canonical pair validator. Raw correct and incorrect
JSON remains visible for audit and comparison.
