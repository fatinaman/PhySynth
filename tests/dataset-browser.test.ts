import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { createDefaultExperiment } from "../packages/contracts/src/experiment-validation.ts";
import { DatasetBrowserService } from "../apps/desktop/src/main/datasets/dataset-browser-service.ts";
import { DatasetManager } from "../apps/desktop/src/main/datasets/dataset-manager.ts";

async function fixture(pairCount = 3): Promise<string> {
  const output = await mkdtemp(join(tmpdir(), "physynth-browser-"));
  const base = createDefaultExperiment(output);
  const experiment = {
    ...base,
    dataset: { ...base.dataset, name: "browser_fixture", pairCount },
    video: { ...base.video, totalFrames: 4 },
    violation: {
      ...base.violation,
      timing: { mode: "EXPLICIT_FRAMES" as const, startFrame: 2, endFrame: 3 },
    },
  };
  const manager = new DatasetManager(
    "0.11.0",
    resolve("taxonomy/physics_taxonomy.json"),
  );
  const context = await manager.initialize(
    experiment,
    "browser_test",
    "DATASET_CONTRACT_TEST",
  );
  for (let index = 1; index <= pairCount; index += 1) {
    const built = await manager.buildDummyPair({
      context,
      runId: "browser_test",
      pairIndex: index,
      blenderVersion: "TEST_BROWSER",
    });
    await manager.publishPair(context, built.stagingDirectory, built.pair);
  }
  return context.rootDirectory;
}

const query = {
  offset: 0,
  limit: 100,
  search: "",
  split: "ALL" as const,
  majorCategory: null,
  violationSubtype: null,
  validationState: "ALL" as const,
};

test("valid dataset opens and returns a bounded summary", async () => {
  const root = await fixture(3);
  const service = new DatasetBrowserService();
  const opened = await service.open(root);
  assert.equal(opened.ok, true);
  if (!opened.ok) return;
  assert.equal(opened.summary.dataset.dataset_name, "browser_fixture");
  assert.equal(opened.summary.totalPairs, 3);
  assert.equal(opened.summary.totalVideos, 6);
  assert.equal(opened.summary.validation.valid, true);
  assert.equal(
    Object.values(opened.summary.splitCounts).reduce((sum, value) => sum + value, 0),
    3,
  );
});

test("invalid folder is rejected without changing to arbitrary file access", async () => {
  const root = await mkdtemp(join(tmpdir(), "physynth-not-dataset-"));
  await mkdir(join(root, "samples"));
  const service = new DatasetBrowserService();
  const result = await service.open(root);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, "NOT_PHYSYNTH_DATASET");
});

test("pair listing supports pagination, search, split, and validation filters", async () => {
  const root = await fixture(4);
  const service = new DatasetBrowserService();
  assert.equal((await service.open(root)).ok, true);
  const first = await service.listPairs({ ...query, limit: 2 });
  assert.equal(first.items.length, 2);
  assert.equal(first.total, 4);
  const second = await service.listPairs({ ...query, offset: 2, limit: 2 });
  assert.equal(second.items.length, 2);
  assert.notEqual(first.items[0]?.pairId, second.items[0]?.pairId);
  const searched = await service.listPairs({
    ...query,
    search: "000003",
  });
  assert.deepEqual(searched.items.map(({ pairId }) => pairId), ["pair_000003"]);
  const split = first.items[0]?.split;
  assert.ok(split !== undefined);
  const filtered = await service.listPairs({ ...query, split: split! });
  assert.ok(filtered.items.every((entry) => entry.split === split));
  const valid = await service.listPairs({
    ...query,
    validationState: "VALID",
  });
  assert.equal(valid.total, 4);
});

test("annotations load and pair validation reuses canonical validators", async () => {
  const root = await fixture(1);
  const service = new DatasetBrowserService();
  const opened = await service.open(root);
  assert.equal(opened.ok, true);
  const pair = await service.getPair("pair_000001");
  assert.equal(pair.correct.variant, "correct");
  assert.equal(pair.incorrect.variant, "incorrect");
  assert.equal(pair.validation.valid, true);
  assert.equal((await service.validatePair("pair_000001")).valid, true);
  assert.equal((await service.validateOpenedDataset()).valid, true);
});

test("invalid IDs, absolute paths, traversal, tokens, and missing frames are blocked", async () => {
  const root = await fixture(1);
  const service = new DatasetBrowserService();
  const opened = await service.open(root);
  assert.equal(opened.ok, true);
  if (!opened.ok) return;
  await assert.rejects(service.getPair("../../outside"));
  await assert.rejects(service.getPair("C:\\Windows\\win.ini"));
  await assert.rejects(service.getPair("/etc/passwd"));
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
      pairId: "pair_000001",
      variant: "correct",
      kind: "VIDEO",
    }),
  );
  await assert.rejects(
    service.resolveResource({
      token: opened.mediaToken,
      pairId: "pair_000001",
      variant: "correct",
      kind: "FRAME",
      frame: 999,
    }),
  );
  const approved = await service.resolveResource({
    token: opened.mediaToken,
    pairId: "pair_000001",
    variant: "correct",
    kind: "FRAME",
    frame: 1,
  });
  assert.ok(approved.path.startsWith(root));
});

test("missing annotation produces a controlled pair-load failure", async () => {
  const root = await fixture(1);
  const service = new DatasetBrowserService();
  assert.equal((await service.open(root)).ok, true);
  await rm(join(root, "samples", "pair_000001", "incorrect", "annotation.json"));
  await assert.rejects(service.getPair("pair_000001"));
});
