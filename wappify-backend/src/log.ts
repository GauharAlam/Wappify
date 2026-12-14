const write = (level: "info" | "warn" | "error", scope: string, message: string, extra?: unknown) => {
  const detail = extra instanceof Error ? extra.message : extra === undefined ? "" : JSON.stringify(extra);
  console[level === "info" ? "log" : level](`[${scope}] ${message}${detail ? ` ${detail}` : ""}`);
};

/** Never pass message bodies or full phone numbers here. */
export const log = {
  info: (scope: string, message: string, extra?: unknown) => write("info", scope, message, extra),
  warn: (scope: string, message: string, extra?: unknown) => write("warn", scope, message, extra),
  error: (scope: string, message: string, extra?: unknown) => write("error", scope, message, extra),
};

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : "Unknown error";
