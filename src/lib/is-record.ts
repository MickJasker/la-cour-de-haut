/** Narrows an unknown value (parsed JSON, a jsonb column) to a keyed object. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}
