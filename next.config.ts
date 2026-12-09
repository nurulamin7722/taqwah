import type { NextConfig } from "next";

// Names this build. The installable app (components/pwa) compares it with what the server
// reports at /api/app-version and offers "Update now" when a new version is deployed.
const buildId = process.env.APP_VERSION || process.env.COMMIT_REF || `build-${Date.now().toString(36)}`;

const nextConfig: NextConfig = {
  env: { NEXT_PUBLIC_BUILD_ID: buildId },
  reactStrictMode: true,
};

export default nextConfig;
