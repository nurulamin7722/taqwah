import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * GET /api/app-version: the build this server runs. Open pages compare it with their own
 * (NEXT_PUBLIC_BUILD_ID, inlined into the client at build time) and offer "Update now" when it
 * differs. Read from .next/BUILD_ID (written by next.config's generateBuildId) so it is exactly
 * the build being served, not whatever next.config computes when the server starts.
 */
export const dynamic = "force-dynamic";

let cached: string | null = null;
function buildId(): string {
  if (cached) return cached;
  // `next dev` writes "development" there; the env value is the right one in that case.
  if (process.env.NODE_ENV !== "production") return process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
  try {
    cached = readFileSync(join(process.cwd(), ".next", "BUILD_ID"), "utf8").trim();
  } catch {
    cached = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
  }
  return cached || "dev";
}

export function GET() {
  return Response.json({ buildId: buildId() }, { headers: { "Cache-Control": "no-store" } });
}
