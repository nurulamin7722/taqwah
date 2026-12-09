/**
 * GET /api/app-version: the build this server runs. Open pages compare it with their own
 * (NEXT_PUBLIC_BUILD_ID, set per build in next.config) and offer "Update now" when it differs.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { buildId: process.env.NEXT_PUBLIC_BUILD_ID ?? "dev" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
