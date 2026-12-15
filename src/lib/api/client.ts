/**
 * Browser-side API client. Every call goes to the same-origin BFF proxy (/api/pms/*), which attaches
 * the user's JWT from an httpOnly cookie. The token is never visible to client code.
 */

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type Query = Record<string, string | number | boolean | null | undefined>;

interface RequestOptions {
  query?: Query;
  body?: unknown;
  form?: FormData;
  signal?: AbortSignal;
}

const BASE = "/api/pms";

function buildUrl(path: string, query?: Query) {
  const url = `${BASE}/${path.replace(/^\/+/, "")}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

function messageFor(status: number, serverMessage: string | undefined) {
  if (serverMessage) return serverMessage;
  switch (status) {
    case 400:
      return "The request was rejected. Check the values and try again.";
    case 403:
      return "You don't have permission to do that.";
    case 404:
      return "That item no longer exists.";
    case 405:
      return "The server doesn't support this action yet. It may need a newer API deployment.";
    case 409:
      return "Someone else changed this. Refresh and try again.";
    case 502:
    case 503:
    case 504:
      return "The PMT server isn't responding. Try again in a moment.";
    default:
      return "Something went wrong. Try again.";
  }
}

function redirectToLogin() {
  if (typeof window === "undefined") return;
  const next = window.location.pathname + window.location.search;
  // Full reload on purpose: drops all cached client state from the expired session.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/login?expired=1&next=${encodeURIComponent(next)}`);
}

async function request<T>(method: string, path: string, opts: RequestOptions = {}): Promise<T> {
  const headers: HeadersInit = {};
  let body: BodyInit | undefined;
  if (opts.form) {
    body = opts.form;
  } else if (opts.body !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.body);
  }

  let res: Response;
  try {
    res = await fetch(buildUrl(path, opts.query), {
      method,
      headers,
      body,
      signal: opts.signal,
      credentials: "same-origin",
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    throw new ApiError(0, "You appear to be offline. Check your connection.");
  }

  if (res.status === 401) {
    redirectToLogin();
    throw new ApiError(401, "Your session has expired.");
  }

  if (!res.ok) {
    let serverMessage: string | undefined;
    try {
      const data = (await res.json()) as { message?: unknown; title?: unknown; code?: unknown };
      if (data.code === "password_change_required" && typeof window !== "undefined") {
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/change-password");
      }
      if (typeof data.message === "string") serverMessage = data.message;
      else if (typeof data.title === "string") serverMessage = data.title;
    } catch {
      // Non-JSON error body; fall back to a status-based message.
    }
    throw new ApiError(res.status, messageFor(res.status, serverMessage));
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) =>
    request<T>("GET", path, { query, signal }),
  post: <T>(path: string, body?: unknown, query?: Query) => request<T>("POST", path, { body, query }),
  put: <T>(path: string, body?: unknown) => request<T>("PUT", path, { body }),
  patch: <T>(path: string, query?: Query, body?: unknown) => request<T>("PATCH", path, { query, body }),
  delete: <T = void>(path: string) => request<T>("DELETE", path),
  upload: <T>(path: string, form: FormData) => request<T>("POST", path, { form }),
  /** URL for direct browser navigation (downloads). Goes through the proxy, so the cookie applies. */
  url: (path: string, query?: Query) => buildUrl(path, query),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong.";
}
