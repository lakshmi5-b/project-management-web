import { connection } from "next/server";
import { UPSTREAM_TIMEOUT_MS, apiBaseUrl } from "@/server/session";

/**
 * Wakes the API when the login page opens, so the sleeping Azure app has started by the time the
 * user submits. Makes an unauthenticated request (expected answer: 401) and reports only whether
 * the server answered. No data passes through.
 */
export async function GET() {
  await connection();
  const started = Date.now();
  try {
    const res = await fetch(`${apiBaseUrl()}/api/projects`, {
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    return Response.json({ reachable: res.status < 500, ms: Date.now() - started }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ reachable: false, ms: Date.now() - started }, { status: 502, headers: { "Cache-Control": "no-store" } });
  }
}
