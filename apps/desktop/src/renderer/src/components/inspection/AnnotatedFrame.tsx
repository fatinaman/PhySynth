import type {
  BrowserFrameObject,
  BrowserObjectMetadata,
} from "../../../../../../../packages/contracts/src/browser.js";

interface AnnotatedFrameProps {
  readonly label: string;
  readonly resourceUrl: string | null;
  readonly objects: readonly BrowserFrameObject[];
  readonly metadata: readonly BrowserObjectMetadata[];
  readonly width: number;
  readonly height: number;
  readonly showBoxes: boolean;
  readonly showIds: boolean;
  readonly showClasses: boolean;
  readonly selectedObjectId: string | null;
  readonly onSelectObject: (objectId: string) => void;
}

export function AnnotatedFrame({
  label,
  resourceUrl,
  objects,
  metadata,
  width,
  height,
  showBoxes,
  showIds,
  showClasses,
  selectedObjectId,
  onSelectObject,
}: AnnotatedFrameProps): React.JSX.Element {
  const byId = new Map(metadata.map((entry) => [entry.object_id, entry]));
  return (
    <div className="annotated-frame">
      <div className="viewer-label">{label}</div>
      <div className="frame-canvas" style={{ aspectRatio: `${width} / ${height}` }}>
        {resourceUrl === null ? (
          <div className="frame-missing">Frame file missing</div>
        ) : (
          <img
            alt={`${label} exact persisted frame`}
            draggable={false}
            onError={(event) => {
              event.currentTarget.style.display = "none";
              event.currentTarget.parentElement?.classList.add("missing");
            }}
            src={resourceUrl}
          />
        )}
        {showBoxes &&
          objects.map((object) => {
            const box = object.bbox_2d;
            if (box === null || box === undefined || object.visible === false) {
              return null;
            }
            const objectClass = byId.get(object.object_id)?.object_class;
            return (
              <button
                className={
                  selectedObjectId === object.object_id
                    ? "bbox-overlay selected"
                    : "bbox-overlay"
                }
                key={object.object_id}
                onClick={() => onSelectObject(object.object_id)}
                style={{
                  left: `${(box.x_min / width) * 100}%`,
                  top: `${(box.y_min / height) * 100}%`,
                  width: `${((box.x_max - box.x_min + 1) / width) * 100}%`,
                  height: `${((box.y_max - box.y_min + 1) / height) * 100}%`,
                }}
                type="button"
              >
                {(showIds || showClasses) && (
                  <span>
                    {showIds ? object.object_id : ""}
                    {showIds && showClasses && objectClass !== undefined
                      ? " · "
                      : ""}
                    {showClasses ? objectClass : ""}
                  </span>
                )}
              </button>
            );
          })}
      </div>
    </div>
  );
}

