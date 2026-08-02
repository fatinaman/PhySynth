export const PHYSICS_TEMPLATES = [
  {
    id: "RANDOM_COLLISION",
    version: "1.0.0",
    name: "Random Collision",
    shortDescription: "Broad two-body collision distribution with mixed shapes and materials.",
    focus: ["Momentum transfer", "Contact and response", "Shape diversity"],
  },
  {
    id: "ELASTIC_COLLISION",
    version: "1.0.0",
    name: "Elastic Collision",
    shortDescription: "Near-elastic, similar-mass impacts designed to preserve kinetic energy.",
    focus: ["Energy conservation", "Momentum conservation", "High restitution"],
  },
  {
    id: "INELASTIC_COLLISION",
    version: "1.0.0",
    name: "Inelastic Collision",
    shortDescription: "Low-restitution impacts that emphasize energy loss after contact.",
    focus: ["Energy dissipation", "Low restitution", "Post-impact velocity"],
  },
  {
    id: "MOMENTUM_TRANSFER",
    version: "1.0.0",
    name: "Heavy-Light Transfer",
    shortDescription: "A heavy moving body transfers momentum into a lighter stationary body.",
    focus: ["Mass ratio", "Momentum transfer", "Acceleration response"],
  },
  {
    id: "HEAD_ON_COLLISION",
    version: "1.0.0",
    name: "Head-On Collision",
    shortDescription: "Two bodies approach one another with opposing initial velocities.",
    focus: ["Relative velocity", "Bidirectional motion", "Collision response"],
  },
  {
    id: "PENDULUM_WRECKING_BALL",
    version: "1.0.0",
    name: "Pendulum Wrecking Ball",
    shortDescription: "A heavy swinging sphere transfers energy into a block wall.",
    focus: ["Pendulum energy", "Impulse transfer", "Structural collapse"],
  },
  {
    id: "TOWER_STABILITY",
    version: "1.0.0",
    name: "Tower Stability & Base Nudge",
    shortDescription: "Stacked blocks respond to a lateral impulse at the tower base.",
    focus: ["Center of mass", "Torque", "Progressive collapse"],
  },
  {
    id: "NEWTONS_CRADLE",
    version: "1.0.0",
    name: "Multi-Ball Newton's Cradle",
    shortDescription: "Five suspended spheres propagate an elastic impulse through a chain.",
    focus: ["Momentum conservation", "Elastic impulse", "Chain response"],
  },
  {
    id: "DOMINO_CHAIN_REACTION",
    version: "1.0.0",
    name: "Domino Chain Reaction",
    shortDescription: "A deterministic domino sequence tests long-horizon causal propagation.",
    focus: ["Causal chains", "Contact propagation", "Failure timing"],
  },
] as const;

export type PhysicsTemplateId = (typeof PHYSICS_TEMPLATES)[number]["id"];

const templateIds = new Set<string>(PHYSICS_TEMPLATES.map(({ id }) => id));

export function isPhysicsTemplateId(value: unknown): value is PhysicsTemplateId {
  return typeof value === "string" && templateIds.has(value);
}

export function physicsTemplateName(id: PhysicsTemplateId): string {
  return PHYSICS_TEMPLATES.find((template) => template.id === id)?.name ?? id;
}