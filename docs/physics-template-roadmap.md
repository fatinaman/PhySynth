# Physics template roadmap

## Production in 0.17

- Random, elastic, inelastic, heavy-light, and head-on collisions
- Pendulum wrecking ball and block-wall collapse
- Tower stability with a base nudge
- Multi-ball Newton's cradle
- Domino chain reaction

All production templates provide deterministic correct/incorrect pairs, stable
multi-object IDs, transforms, velocities, projected boxes, causal events,
reproducibility metadata, GPU rendering, encoding, and atomic publication.

## Next engine batch

The following ideas require new simulation and annotation contracts before they
can be advertised as production-ready:

- Complex slope and obstacle races
- Billiards ricochet arenas
- Jelly and gelatin deformation
- Cloth and blanket draping
- Brittle fracture and clay crushing
- Liquid pouring and viscosity
- Granular sand and powder flow
- Buoyancy and floating objects
- Multi-stage Rube Goldberg systems
- Sieve, sorting-grid, and Galton-board systems

Soft bodies, cloth, fracture, fluids, and particles have different state,
topology, caching, determinism, and ground-truth requirements from rigid bodies.
They remain explicit roadmap items rather than nonfunctional UI cards.