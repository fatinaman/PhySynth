import { basename } from "node:path";
import { readFile, rename, stat, writeFile } from "node:fs/promises";
import type {
  ScriptDocument,
  ScriptFileResult,
} from "../../../../../packages/contracts/src/script.js";
import { MAX_SCRIPT_SOURCE_BYTES } from "../../../../../packages/contracts/src/script.js";
import { hashScriptSource } from "./script-utils.js";

export async function loadScriptFile(filePath: string): Promise<ScriptFileResult> {
  try {
    const file = await stat(filePath);
    if (file.size > MAX_SCRIPT_SOURCE_BYTES) {
      return {
        ok: false,
        code: "SCRIPT_TOO_LARGE",
        message: `Script exceeds the ${MAX_SCRIPT_SOURCE_BYTES}-byte limit.`,
      };
    }
    const source = await readFile(filePath, "utf8");
    const hash = hashScriptSource(source);
    if (!hash.ok) return hash;
    const name = basename(filePath);
    const document: ScriptDocument = {
      scriptId: `script_${hash.sha256.slice(0, 16)}`,
      name,
      source,
      sha256: hash.sha256,
      origin: "LOCAL_FILE",
    };
    return { ok: true, document, cancelled: false };
  } catch (error) {
    return {
      ok: false,
      code: "SCRIPT_READ_FAILED",
      message:
        error instanceof Error
          ? `Could not read script: ${error.message}`
          : "Could not read script.",
    };
  }
}

export async function saveScriptFile(
  filePath: string,
  source: unknown,
  name = basename(filePath),
): Promise<ScriptFileResult> {
  const hash = hashScriptSource(source);
  if (!hash.ok) return hash;
  if (typeof source !== "string") {
    return {
      ok: false,
      code: "SCRIPT_INVALID",
      message: "Script source must be a string.",
    };
  }
  try {
    const temporaryPath = `${filePath}.tmp`;
    await writeFile(temporaryPath, source, "utf8");
    await rename(temporaryPath, filePath);
    return {
      ok: true,
      cancelled: false,
      document: {
        scriptId: `script_${hash.sha256.slice(0, 16)}`,
        name,
        source,
        sha256: hash.sha256,
        origin: "LOCAL_FILE",
      },
    };
  } catch (error) {
    return {
      ok: false,
      code: "SCRIPT_WRITE_FAILED",
      message:
        error instanceof Error
          ? `Could not save script: ${error.message}`
          : "Could not save script.",
    };
  }
}
