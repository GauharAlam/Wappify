import fs from "node:fs";
import path from "node:path";

/** Starts a real Postgres from npm, so local work needs neither Docker nor an install. */
export async function startPostgres({ dir, port, persistent }) {
  const { default: EmbeddedPostgres } = await import("embedded-postgres").catch(() => {
    throw new Error("The bundled Postgres isn't available on this platform. Set DATABASE_URL to your own database instead.");
  });
  const pg = new EmbeddedPostgres({
    databaseDir: dir,
    user: "postgres",
    password: "postgres",
    port,
    persistent,
    onLog() {},
    onError() {},
  });
  const isNew = !fs.existsSync(path.join(dir, "PG_VERSION"));
  if (isNew) await pg.initialise();
  await pg.start();
  if (isNew) await pg.createDatabase("wappify");
  return { url: `postgresql://postgres:postgres@localhost:${port}/wappify`, isNew, stop: () => pg.stop() };
}
