import assert from "node:assert/strict";
import { readFile, writeFile, mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  associateCustomScript,
  MAX_SCRIPT_SOURCE_BYTES,
} from "../packages/contracts/src/script.ts";
import {
  createDefaultExperiment,
  validateExperimentConfig,
} from "../packages/contracts/src/experiment-validation.ts";
import {
  hashScriptSource,
  scriptByteLength,
} from "../apps/desktop/src/main/scripts/script-utils.ts";
import {
  loadScriptFile,
  saveScriptFile,
} from "../apps/desktop/src/main/scripts/script-files.ts";
import { assertScriptValidationTransition } from "../apps/desktop/src/main/scripts/script-validation-state.ts";
import { parseBlenderOutputLine } from "../apps/desktop/src/main/blender/process-protocol.ts";

test("SHA-256 is stable and source limits use UTF-8 bytes", () => {
  const source = "import bpy\nprint('PhySynth validation OK')\n";
  const first = hashScriptSource(source);
  const second = hashScriptSource(source);
  assert.deepEqual(first, second);
  assert.equal(first.ok, true);
  assert.equal(scriptByteLength("é"), 2);
  assert.equal(hashScriptSource("a".repeat(MAX_SCRIPT_SOURCE_BYTES)).ok, true);
  const tooLarge = hashScriptSource("a".repeat(MAX_SCRIPT_SOURCE_BYTES + 1));
  assert.equal(tooLarge.ok, false);
  if (!tooLarge.ok) assert.equal(tooLarge.code, "SCRIPT_TOO_LARGE");
});

test("script files round trip and reject oversized input in the main layer", async () => {
  const directory = await mkdtemp(join(tmpdir(), "physynth-m4-files-"));
  const filePath = join(directory, "research.py");
  const source = "import bpy\nprint(bpy.app.version_string)\n";
  const saved = await saveScriptFile(filePath, source);
  assert.equal(saved.ok, true);
  const loaded = await loadScriptFile(filePath);
  assert.equal(loaded.ok, true);
  if (loaded.ok) {
    assert.equal(loaded.document.source, source);
    assert.equal(loaded.document.origin, "LOCAL_FILE");
    assert.equal(loaded.document.sha256, saved.ok ? saved.document.sha256 : "");
  }
  await writeFile(
    join(directory, "oversized.py"),
    "x".repeat(MAX_SCRIPT_SOURCE_BYTES + 1),
    "utf8",
  );
  const oversized = await loadScriptFile(join(directory, "oversized.py"));
  assert.equal(oversized.ok, false);
  if (!oversized.ok) assert.equal(oversized.code, "SCRIPT_TOO_LARGE");
});

test("validation state machine permits lifecycle transitions only", () => {
  assert.doesNotThrow(() =>
    assertScriptValidationTransition("IDLE", "PREPARING"),
  );
  assert.doesNotThrow(() =>
    assertScriptValidationTransition("PREPARING", "RUNNING"),
  );
  assert.doesNotThrow(() =>
    assertScriptValidationTransition("RUNNING", "SUCCEEDED"),
  );
  assert.doesNotThrow(() =>
    assertScriptValidationTransition("RUNNING", "FAILED"),
  );
  assert.doesNotThrow(() =>
    assertScriptValidationTransition("RUNNING", "CANCELLED"),
  );
  assert.throws(() =>
    assertScriptValidationTransition("IDLE", "SUCCEEDED"),
  );
  assert.throws(() =>
    assertScriptValidationTransition("SUCCEEDED", "RUNNING"),
  );
});

test("structured validation success must be well formed", () => {
  const valid =
    'PHYSYNTH_EVENT {"protocol_version":"1.0","job_id":"validation_1","type":"VALIDATION_COMPLETE"}';
  assert.equal(
    parseBlenderOutputLine(valid, "validation_1").kind,
    "EVENT",
  );
  assert.equal(
    parseBlenderOutputLine("PHYSYNTH_EVENT not-json", "validation_1").kind,
    "MALFORMED_EVENT",
  );
  assert.equal(
    parseBlenderOutputLine(valid, "validation_other").kind,
    "MALFORMED_EVENT",
  );
});

test("CUSTOM_SCRIPT association preserves source identity and serialization", () => {
  const config = createDefaultExperiment("C:\\datasets");
  const hash = hashScriptSource("import bpy\n");
  assert.equal(hash.ok, true);
  if (!hash.ok) return;
  const associated = associateCustomScript(config, {
    scriptId: "script_test",
    name: "research.py",
    source: "import bpy\n",
    sha256: hash.sha256,
    origin: "EDITOR",
  });
  assert.equal(associated.source.type, "CUSTOM_SCRIPT");
  if (associated.source.type === "CUSTOM_SCRIPT") {
    assert.equal(associated.source.scriptId, "script_test");
    assert.equal(associated.source.source, "import bpy\n");
    assert.equal(associated.source.scriptSha256, hash.sha256);
  }
  assert.deepEqual(validateExperimentConfig(associated), []);
  assert.deepEqual(JSON.parse(JSON.stringify(associated)), associated);
});

test("native dialog workflow and Electron bridge remain purpose specific", async () => {
  const service = await readFile(
    "apps/desktop/src/main/scripts/script-file-service.ts",
    "utf8",
  );
  const preload = await readFile("apps/desktop/src/preload/index.ts", "utf8");
  const ipc = await readFile("apps/desktop/src/main/ipc.ts", "utf8");
  assert.match(service, /dialog\.showOpenDialog/);
  assert.match(service, /dialog\.showSaveDialog/);
  assert.match(service, /extensions:\s*\["py"\]/);
  assert.match(preload, /loadScript/);
  assert.match(preload, /saveScript/);
  assert.match(preload, /validateScript/);
  assert.match(preload, /cancelScriptValidation/);
  assert.doesNotMatch(
    preload,
    /node:fs|node:child_process|readFile|writeFile|spawn\(|exec\(/,
  );
  assert.match(ipc, /scriptValidationService\.validate/);
  assert.doesNotMatch(ipc, /ipcMain\.handle\([^)]*(?:shell|filesystem|process)/i);
});
