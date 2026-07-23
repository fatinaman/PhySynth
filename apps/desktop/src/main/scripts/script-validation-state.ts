import type { ScriptValidationState } from "../../../../../packages/contracts/src/script.js";

const transitions: Readonly<
  Record<ScriptValidationState, readonly ScriptValidationState[]>
> = {
  IDLE: ["PREPARING"],
  PREPARING: ["RUNNING", "FAILED", "CANCELLED"],
  RUNNING: ["SUCCEEDED", "FAILED", "CANCELLED"],
  SUCCEEDED: ["PREPARING"],
  FAILED: ["PREPARING"],
  CANCELLED: ["PREPARING"],
};

export function assertScriptValidationTransition(
  from: ScriptValidationState,
  to: ScriptValidationState,
): void {
  if (!transitions[from].includes(to)) {
    throw new Error(`Illegal script validation transition: ${from} -> ${to}`);
  }
}
