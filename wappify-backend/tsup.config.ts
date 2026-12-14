import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts"],
  format: ["cjs"],
  target: "node20",
  clean: true,
  sourcemap: true,
  // Workspace packages ship TypeScript source, so bundle them; everything else stays in node_modules.
  noExternal: [/^@wappify\//],
});
