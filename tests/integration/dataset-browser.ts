import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { DatasetBrowserService } from "../../apps/desktop/src/main/datasets/dataset-browser-service.js";

const pointer = resolve("test-output", "LATEST_REAL_DATASET.txt");
const datasetRoot = (await readFile(pointer, "utf8")).trim();
assert.ok(datasetRoot.length > 0, "The real dataset pointer must not be empty.");
assert.ok(isAbsolute(datasetRoot), "The real dataset pointer must be absolute.");
await access(datasetRoot);

const service = new DatasetBrowserService();
const opened = await service.open(datasetRoot);
if (!opened.ok) throw new Error(opened.message);

assert.equal(opened.summary.totalPairs, 2);
assert.equal(opened.summary.totalVideos, 4);
assert.equal(opened.summary.validation.valid, true);
assert.deepEqual(opened.summary.resolution, { width: 320, height: 240 });
assert.equal(opened.summary.fps, 24);
assert.equal(opened.summary.frameCount, 48);

const page = await service.listPairs({
  offset: 0,
  limit: 50,
  search: "",
  split: "ALL",
  majorCategory: null,
  violationSubtype: null,
  validationState: "VALID",
});
assert.equal(page.total, 2);
assert.equal(page.items.length, 2);

for (const item of page.items) {
  const bundle = await service.getPair(item.pairId);
  assert.equal(bundle.validation.valid, true);
  assert.equal(bundle.correct.frames.length, 48);
  assert.equal(bundle.incorrect.frames.length, 48);
  assert.ok(bundle.correct.objects.length > 0);
  assert.ok(bundle.incorrect.events.length > 0);
  assert.ok(bundle.incorrect.relationships.length > 0);

  for (const variant of ["correct", "incorrect"] as const) {
    const video = await service.resolveProtocolUrl(
      variant === "correct"
        ? bundle.resources.correctVideo
        : bundle.resources.incorrectVideo,
    );
    assert.equal(video.mimeType, "video/mp4");
    await access(video.path);

    for (const frame of [1, 24, 48]) {
      const image = await service.resolveProtocolUrl(
        service.frameUrl(item.pairId, variant, frame),
      );
      assert.equal(image.mimeType, "image/png");
      await access(image.path);
    }
  }
}

await assert.rejects(
  service.resolveResource({
    token: opened.mediaToken,
    pairId: "../../outside",
    variant: "correct",
    kind: "VIDEO",
  }),
);
await assert.rejects(
  service.resolveResource({
    token: "wrong-token",
    pairId: page.items[0]?.pairId,
    variant: "correct",
    kind: "VIDEO",
  }),
);

console.log(
  `Dataset Browser acceptance passed: ${opened.summary.totalPairs} pairs, ${opened.summary.totalVideos} videos, synchronized annotations and persisted frames verified.`,
);

