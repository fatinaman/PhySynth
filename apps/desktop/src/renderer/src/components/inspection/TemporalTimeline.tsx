import type {
  BrowserPhysicsEvent,
  BrowserTemporalAnnotation,
} from "../../../../../../../packages/contracts/src/browser.js";
import {
  frameFromTimelinePercent,
  timelinePercent,
} from "../../inspection-utils.js";

interface TemporalTimelineProps {
  readonly temporal: BrowserTemporalAnnotation;
  readonly events: readonly BrowserPhysicsEvent[];
  readonly selectedFrame: number;
  readonly onSelectFrame: (frame: number) => void;
}

export function TemporalTimeline({
  temporal,
  events,
  selectedFrame,
  onSelectFrame,
}: TemporalTimelineProps): React.JSX.Element {
  const total = temporal.total_frames;
  const marker = (
    frame: number | null,
    label: string,
    className: string,
  ): React.JSX.Element | null =>
    frame === null ? null : (
      <button
        aria-label={`${label} frame ${frame}`}
        className={`timeline-marker ${className}`}
        onClick={(event) => {
          event.stopPropagation();
          onSelectFrame(frame);
        }}
        style={{ left: `${timelinePercent(frame, total)}%` }}
        title={`${label}: frame ${frame}`}
        type="button"
      >
        <span />
        <strong>{frame}</strong>
      </button>
    );
  const start = temporal.violation_start_frame;
  const end = temporal.violation_end_frame;
  const intervalStyle =
    start === null || end === null
      ? undefined
      : {
          left: `${timelinePercent(start, total)}%`,
          width: `${Math.max(
            1,
            timelinePercent(end, total) - timelinePercent(start, total),
          )}%`,
        };

  return (
    <section className="temporal-timeline">
      <div className="timeline-title">
        <div>
          <span className="section-kicker">Temporal review</span>
          <h3>Frames 1–{total}</h3>
        </div>
        <strong>Selected frame {selectedFrame}</strong>
      </div>
      <div
        className="timeline-track"
        onClick={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          const percent = ((event.clientX - bounds.left) / bounds.width) * 100;
          onSelectFrame(frameFromTimelinePercent(percent, total));
        }}
        role="slider"
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={selectedFrame}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "ArrowLeft") {
            event.preventDefault();
            onSelectFrame(Math.max(1, selectedFrame - 1));
          } else if (event.key === "ArrowRight") {
            event.preventDefault();
            onSelectFrame(Math.min(total, selectedFrame + 1));
          }
        }}
      >
        {intervalStyle !== undefined && (
          <span className="violation-interval" style={intervalStyle} />
        )}
        <span
          className="selected-frame-line"
          style={{ left: `${timelinePercent(selectedFrame, total)}%` }}
        />
        {marker(
          temporal.observed_effect_frame,
          "Observed effect",
          "observed",
        )}
        {marker(temporal.cause_frame, "Cause / collision", "cause")}
        {marker(
          temporal.expected_effect_frame,
          "Expected effect",
          "expected",
        )}
        {events
          .filter(
            (event) =>
              ![
                temporal.observed_effect_frame,
                temporal.cause_frame,
                temporal.expected_effect_frame,
              ].includes(event.frame),
          )
          .map((event) => (
            <button
              className="timeline-marker event"
              key={event.event_id}
              onClick={(click) => {
                click.stopPropagation();
                onSelectFrame(event.frame);
              }}
              style={{ left: `${timelinePercent(event.frame, total)}%` }}
              title={`${event.type}: frame ${event.frame}`}
              type="button"
            >
              <span />
            </button>
          ))}
      </div>
      <div className="timeline-legend">
        <span className="observed">Observed effect</span>
        <span className="cause">Cause / collision</span>
        <span className="expected">Expected effect</span>
        <span className="violation">Violation interval</span>
      </div>
    </section>
  );
}
