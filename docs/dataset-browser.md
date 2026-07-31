# Dataset Browser (M11)

The Dataset Browser opens an existing published PhySynth dataset without
modifying it. The renderer requests a native directory picker through the
purpose-specific preload API; it never supplies a path for a generic file
operation.

An opened root must contain `dataset.json`, `manifest.jsonl`, `taxonomy.json`,
and `samples/`. The main process loads dataset and experiment metadata, runs the
existing canonical dataset validator, and derives a bounded summary. Invalid
folder structures are rejected. A structurally valid dataset with semantic
validation errors may still open so a researcher can review reported problems.

Pair results are paginated with a maximum page size of 100. Search, split,
major-category, violation-subtype, and validation-state filters run in the main
process. Pair summaries use a bounded least-recently-used cache.

## Read-only guarantee

Browser operations call only read APIs. They do not stage, publish, repair,
rename, delete, or rewrite dataset files. Validation results are returned to
the UI but are not written into the dataset.

## Opening a dataset

1. Run `npm.cmd run dev`.
2. Open **Dataset Browser** in the sidebar.
3. Select **Open Dataset** and choose the published dataset root.
4. Filter or paginate the pair list and select a pair.

For acceptance against the most recently generated real dataset:

```powershell
npm.cmd run test:dataset-browser
```
