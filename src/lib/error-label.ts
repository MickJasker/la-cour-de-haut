/**
 * An error's name and code only. Messages can quote guest data: Drizzle's lists
 * the query values, Postgres' the failing row, and a JSON error the payload.
 */
export function errorLabel(err: unknown): string {
  const source = err instanceof Error ? (err.cause ?? err) : err;
  if (!(source instanceof Error)) return "unknown error";
  return "code" in source && typeof source.code === "string"
    ? `${source.name} ${source.code}`
    : source.name;
}
