import type { PhysSynthDesktopApi } from "../../shared/desktop-api.js";

declare global {
  interface Window {
    readonly physynth: PhysSynthDesktopApi;
  }
}

export {};
