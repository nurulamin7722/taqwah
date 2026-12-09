import type { NextConfig } from "next";
import { execSync } from "node:child_process";

// Names this build. The installable app (components/pwa) compares it with what the server
// reports at /api/app-version and offers "Update now" when a new version is deployed.
//
// It must be the SAME value everywhere: next.config is evaluated again in every build worker and
// on `next start`, so a bare Date.now() here gave the client and server different ids and the
// update prompt (and silent reload) fired on every visit. We pick it once, pass it to the
// workers through process.env, and hand it to Next as the build id, which writes it to
// .next/BUILD_ID for the version route to read at runtime.
function resolveBuildId(): string {
  const fromEnv = process.env.NEXT_PUBLIC_BUILD_ID || process.env.APP_VERSION || process.env.COMMIT_REF;
  if (fromEnv) return fromEnv;
  try {
    const sha = execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    const dirty = execSync("git status --porcelain", { stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
    if (sha) return dirty ? `${sha}-${Date.now().toString(36)}` : sha;
  } catch {
    /* no git in this environment */
  }
  return `build-${Date.now().toString(36)}`;
}

const buildId = resolveBuildId();
process.env.NEXT_PUBLIC_BUILD_ID = buildId; // inherited by build workers

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  generateBuildId: () => buildId,
  reactStrictMode: true,
};

export default nextConfig;
