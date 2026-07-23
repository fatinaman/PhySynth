import { dialog, type BrowserWindow, type OpenDialogOptions, type SaveDialogOptions } from "electron";
import type { ScriptFileResult } from "../../../../../packages/contracts/src/script.js";
import { loadScriptFile, saveScriptFile } from "./script-files.js";
import {
  BUILT_IN_SCRIPT_NAME,
  BUILT_IN_SCRIPT_SOURCE,
  hashScriptSource,
} from "./script-utils.js";

export class ScriptFileService {
  public builtIn(): ScriptFileResult {
    const hash = hashScriptSource(BUILT_IN_SCRIPT_SOURCE);
    if (!hash.ok) return hash;
    return {
      ok: true,
      cancelled: false,
      document: {
        scriptId: "built_in_safe_example",
        name: BUILT_IN_SCRIPT_NAME,
        source: BUILT_IN_SCRIPT_SOURCE,
        sha256: hash.sha256,
        origin: "BUILT_IN",
      },
    };
  }

  public async load(owner: BrowserWindow | null): Promise<ScriptFileResult> {
    const options: OpenDialogOptions = {
      title: "Load Blender Python Script",
      buttonLabel: "Load Script",
      properties: ["openFile"],
      filters: [{ name: "Python Script", extensions: ["py"] }],
    };
    const result =
      owner === null
        ? await dialog.showOpenDialog(options)
        : await dialog.showOpenDialog(owner, options);
    const path = result.filePaths[0];
    if (result.canceled || path === undefined) {
      const builtIn = this.builtIn();
      return builtIn.ok
        ? { ...builtIn, cancelled: true }
        : builtIn;
    }
    return loadScriptFile(path);
  }

  public async save(
    owner: BrowserWindow | null,
    source: unknown,
    suggestedName: unknown,
  ): Promise<ScriptFileResult> {
    const safeName =
      typeof suggestedName === "string" && suggestedName.trim() !== ""
        ? suggestedName.replace(/[<>:"/\\|?*]+/g, "_")
        : "physynth_script.py";
    const options: SaveDialogOptions = {
      title: "Save Blender Python Script",
      defaultPath: safeName.endsWith(".py") ? safeName : `${safeName}.py`,
      buttonLabel: "Save Script",
      filters: [{ name: "Python Script", extensions: ["py"] }],
    };
    const result =
      owner === null
        ? await dialog.showSaveDialog(options)
        : await dialog.showSaveDialog(owner, options);
    if (result.canceled || result.filePath === undefined) {
      const hash = hashScriptSource(source);
      if (!hash.ok) return hash;
      if (typeof source !== "string") {
        return {
          ok: false,
          code: "SCRIPT_INVALID",
          message: "Script source must be a string.",
        };
      }
      return {
        ok: true,
        cancelled: true,
        document: {
          scriptId: `script_${hash.sha256.slice(0, 16)}`,
          name: safeName,
          source,
          sha256: hash.sha256,
          origin: "EDITOR",
        },
      };
    }
    return saveScriptFile(result.filePath, source, safeName);
  }
}
