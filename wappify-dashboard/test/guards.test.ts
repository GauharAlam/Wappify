import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";

const app = path.join(import.meta.dirname, "../app");
const files = (dir: string, name: string): string[] =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full, name) : entry.name === name ? [full] : [];
  });
const read = (file: string) => fs.readFileSync(file, "utf8");
const short = (file: string) => path.relative(app, file);

/** Anyone may call these. Adding to this list is a security decision. */
const PUBLIC_ROUTES = new Set([
  "api/demo/login/route.ts", // Answers 404 outside demo mode.
  "api/demo/logout/route.ts",
  "api/images/[id]/route.ts", // Product photos on bills.
  "api/pay/[id]/route.ts", // A customer telling us their UTR.
  "api/webhooks/razorpay-billing/route.ts", // Checks Razorpay's signature.
]);

test("every API handler checks who is asking", () => {
  for (const file of files(path.join(app, "api"), "route.ts")) {
    if (PUBLIC_ROUTES.has(short(file))) continue;
    const source = read(file);
    const handlers = source.match(/export (const|async function|function) (GET|POST|PUT|PATCH|DELETE)\b/g) ?? [];
    const guarded = source.match(/export const (GET|POST|PUT|PATCH|DELETE) = (api|userApi)\(/g) ?? [];
    assert.ok(handlers.length > 0, `${short(file)} has no handlers`);
    assert.equal(guarded.length, handlers.length, `${short(file)} has a handler that isn't wrapped in api() or userApi()`);
  }
});

test("every signed-in page checks for itself, not only in its layout", () => {
  const pages = [...files(path.join(app, "(app)"), "page.tsx"), path.join(app, "admin/page.tsx"), path.join(app, "onboarding/page.tsx")];
  for (const file of pages) {
    assert.match(read(file), /await require(Store|Manager|User|Admin)\(|redirect\(/, `${short(file)} has no guard`);
  }
});
