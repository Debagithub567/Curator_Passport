import type { NextConfig } from "next";
import path from 'node:path';
const repositoryRoot = path.resolve(process.cwd(), '..');
const deploymentManifest = path.resolve(process.cwd(), process.env.CURATOR_MANIFEST_PATH ?? '../deployments/sepolia/manifest.json');
if (!deploymentManifest.startsWith(repositoryRoot + path.sep) || path.basename(deploymentManifest) !== 'manifest.json') {
  throw new Error('Build manifest must be a manifest.json inside the repository');
}
const manifestTrace = path.relative(process.cwd(), deploymentManifest);
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false,
  outputFileTracingRoot: repositoryRoot,
  outputFileTracingIncludes: {
    '/api/passport': [manifestTrace, path.join(path.dirname(manifestTrace), 'abis/*.json')],
  },
  webpack(config) {
    config.resolve.extensionAlias = { ...config.resolve.extensionAlias, ".js": [".ts", ".tsx", ".js"] };
    return config;
  },
};
export default nextConfig;
