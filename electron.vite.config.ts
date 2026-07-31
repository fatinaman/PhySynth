import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));
const fromRoot = (...segments: readonly string[]): string =>
  resolve(projectRoot, ...segments);

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: fromRoot("dist/main"),
      rollupOptions: {
        input: fromRoot("apps/desktop/src/main/index.ts"),
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: fromRoot("dist/preload"),
      rollupOptions: {
        input: fromRoot("apps/desktop/src/preload/index.ts"),
        output: {
          format: "cjs",
          entryFileNames: "[name].cjs",
        },
      },
    },
  },
  renderer: {
    root: fromRoot("apps/desktop/src/renderer"),
    plugins: [react()],
    build: {
      outDir: fromRoot("dist/renderer"),
      emptyOutDir: true,
      rollupOptions: {
        input: fromRoot("apps/desktop/src/renderer/index.html"),
      },
    },
  },
});
