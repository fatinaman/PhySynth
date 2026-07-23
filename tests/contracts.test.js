import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";

const root = process.cwd();
const readJson = async (path) =>
  JSON.parse(await readFile(join(root, path), "utf8"));

test("all JSON repository contracts parse", async () => {
  const files = [
    "schemas/annotation.schema.json",
    "schemas/experiment.schema.json",
    "schemas/manifest.schema.json",
    "schemas/dataset.schema.json",
    "schemas/pair.schema.json",
    "schemas/taxonomy.schema.json",
    "taxonomy/physics_taxonomy.json",
    "package.json",
    "tsconfig.json",
  ];
  for (const file of files) {
    assert.ok(await readJson(file), `${file} should contain valid JSON`);
  }
});

test("taxonomy has unique category and subtype identifiers", async () => {
  const taxonomy = await readJson("taxonomy/physics_taxonomy.json");
  const categoryIds = taxonomy.categories.map(({ id }) => id);
  assert.equal(new Set(categoryIds).size, categoryIds.length);
  for (const category of taxonomy.categories) {
    const subtypeIds = category.subtypes.map(({ id }) => id);
    assert.equal(new Set(subtypeIds).size, subtypeIds.length);
    assert.ok(subtypeIds.length > 0);
  }
});

test("taxonomy includes the three required major categories", async () => {
  const taxonomy = await readJson("taxonomy/physics_taxonomy.json");
  const ids = new Set(taxonomy.categories.map(({ id }) => id));
  assert.deepEqual(
    ids,
    new Set(["RIGID_BODY", "LIGHTING_SHADOW", "TEMPORAL_CAUSAL"]),
  );
});

test("canonical schema uses one-based frames and requires reproducibility", async () => {
  const schema = await readJson("schemas/annotation.schema.json");
  assert.equal(schema.$defs.nullableFrame.oneOf[0].minimum, 1);
  assert.ok(
    schema.properties.reproducibility.required.includes("script_sha256"),
  );
  assert.ok(
    schema.properties.reproducibility.required.includes("pair_seed"),
  );
});

test("canonical JSON exporter cannot be omitted from an experiment", async () => {
  const schema = await readJson("schemas/experiment.schema.json");
  assert.equal(schema.properties.exporters.contains.const, "CANONICAL_JSON");
  assert.equal(schema.properties.exporters.minContains, 1);
});
