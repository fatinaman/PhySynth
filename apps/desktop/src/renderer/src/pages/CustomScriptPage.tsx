import { useEffect, useMemo, useState } from "react";
import type {
  ScriptDocument,
  ScriptValidationStatus,
} from "../../../../../../packages/contracts/src/script.js";
import { MAX_SCRIPT_SOURCE_BYTES } from "../../../../../../packages/contracts/src/script.js";
import { Icon } from "../components/Icon.js";
import { MonacoPythonEditor } from "../components/MonacoPythonEditor.js";

interface CustomScriptPageProps {
  readonly blenderAvailable: boolean;
  readonly validation: ScriptValidationStatus;
  readonly onUseInExperiment: (document: ScriptDocument) => void;
}

export function CustomScriptPage({
  blenderAvailable,
  validation,
  onUseInExperiment,
}: CustomScriptPageProps): React.JSX.Element {
  const [builtIn, setBuiltIn] = useState<ScriptDocument | null>(null);
  const [source, setSource] = useState("");
  const [name, setName] = useState("physynth_script.py");
  const [sha256, setSha256] = useState<string | null>(null);
  const [byteLength, setByteLength] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void window.physynth.getBuiltInScript().then((result) => {
      if (mounted && result.ok) {
        setBuiltIn(result.document);
        setSource(result.document.source);
        setName(result.document.name);
        setSha256(result.document.sha256);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const timeout = window.setTimeout(() => {
      void window.physynth.hashScript(source).then((result) => {
        if (!active) return;
        setByteLength(result.byteLength);
        setSha256(result.ok ? result.sha256 : null);
        if (!result.ok) setMessage(result.message);
      });
    }, 120);
    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [source]);

  const currentDocument = useMemo<ScriptDocument | null>(
    () =>
      sha256 === null
        ? null
        : {
            scriptId: `script_${sha256.slice(0, 16)}`,
            name,
            source,
            sha256,
            origin: "EDITOR",
          },
    [name, sha256, source],
  );
  const running =
    validation.state === "PREPARING" || validation.state === "RUNNING";

  const reset = (): void => {
    if (builtIn === null) return;
    setSource(builtIn.source);
    setName(builtIn.name);
    setSha256(builtIn.sha256);
    setDirty(false);
    setMessage("Safe built-in example restored.");
  };

  const load = async (): Promise<void> => {
    const result = await window.physynth.loadScript();
    if (result.ok && !result.cancelled) {
      setSource(result.document.source);
      setName(result.document.name);
      setSha256(result.document.sha256);
      setDirty(false);
      setMessage(`Loaded ${result.document.name}.`);
    } else if (!result.ok) {
      setMessage(`${result.code}: ${result.message}`);
    }
  };

  const save = async (): Promise<void> => {
    const result = await window.physynth.saveScript(source, name);
    if (result.ok && !result.cancelled) {
      setName(result.document.name);
      setDirty(false);
      setMessage(`Saved ${result.document.name}.`);
    } else if (!result.ok) {
      setMessage(`${result.code}: ${result.message}`);
    }
  };

  const validate = async (): Promise<void> => {
    if (currentDocument === null) return;
    setMessage(null);
    await window.physynth.validateScript({
      scriptId: currentDocument.scriptId,
      name: currentDocument.name,
      source: currentDocument.source,
    });
  };

  return (
    <div className="script-page">
      <div className="script-warning">
        <Icon name="alert" size={20} />
        <div>
          <strong>Native Python execution</strong>
          <span>
            Custom Blender scripts execute Python code with your current user
            permissions. Only run scripts you trust. Scripts are not sandboxed.
          </span>
        </div>
      </div>

      <div className="script-toolbar">
        <div>
          <span className="section-kicker">M4 · Blender Python</span>
          <h2>{name}{dirty ? " *" : ""}</h2>
        </div>
        <div className="toolbar-actions">
          <button className="secondary-button" onClick={reset} type="button">Load safe example</button>
          <button className="secondary-button" disabled={builtIn === null} onClick={reset} type="button">Reset example</button>
          <button className="secondary-button" onClick={() => void load()} type="button">Load .py</button>
          <button className="secondary-button" disabled={sha256 === null} onClick={() => void save()} type="button">Save .py</button>
          <button
            className="secondary-button"
            disabled={currentDocument === null}
            onClick={() => currentDocument !== null && onUseInExperiment(currentDocument)}
            type="button"
          >
            Use in experiment
          </button>
          {running ? (
            <button className="primary-button cancel-validation" onClick={() => void window.physynth.cancelScriptValidation()} type="button">Cancel validation</button>
          ) : (
            <button className="primary-button" disabled={!blenderAvailable || currentDocument === null} onClick={() => void validate()} type="button"><Icon name="check" size={16} />Validate script</button>
          )}
        </div>
      </div>

      <div className="script-metadata">
        <span>SHA-256 <strong>{sha256 ?? "Unavailable"}</strong></span>
        <span className={byteLength > MAX_SCRIPT_SOURCE_BYTES ? "limit-exceeded" : ""}>
          UTF-8 size <strong>{byteLength.toLocaleString()} / {MAX_SCRIPT_SOURCE_BYTES.toLocaleString()} bytes</strong>
        </span>
        <span>Blender <strong>{blenderAvailable ? "Available" : "Not detected"}</strong></span>
      </div>
      {message !== null && <div className="form-message">{message}</div>}

      <section className="script-workspace">
        <div className="editor-panel">
          <MonacoPythonEditor
            value={source}
            onChange={(value) => {
              setSource(value);
              setDirty(true);
            }}
          />
        </div>
        <aside className="validation-panel">
          <div className="validation-heading">
            <div>
              <span className="section-kicker">Validation status</span>
              <h3>{validation.state}</h3>
            </div>
            <span className={`runtime-state ${validation.state.toLowerCase()}`}>{validation.lastEvent ?? "M4"}</span>
          </div>
          <p>{validation.progressMessage}</p>
          {validation.error !== null && <pre className="runtime-error script-error">{validation.error}</pre>}
          <div className="recent-output">
            {validation.recentOutput.length === 0 ? (
              <span className="no-output">Blender output will appear here.</span>
            ) : (
              validation.recentOutput.map((entry, index) => (
                <div className={`output-line ${entry.stream.toLowerCase()}`} key={`${index}-${entry.line}`}>
                  <span>{entry.stream}</span>
                  <code>{entry.line}</code>
                </div>
              ))
            )}
          </div>
          {validation.jobId !== null && (
            <button className="text-button open-validation-logs" onClick={() => void window.physynth.openScriptValidationLogs()} type="button">
              Open complete logs <Icon name="arrow" size={15} />
            </button>
          )}
        </aside>
      </section>
    </div>
  );
}
