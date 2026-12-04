import { z } from "zod";
import { ApiError } from "../middleware/errorHandler";

/**
 * Parse a request body against a Zod schema. On failure, throws a 400
 * whose message lists every validation issue (the same text the routes
 * used to build inline, fifteen times over). `label` prefixes the detail
 * — e.g. "Invalid profile: …" — and is omitted for endpoints that return
 * the bare issue list.
 */
export function parseBody<T>(
  schema: z.ZodType<T>,
  body: unknown,
  label?: string,
): T {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const detail = parsed.error.issues.map((i) => i.message).join("; ");
    throw new ApiError(400, label ? `${label}: ${detail}` : detail);
  }
  return parsed.data;
}

/** UUID-shaped id (any version), as the routes used to test inline. */
export function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}
