// Shared JSON API request helper — the one place that knows how to call
// the GroundTruth server: auth header, JSON bodies, and the server's
// `{ error: ... }` error shape. Every lib module funnels through here so
// the fetch/token/error handling cannot drift apart again.

import { API_URL } from "./api-config";
import { getToken } from "./auth";

/** Error from an API call, carrying the HTTP status so callers can
 *  tell a 403 (e.g. a recruiter-only report) apart from other failures. */
export class ApiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiHttpError";
    this.status = status;
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, "body"> {
  /**
   * How to authenticate: `"auto"` (default) reads the stored token and
   * throws when signed out; `false` sends no Authorization header
   * (public endpoints, signup/login); a string is an explicit token.
   */
  auth?: false | "auto" | string;
  /** JSON-serialised unless it is already a string or FormData. */
  body?: BodyInit | Record<string, unknown> | null;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { auth = "auto", body, ...init } = options;
  const token =
    auth === "auto" ? getToken() : auth === false ? null : auth;
  if (auth === "auto" && !token) {
    throw new Error("You are signed out — please sign in again.");
  }
  const isForm = body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    body:
      body === undefined || body === null
        ? undefined
        : isForm || typeof body === "string"
          ? body
          : JSON.stringify(body),
    headers: {
      ...(isForm ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 204) return undefined as T;
  const parsed = (await res.json().catch(() => null)) as
    | { error?: string; message?: string }
    | null;
  if (!res.ok) {
    throw new ApiHttpError(
      res.status,
      parsed?.error ?? parsed?.message ?? `Request failed: ${res.status}`,
    );
  }
  return parsed as T;
}
