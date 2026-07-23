import { resolve } from "node:path";
import { discoverBlender } from "../../apps/desktop/src/main/blender/discovery.ts";
import { RuntimeTestRunner } from "../../apps/desktop/src/main/blender/runtime-test-runner.ts";

const installation = await discoverBlender({ savedPath: null });
if (installation === null) {
  console.error("Blender integration test skipped: Blender was not found.");
  process.exitCode = 2;
} else {
  console.log(
    `Testing Blender ${installation.version.major}.${installation.version.minor}.${installation.version.patch} at ${installation.executablePath}`,
  );
  const runner = new RuntimeTestRunner({
    jobsRoot: resolve("temp/m3-integration"),
    bootstrapPath: resolve("blender/runtime/bootstrap.py"),
    windows: () => [],
  });
  const result = await runner.run(installation);
  console.log(JSON.stringify(result, null, 2));
  if (result.state !== "SUCCEEDED") {
    process.exitCode = 1;
  }
}
