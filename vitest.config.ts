// Tests run plain TypeScript in Node: the domain code needs no Svelte, no SvelteKit and no browser, so they don't
// load the app's Vite config (sharing it with SvelteKit made Vitest fail at random in B Keeper).
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
