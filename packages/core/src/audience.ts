export type Audience =
  | { kind: "all" }
  | { kind: "buyers" }
  | { kind: "leads" }
  | { kind: "lapsed"; days: number }
  | { kind: "tag"; tagId: string }
  | { kind: "contacts"; contactIds: string[] };

/** Narrows untrusted JSON (request bodies, the stored column) to an Audience. */
export function parseAudience(value: unknown): Audience | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  switch (v.kind) {
    case "all":
    case "buyers":
    case "leads":
      return { kind: v.kind };
    case "lapsed": {
      const days = Number(v.days);
      return Number.isInteger(days) && days >= 1 && days <= 730 ? { kind: "lapsed", days } : null;
    }
    case "tag":
      return typeof v.tagId === "string" && v.tagId ? { kind: "tag", tagId: v.tagId } : null;
    case "contacts": {
      const ids = Array.isArray(v.contactIds)
        ? v.contactIds.filter((id): id is string => typeof id === "string" && id.length > 0)
        : [];
      return ids.length > 0 ? { kind: "contacts", contactIds: [...new Set(ids)] } : null;
    }
    default:
      return null;
  }
}
