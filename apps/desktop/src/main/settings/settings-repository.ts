import { readFile, rename, writeFile } from "node:fs/promises";

interface PersistedSettings {
  readonly schemaVersion: 1;
  readonly blenderExecutablePath: string | null;
}

export class SettingsRepository {
  public constructor(private readonly settingsPath: string) {}

  public async blenderExecutablePath(): Promise<string | null> {
    try {
      const parsed: unknown = JSON.parse(
        await readFile(this.settingsPath, "utf8"),
      );
      if (
        typeof parsed === "object" &&
        parsed !== null &&
        "schemaVersion" in parsed &&
        parsed.schemaVersion === 1 &&
        "blenderExecutablePath" in parsed &&
        (typeof parsed.blenderExecutablePath === "string" ||
          parsed.blenderExecutablePath === null)
      ) {
        return parsed.blenderExecutablePath;
      }
    } catch {
      // Missing or invalid settings fall back to defaults.
    }
    return null;
  }

  public async saveBlenderExecutablePath(path: string): Promise<void> {
    const settings: PersistedSettings = {
      schemaVersion: 1,
      blenderExecutablePath: path,
    };
    const temporaryPath = `${this.settingsPath}.tmp`;
    await writeFile(temporaryPath, `${JSON.stringify(settings, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    await rename(temporaryPath, this.settingsPath);
  }
}
