# IPC Design

IPC is command/query oriented and allow-listed. Renderers never choose channel
names dynamically.

## M1 preload surface

```ts
interface PhysSynthDesktopApi {
  getAppInfo(): Promise<{
    name: string;
    version: string;
    platform: NodeJS.Platform;
  }>;
  getBlenderStatus(): Promise<BlenderStatus>;
  detectBlender(): Promise<BlenderStatus>;
  locateBlender(): Promise<BlenderStatus>;
  getBuiltInScript(): Promise<ScriptFileResult>;
  hashScript(source: unknown): Promise<ScriptHashResult>;
  loadScript(): Promise<ScriptFileResult>;
  saveScript(source: unknown, suggestedName: unknown): Promise<ScriptFileResult>;
  getScriptValidationStatus(): Promise<ScriptValidationStatus>;
  validateScript(request: ScriptValidationRequest): Promise<ScriptValidationStatus>;
  cancelScriptValidation(): Promise<ScriptValidationStatus>;
  openScriptValidationLogs(): Promise<boolean>;
  onScriptValidationChanged(
    listener: (status: ScriptValidationStatus) => void,
  ): () => void;
}
```

`locateBlender`, `loadScript`, and `saveScript` use main-process native pickers;
no renderer-provided path is accepted. Script requests accept only source,
identity, and a suggested display name. The main process owns validation paths,
process creation, size enforcement, and controlled log opening. The renderer
cannot invoke arbitrary executable verification, filesystem access, or process
creation.

## Other application surface

```ts
interface PhysSynthApi {
  blender: {
    status(): Promise<BlenderInstallation | null>;
    detect(): Promise<BlenderInstallation | null>;
    locate(): Promise<BlenderInstallation | null>;
  };
  experiments: {
    save(config: ExperimentConfig): Promise<void>;
    load(): Promise<ExperimentConfig | null>;
  };
  jobs: {
    list(): Promise<readonly JobRecord[]>;
    enqueue(config: ExperimentConfig): Promise<JobRecord>;
    cancel(jobId: string): Promise<void>;
    subscribe(listener: (event: JobEvent) => void): () => void;
  };
  datasets: {
    chooseOutputDirectory(): Promise<string | null>;
    inspect(directory: string): Promise<DatasetSummary>;
  };
}
```

Every request and response will be validated in the main process. Paths returned
by native pickers are opaque to the renderer and accepted only by operations
whose scope requires them. No generic `readFile`, `writeFile`, or `spawn` method
will be exposed.

Subscriptions return an unsubscribe function and use bounded event payloads;
full logs remain on disk.
