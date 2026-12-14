// Usage: node scripts/with-test-db.mjs <command…>
// Runs a command against a throwaway database. Set TEST_DATABASE_URL to use your own (CI does).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { startPostgres } from "./local-postgres.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const freePort = () =>
  new Promise((resolve) => {
    const server = net.createServer().listen(0, () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });

let database = null;
let url = process.env.TEST_DATABASE_URL;
const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wappify-test-")), "db");
if (!url) {
  database = await startPostgres({ dir, port: await freePort(), persistent: false });
  url = database.url;
}

const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };
const migrate = spawnSync("npx", ["prisma", "migrate", "deploy"], { cwd: path.join(root, "packages/db"), env, encoding: "utf8" });
let code = migrate.status ?? 1;
if (code !== 0) {
  console.error(migrate.stdout, migrate.stderr);
} else {
  const [command, ...args] = process.argv.slice(2);
  code = await new Promise((resolve) => {
    spawn(command, args, { stdio: "inherit", env }).on("exit", (status) => resolve(status ?? 1));
  });
}
await database?.stop();
fs.rmSync(path.dirname(dir), { recursive: true, force: true });
process.exit(code);
