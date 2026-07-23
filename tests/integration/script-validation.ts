import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { discoverBlender } from "../../apps/desktop/src/main/blender/discovery.ts";
import { ScriptValidationService } from "../../apps/desktop/src/main/scripts/script-validation-service.ts";

const installation = await discoverBlender({ savedPath: null });
if (installation === null) {
  console.error("M4 integration test failed: Blender was not found.");
  process.exitCode = 2;
} else {
  const jobsRoot = await mkdtemp(join(tmpdir(), "physynth-m4-integration-"));
  const service = new ScriptValidationService({
    jobsRoot,
    bootstrapPath: resolve("blender/runtime/bootstrap.py"),
    windows: () => [],
    installation: () => installation,
  });

  console.log(
    `Testing M4 with Blender ${installation.version.raw} at ${installation.executablePath}`,
  );

  const succeeded = await service.validate({
    scriptId: "integration_success",
    name: "success.py",
    source: 'import bpy\nprint("PhySynth validation OK")\n',
  });
  assert.equal(succeeded.state, "SUCCEEDED");
  assert.equal(succeeded.lastEvent, "VALIDATION_COMPLETE");
  assert.ok(
    succeeded.recentOutput.some(({ line }) =>
      line.includes("PhySynth validation OK"),
    ),
  );

  const syntaxFailure = await service.validate({
    scriptId: "integration_syntax",
    name: "syntax_error.py",
    source: "def broken(:\n    pass\n",
  });
  assert.equal(syntaxFailure.state, "FAILED");
  assert.match(syntaxFailure.error ?? "", /SyntaxError|invalid syntax/i);

  const runtimeFailure = await service.validate({
    scriptId: "integration_runtime",
    name: "runtime_error.py",
    source: 'import bpy\nraise RuntimeError("controlled M4 failure")\n',
  });
  assert.equal(runtimeFailure.state, "FAILED");
  assert.match(runtimeFailure.error ?? "", /controlled M4 failure/);

  const cancellation = service.validate({
    scriptId: "integration_cancel",
    name: "cancel.py",
    source: "import time\ntime.sleep(15)\n",
  });
  await new Promise((resolveWait) => setTimeout(resolveWait, 750));
  service.cancel();
  const cancelled = await cancellation;
  assert.equal(cancelled.state, "CANCELLED");

  console.log(
    JSON.stringify(
      {
        jobsRoot,
        success: succeeded.state,
        syntaxFailure: syntaxFailure.state,
        runtimeFailure: runtimeFailure.state,
        cancellation: cancelled.state,
      },
      null,
      2,
    ),
  );
}
