// npm run demo            Runs the whole product locally: no accounts, keys or database needed.
// npm run demo -- --fresh Starts over with a newly seeded store.
// npm run demo -- --clerk Signs in with your own Clerk keys instead of picking a demo person.
import { randomBytes } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { startPostgres } from "./local-postgres.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const home = path.join(root, ".wappify");
const bin = (name) => path.join(root, "node_modules/.bin", process.platform === "win32" ? `${name}.cmd` : name);
const shell = process.platform === "win32";

const isFree = (port) =>
  new Promise((resolve) => {
    const server = net.createServer().once("error", () => resolve(false));
    server.listen(port, () => server.close(() => resolve(true)));
  });
async function freePort(preferred) {
  let port = preferred;
  while (!(await isFree(port))) port++;
  return port;
}

const withClerk = process.argv.includes("--clerk");
if (withClerk) {
  for (const name of [".env.local", ".env"]) {
    const file = path.join(root, "wappify-dashboard", name);
    if (fs.existsSync(file)) process.loadEnvFile(file);
  }
  const { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: publishable = "", CLERK_SECRET_KEY: secret = "" } = process.env;
  if (!publishable || !secret) {
    console.error("Add NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY and CLERK_SECRET_KEY to wappify-dashboard/.env first.\nBoth are under API keys in your Clerk dashboard.");
    process.exit(1);
  }
  if (!publishable.startsWith("pk_test_") || !secret.startsWith("sk_test_")) {
    console.error("Use your Clerk development keys, which start with pk_test_ and sk_test_. Live keys only work on your own domain.");
    process.exit(1);
  }
}

if (process.argv.includes("--fresh")) fs.rmSync(path.join(home, "db"), { recursive: true, force: true });
fs.mkdirSync(home, { recursive: true });

// Kept between runs so credentials saved in the demo stay readable.
const keyFile = path.join(home, "key");
if (!fs.existsSync(keyFile)) fs.writeFileSync(keyFile, randomBytes(32).toString("hex"), { mode: 0o600 });

console.log("Starting the database…");
const database = await startPostgres({ dir: path.join(home, "db"), port: await freePort(54330), persistent: true });
const apiPort = await freePort(8080);
const webPort = await freePort(3000);
const children = [];

async function stop(code = 0) {
  for (const child of children) child.kill();
  await database.stop().catch(() => {});
  process.exit(code);
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());

// The only thing the demo takes from the backend's .env: it upgrades the built-in assistant to a real one.
const backendEnv = path.join(root, "wappify-backend/.env");
const saved = fs.existsSync(backendEnv) ? parseEnv(fs.readFileSync(backendEnv, "utf8")) : {};

const env = {
  ...process.env,
  OPENROUTER_API_KEY: process.env.OPENROUTER_API_KEY || saved.OPENROUTER_API_KEY || "",
  NODE_ENV: "development",
  DATABASE_URL: database.url,
  DIRECT_URL: database.url,
  CREDENTIALS_ENCRYPTION_KEY: fs.readFileSync(keyFile, "utf8"),
  BACKEND_INTERNAL_API_TOKEN: randomBytes(24).toString("hex"),
  BACKEND_API_URL: `http://localhost:${apiPort}`,
  DASHBOARD_URL: `http://localhost:${webPort}`,
  NEXT_PUBLIC_APP_URL: `http://localhost:${webPort}`,
  PLATFORM_WHATSAPP_NUMBER: "910000000000",
  WAPPIFY_DEMO: withClerk ? "" : "1",
  // Blank on purpose: these win over any .env file, so a demo can never message a real customer or
  // take a real payment.
  TWILIO_ACCOUNT_SID: "",
  TWILIO_AUTH_TOKEN: "",
  TWILIO_WHATSAPP_NUMBER: "",
  RAZORPAY_PLATFORM_KEY_ID: "",
  RAZORPAY_PLATFORM_KEY_SECRET: "",
};

const dbDir = path.join(root, "packages/db");
for (const [label, command, args] of [
  ["Preparing tables…", bin("prisma"), ["migrate", "deploy"]],
  ...(database.isNew ? [["Adding the demo store…", bin("tsx"), ["src/seed.ts"]]] : []),
]) {
  console.log(label);
  const result = spawnSync(command, args, { cwd: dbDir, env, encoding: "utf8", shell });
  if (result.status !== 0) {
    console.error(result.stdout, result.stderr);
    await stop(1);
  }
}

function run(name, command, args, extra = {}) {
  const child = spawn(command, args, { cwd: path.join(root, name), env: { ...env, ...extra }, stdio: "inherit", shell });
  child.on("exit", (code) => stop(code ?? 1));
  children.push(child);
}
run("wappify-backend", bin("tsx"), ["watch", "src/server.ts"], { PORT: String(apiPort) });
run("wappify-dashboard", bin("next"), ["dev", "--turbopack", "-p", String(webPort)]);

console.log(`\n  Wappify is starting at http://localhost:${webPort}\n  ${withClerk ? "Log in with Clerk to set up your own store." : "Sign in as Kavya to see the demo store."} Press Ctrl+C to stop.\n`);
