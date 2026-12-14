// Usage: node scripts/with-env.mjs <command…>
// Runs a command with the settings in wappify-backend/.env. Anything already set wins.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "../wappify-backend/.env");
if (fs.existsSync(file)) process.loadEnvFile(file);
const [command, ...args] = process.argv.slice(2);
process.exit(spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32" }).status ?? 1);
