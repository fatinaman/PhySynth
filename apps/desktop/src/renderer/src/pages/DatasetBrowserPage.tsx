import { useEffect, useMemo, useRef, useState } from "react";
import type {
  DatasetBrowserSummary,
  PairInspectionBundle,
  PairListQuery,
  PairListResult,
} from "../../../../../../packages/contracts/src/browser.js";
import { Icon } from "../components/Icon.js";
import { AnnotatedFrame } from "../components/inspection/AnnotatedFrame.js";
import { TemporalTimeline } from "../components/inspection/TemporalTimeline.js";
import {
  clampFrame,
  compareObjectState,
  frameFromTime,
  frameObject,
  nextFrame,
  previousFrame,
  timeForFrame,
} from "../inspection-utils.js";

const DEFAULT_QUERY: PairListQuery = {
  offset: 0,
  limit: 50,
  search: "",
  split: "ALL",
  majorCategory: null,
  violationSubtype: null,
  validationState: "ALL",
};

const displayValue = (value: unknown): string =>
  value === undefined
    ? "Unavailable"
    : typeof value === "string"
      ? value
      : JSON.stringify(value);

export function DatasetBrowserPage(): React.JSX.Element {
  const [summary, setSummary] = useState<DatasetBrowserSummary | null>(null);
  const [pairs, setPairs] = useState<PairListResult | null>(null);
  const [query, setQuery] = useState<PairListQuery>(DEFAULT_QUERY);
  const [selected, setSelected] = useState<PairInspectionBundle | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    void window.physynth.getDatasetBrowserSummary().then(setSummary);
  }, []);

  useEffect(() => {
    if (summary === null || selected !== null) return;
    let active = true;
    setLoading(true);
    void window.physynth
      .listDatasetPairs(query)
      .then((result) => active && setPairs(result))
      .catch((error: unknown) => {
        if (active) {
          setMessage(
            error instanceof Error ? error.message : "Could not list pairs.",
          );
        }
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [query, selected, summary]);

  const openDataset = async (): Promise<void> => {
    setMessage(null);
    setLoading(true);
    try {
      const result = await window.physynth.openDatasetBrowser();
      if (result.ok) {
        setSummary(result.summary);
        setSelected(null);
        setQuery(DEFAULT_QUERY);
        setMessage(
          result.summary.validation.valid
            ? "Dataset opened and validated."
            : `Dataset opened with ${result.summary.validation.issues.length} validation errors.`,
        );
      } else if (result.code !== "CANCELLED") {
        setMessage(result.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const openPair = async (pairId: string): Promise<void> => {
    setLoading(true);
    setMessage(null);
    try {
      setSelected(await window.physynth.getDatasetPair(pairId));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not open pair.");
    } finally {
      setLoading(false);
    }
  };

  if (selected !== null) {
    return (
      <PairInspector
        bundle={selected}
        onBack={() => setSelected(null)}
        onValidationChange={(validation) =>
          setSelected({ ...selected, validation })
        }
      />
    );
  }

  return (
    <div className="dataset-browser-page">
      <div className="page-toolbar">
        <div>
          <span className="section-kicker">M11 · read-only research browser</span>
          <h2>Dataset Browser</h2>
          <p>Open, filter, validate, and inspect a published PhySynth dataset.</p>
        </div>
        <div className="toolbar-actions">
          {summary !== null && (
            <button
              className="secondary-button"
              onClick={() =>
                void window.physynth
                  .validateBrowserDataset()
                  .then((validation) =>
                    setSummary({ ...summary, validation }),
                  )
              }
              type="button"
            >
              Validate Dataset
            </button>
          )}
          <button
            className="primary-button"
            disabled={loading}
            onClick={() => void openDataset()}
            type="button"
          >
            <Icon name="folder" size={17} /> Open Dataset
          </button>
        </div>
      </div>
      {message !== null && <div className="form-message">{message}</div>}
      {summary === null ? (
        <section className="empty-queue browser-empty">
          <div className="placeholder-icon"><Icon name="folder" size={32} /></div>
          <h3>No dataset open</h3>
          <p>Select a published PhySynth dataset root using the native picker.</p>
        </section>
      ) : (
        <>
          <DatasetSummaryView summary={summary} />
          <section className="browser-filters">
            <label>
              Pair search
              <input
                placeholder="pair_000001"
                value={query.search}
                onChange={(event) =>
                  setQuery({ ...query, offset: 0, search: event.target.value })
                }
              />
            </label>
            <label>
              Split
              <select
                value={query.split}
                onChange={(event) =>
                  setQuery({
                    ...query,
                    offset: 0,
                    split: event.target.value as PairListQuery["split"],
                  })
                }
              >
                <option value="ALL">All</option>
                <option value="train">Train</option>
                <option value="validation">Validation</option>
                <option value="test">Test</option>
              </select>
            </label>
            <label>
              Category
              <select
                value={query.majorCategory ?? ""}
                onChange={(event) =>
                  setQuery({
                    ...query,
                    offset: 0,
                    majorCategory: event.target.value || null,
                  })
                }
              >
                <option value="">All</option>
                {summary.majorCategories.map((entry) => (
                  <option key={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label>
              Subtype
              <select
                value={query.violationSubtype ?? ""}
                onChange={(event) =>
                  setQuery({
                    ...query,
                    offset: 0,
                    violationSubtype: event.target.value || null,
                  })
                }
              >
                <option value="">All</option>
                {summary.violationSubtypes.map((entry) => (
                  <option key={entry}>{entry}</option>
                ))}
              </select>
            </label>
            <label>
              Validation
              <select
                value={query.validationState}
                onChange={(event) =>
                  setQuery({
                    ...query,
                    offset: 0,
                    validationState: event.target
                      .value as PairListQuery["validationState"],
                  })
                }
              >
                <option value="ALL">All</option>
                <option value="VALID">Valid</option>
                <option value="INVALID">Invalid</option>
              </select>
            </label>
          </section>
          <section className="pair-browser-list">
            <div className="pair-list-heading">
              <span>{pairs?.total ?? 0} matching pairs</span>
              {loading && <span>Loading…</span>}
            </div>
            {pairs?.items.map((pair) => (
              <button
                className="pair-browser-row"
                key={pair.pairId}
                onClick={() => void openPair(pair.pairId)}
                type="button"
              >
                <strong>{pair.pairId}</strong>
                <span>{pair.split}</span>
                <span>{pair.majorCategory.replaceAll("_", " ")}</span>
                <span>{pair.violationSubtype.replaceAll("_", " ")}</span>
                <span>
                  {pair.violationStartFrame ?? "—"}–{pair.violationEndFrame ?? "—"}
                </span>
                <span>effect {pair.observedEffectFrame ?? "—"}</span>
                <span>cause {pair.causeFrame ?? "—"}</span>
                <span className={`validation-pill ${pair.validationState.toLowerCase()}`}>
                  {pair.validationState}
                </span>
              </button>
            ))}
            {pairs !== null && pairs.total > pairs.limit && (
              <div className="pagination">
                <button
                  disabled={query.offset === 0}
                  onClick={() =>
                    setQuery({
                      ...query,
                      offset: Math.max(0, query.offset - query.limit),
                    })
                  }
                  type="button"
                >
                  Previous
                </button>
                <span>
                  {query.offset + 1}–{Math.min(query.offset + query.limit, pairs.total)} of {pairs.total}
                </span>
                <button
                  disabled={query.offset + query.limit >= pairs.total}
                  onClick={() =>
                    setQuery({ ...query, offset: query.offset + query.limit })
                  }
                  type="button"
                >
                  Next
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function DatasetSummaryView({
  summary,
}: {
  readonly summary: DatasetBrowserSummary;
}): React.JSX.Element {
  return (
    <section className="dataset-summary-grid">
      <div><span>Dataset</span><strong>{summary.dataset.dataset_name}</strong><small>{summary.dataset.dataset_id}</small></div>
      <div><span>Pairs / videos</span><strong>{summary.totalPairs} / {summary.totalVideos}</strong><small>schema {summary.dataset.schema_version}</small></div>
      <div><span>Splits</span><strong>{summary.splitCounts.train} / {summary.splitCounts.validation} / {summary.splitCounts.test}</strong><small>train / validation / test</small></div>
      <div><span>Media</span><strong>{summary.resolution === null ? "—" : `${summary.resolution.width} × ${summary.resolution.height}`}</strong><small>{summary.fps ?? "—"} FPS · {summary.frameCount ?? "—"} frames</small></div>
      <div><span>Generator</span><strong>{summary.generatorIds.join(", ") || "—"}</strong><small>{summary.generatorVersions.join(", ")}</small></div>
      <div><span>Violation</span><strong>{summary.majorCategories.join(", ") || "—"}</strong><small>{summary.violationSubtypes.join(", ")}</small></div>
      <div><span>Blender</span><strong>{summary.blenderVersions.join(", ") || "—"}</strong><small>{new Date(summary.dataset.created_at).toLocaleString()}</small></div>
      <div className={summary.validation.valid ? "summary-valid" : "summary-invalid"}><span>Validation</span><strong>{summary.validation.valid ? "✓ Dataset valid" : `${summary.validation.issues.length} errors`}</strong><small>{summary.experimentName}</small></div>
    </section>
  );
}

function PairInspector({
  bundle,
  onBack,
  onValidationChange,
}: {
  readonly bundle: PairInspectionBundle;
  readonly onBack: () => void;
  readonly onValidationChange: (
    validation: PairInspectionBundle["validation"],
  ) => void;
}): React.JSX.Element {
  const total = bundle.pair.expected_media.total_frames;
  const fps = bundle.pair.expected_media.fps;
  const [mode, setMode] = useState<"VIDEO" | "FRAME">("FRAME");
  const [selectedFrame, setSelectedFrame] = useState(1);
  const [synchronized, setSynchronized] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [frameUrls, setFrameUrls] = useState<{
    correct: string | null;
    incorrect: string | null;
  }>({ correct: null, incorrect: null });
  const [showBoxes, setShowBoxes] = useState(true);
  const [showIds, setShowIds] = useState(true);
  const [showClasses, setShowClasses] = useState(false);
  const [selectedObjectId, setSelectedObjectId] = useState<string | null>(
    bundle.correct.objects[0]?.object_id ?? null,
  );
  const correctVideo = useRef<HTMLVideoElement>(null);
  const incorrectVideo = useRef<HTMLVideoElement>(null);
  const temporal = bundle.incorrect.temporal;

  const setFrame = (frame: number, seekVideos = true): void => {
    const next = clampFrame(frame, total);
    setSelectedFrame(next);
    if (seekVideos) {
      const time = timeForFrame(next, fps);
      if (correctVideo.current !== null) correctVideo.current.currentTime = time;
      if (synchronized && incorrectVideo.current !== null) {
        incorrectVideo.current.currentTime = time;
      }
    }
  };

  useEffect(() => {
    let active = true;
    void Promise.all([
      window.physynth
        .getDatasetFrameUrl(bundle.pair.pair_id, "correct", selectedFrame)
        .catch(() => null),
      window.physynth
        .getDatasetFrameUrl(bundle.pair.pair_id, "incorrect", selectedFrame)
        .catch(() => null),
    ]).then(([correct, incorrect]) => {
      if (active) setFrameUrls({ correct, incorrect });
    });
    return () => {
      active = false;
    };
  }, [bundle.pair.pair_id, selectedFrame]);

  useEffect(() => {
    const handler = (event: KeyboardEvent): void => {
      if (
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (event.key === "ArrowLeft") setFrame(previousFrame(selectedFrame, total));
      else if (event.key === "ArrowRight") setFrame(nextFrame(selectedFrame, total));
      else if (event.code === "Space" && mode === "VIDEO") {
        event.preventDefault();
        void togglePlayback();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  const togglePlayback = async (): Promise<void> => {
    const videos = [correctVideo.current, incorrectVideo.current].filter(
      (entry): entry is HTMLVideoElement => entry !== null,
    );
    if (playing) {
      for (const video of videos) video.pause();
      setPlaying(false);
    } else {
      await Promise.all(
        (synchronized ? videos : videos.slice(0, 1)).map((video) => video.play()),
      );
      setPlaying(true);
    }
  };

  const correctObjects =
    bundle.correct.frames.find((frame) => frame.frame === selectedFrame)
      ?.objects ?? [];
  const incorrectObjects =
    bundle.incorrect.frames.find((frame) => frame.frame === selectedFrame)
      ?.objects ?? [];
  const selectedMetadata =
    bundle.incorrect.objects.find(
      (object) => object.object_id === selectedObjectId,
    ) ?? null;
  const stateDiff =
    selectedObjectId === null
      ? []
      : compareObjectState(
          frameObject(bundle.correct, selectedFrame, selectedObjectId),
          frameObject(bundle.incorrect, selectedFrame, selectedObjectId),
        );
  const eventById = new Map(
    bundle.incorrect.events.map((event) => [event.event_id, event]),
  );

  return (
    <div className="pair-inspector-page">
      <div className="page-toolbar inspector-toolbar">
        <div>
          <button className="text-button" onClick={onBack} type="button">← Back to pairs</button>
          <span className="section-kicker">M12–M13 · synchronized review</span>
          <h2>{bundle.pair.pair_id}</h2>
          <p>{bundle.incorrect.labels.major_category.replaceAll("_", " ")} / {bundle.incorrect.labels.subtype.replaceAll("_", " ")}</p>
        </div>
        <div className="toolbar-actions">
          <label className="sync-toggle">
            <input
              checked={synchronized}
              onChange={(event) => setSynchronized(event.target.checked)}
              type="checkbox"
            />
            Synchronized
          </label>
          <button
            className="secondary-button"
            onClick={() =>
              void window.physynth
                .validateBrowserPair(bundle.pair.pair_id)
                .then(onValidationChange)
            }
            type="button"
          >
            Validate Pair
          </button>
          <div className="mode-switch">
            <button className={mode === "VIDEO" ? "active" : ""} onClick={() => setMode("VIDEO")} type="button">Video</button>
            <button className={mode === "FRAME" ? "active" : ""} onClick={() => setMode("FRAME")} type="button">Frame</button>
          </div>
        </div>
      </div>

      <section className="quick-jumps">
        {[
          ["Violation start", temporal.violation_start_frame],
          ["Violation end", temporal.violation_end_frame],
          ["Observed effect", temporal.observed_effect_frame],
          ["Cause", temporal.cause_frame],
          ["Expected effect", temporal.expected_effect_frame],
        ].map(([label, frame]) => (
          <button
            disabled={frame === null}
            key={String(label)}
            onClick={() => typeof frame === "number" && setFrame(frame)}
            type="button"
          >
            {label}: {frame ?? "—"}
          </button>
        ))}
      </section>

      {mode === "VIDEO" ? (
        <section className="pair-viewers video-viewers">
          <div><div className="viewer-label correct">Correct</div><video
            controls
            onPause={() => setPlaying(false)}
            onPlay={() => setPlaying(true)}
            onSeeked={(event) => {
              const frame = frameFromTime(event.currentTarget.currentTime, fps, total);
              setSelectedFrame(frame);
              if (synchronized && incorrectVideo.current !== null) {
                incorrectVideo.current.currentTime = timeForFrame(frame, fps);
              }
            }}
            onTimeUpdate={(event) =>
              setSelectedFrame(
                frameFromTime(event.currentTarget.currentTime, fps, total),
              )
            }
            ref={correctVideo}
            src={bundle.resources.correctVideo}
          /></div>
          <div><div className="viewer-label incorrect">Incorrect</div><video
            controls
            onSeeked={(event) => {
              if (synchronized && correctVideo.current !== null) {
                const frame = frameFromTime(event.currentTarget.currentTime, fps, total);
                correctVideo.current.currentTime = timeForFrame(frame, fps);
                setSelectedFrame(frame);
              }
            }}
            ref={incorrectVideo}
            src={bundle.resources.incorrectVideo}
          /></div>
        </section>
      ) : (
        <>
          <section className="overlay-controls">
            <label><input checked={showBoxes} onChange={(event) => setShowBoxes(event.target.checked)} type="checkbox" />Bounding boxes</label>
            <label><input checked={showIds} onChange={(event) => setShowIds(event.target.checked)} type="checkbox" />Object IDs</label>
            <label><input checked={showClasses} onChange={(event) => setShowClasses(event.target.checked)} type="checkbox" />Object class</label>
          </section>
          <section className="pair-viewers">
            <AnnotatedFrame
              height={bundle.pair.expected_media.height}
              label="Correct"
              metadata={bundle.correct.objects}
              objects={correctObjects}
              onSelectObject={setSelectedObjectId}
              resourceUrl={frameUrls.correct}
              selectedObjectId={selectedObjectId}
              showBoxes={showBoxes}
              showClasses={showClasses}
              showIds={showIds}
              width={bundle.pair.expected_media.width}
            />
            <AnnotatedFrame
              height={bundle.pair.expected_media.height}
              label="Incorrect"
              metadata={bundle.incorrect.objects}
              objects={incorrectObjects}
              onSelectObject={setSelectedObjectId}
              resourceUrl={frameUrls.incorrect}
              selectedObjectId={selectedObjectId}
              showBoxes={showBoxes}
              showClasses={showClasses}
              showIds={showIds}
              width={bundle.pair.expected_media.width}
            />
          </section>
        </>
      )}

      <section className="frame-controls">
        <button onClick={() => setFrame(previousFrame(selectedFrame, total))} type="button">Previous</button>
        <button onClick={() => void togglePlayback()} type="button" disabled={mode !== "VIDEO"}>{playing ? "Pause" : "Play"}</button>
        <label>Frame <input min="1" max={total} type="number" value={selectedFrame} onChange={(event) => setFrame(Number(event.target.value))} /></label>
        <strong>{selectedFrame} / {total}</strong>
        <button onClick={() => setFrame(nextFrame(selectedFrame, total))} type="button">Next</button>
      </section>

      <TemporalTimeline
        events={bundle.incorrect.events}
        onSelectFrame={setFrame}
        selectedFrame={selectedFrame}
        temporal={temporal}
      />

      <section className="inspection-panels">
        <details open>
          <summary>Events and causal relationships</summary>
          <div className="event-list">
            {bundle.incorrect.events.map((event) => (
              <button key={event.event_id} onClick={() => setFrame(event.frame)} type="button">
                <strong>Frame {event.frame}</strong>
                <span>{event.type}</span>
                <small>{event.participants.join(" ↔ ")}</small>
              </button>
            ))}
          </div>
          {bundle.incorrect.relationships.map((relationship) => {
            const cause = eventById.get(relationship.cause_event);
            const effect = eventById.get(relationship.effect_event);
            return (
              <div className="causal-card" key={relationship.relationship_id}>
                <div><span>Expected order</span><strong>{cause?.type ?? relationship.cause_event} → {effect?.type ?? relationship.effect_event}</strong></div>
                <div><span>Observed order</span><strong>{relationship.observed_order === "EFFECT_BEFORE_CAUSE" ? `${effect?.type} → ${cause?.type}` : `${cause?.type} → ${effect?.type}`}</strong></div>
                <div className={relationship.violated ? "causal-violation" : "causal-valid"}>{relationship.violated ? "PHYSICS VIOLATION" : "VALID"}</div>
              </div>
            );
          })}
        </details>

        <details open>
          <summary>Objects and correct/incorrect state</summary>
          <div className="object-tabs">
            {bundle.incorrect.objects.map((object) => (
              <button className={selectedObjectId === object.object_id ? "active" : ""} key={object.object_id} onClick={() => setSelectedObjectId(object.object_id)} type="button">
                {object.object_id} {object.object_class === undefined ? "" : `· ${object.object_class}`}
              </button>
            ))}
          </div>
          {selectedMetadata !== null && (
            <div className="object-metadata">
              {Object.entries(selectedMetadata).map(([key, value]) => (
                <div key={key}><span>{key.replaceAll("_", " ")}</span><strong>{displayValue(value)}</strong></div>
              ))}
            </div>
          )}
          <div className="state-diff">
            <div className="state-diff-heading"><span>Field</span><span>Correct</span><span>Incorrect</span></div>
            {stateDiff.map((entry) => (
              <div className={entry.differs ? "differs" : ""} key={entry.field}>
                <strong>{entry.field}</strong>
                <code>{displayValue(entry.correct)}</code>
                <code>{displayValue(entry.incorrect)}</code>
              </div>
            ))}
          </div>
        </details>

        <details>
          <summary>Metadata</summary>
          <div className="metadata-grid">
            <div><span>Pair seed</span><strong>{bundle.pair.base_seed}</strong></div>
            <div><span>Dataset seed</span><strong>{displayValue(bundle.incorrect.reproducibility.dataset_seed)}</strong></div>
            <div><span>Generator</span><strong>{displayValue(bundle.incorrect.reproducibility.generator_id)}</strong></div>
            <div><span>Generator version</span><strong>{displayValue(bundle.incorrect.reproducibility.generator_version)}</strong></div>
            <div><span>Blender</span><strong>{displayValue(bundle.incorrect.reproducibility.blender_version)}</strong></div>
            <div><span>Script SHA-256</span><strong>{displayValue(bundle.incorrect.reproducibility.script_sha256)}</strong></div>
            <div><span>Resolution</span><strong>{bundle.pair.expected_media.width} × {bundle.pair.expected_media.height}</strong></div>
            <div><span>FPS / frames</span><strong>{fps} / {total}</strong></div>
          </div>
          <pre className="metadata-json">{JSON.stringify(bundle.parameters, null, 2)}</pre>
        </details>

        <details>
          <summary>Raw canonical annotations</summary>
          <div className="raw-annotations">
            <div><strong>Correct</strong><pre>{JSON.stringify(bundle.correct, null, 2)}</pre></div>
            <div><strong>Incorrect</strong><pre>{JSON.stringify(bundle.incorrect, null, 2)}</pre></div>
          </div>
        </details>

        <details open={!bundle.validation.valid}>
          <summary>Pair validation · {bundle.validation.valid ? "✓ valid" : `${bundle.validation.issues.length} errors`}</summary>
          {bundle.validation.issues.length === 0 ? (
            <p className="validation-success">Correct and incorrect samples, frames, identities, media metadata, and temporal evidence pass canonical validation.</p>
          ) : (
            <div className="validation-issues">
              {bundle.validation.issues.map((issue, index) => (
                <div key={`${issue.code}-${index}`}><strong>{issue.code}</strong><span>{issue.path}</span><p>{issue.message}</p></div>
              ))}
            </div>
          )}
        </details>
      </section>
    </div>
  );
}

