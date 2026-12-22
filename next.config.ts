import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// The VM boots once per mount; strict mode's double effect in dev would boot two.
	reactStrictMode: false,
	cacheComponents: true,
	partialPrefetching: true,
	// Cross-origin isolation: several emulated CPUs share memory, and the
	// worker transport uses shared memory when the page is isolated.
	// `credentialless` keeps the cross-origin editor scripts loading.
	async headers() {
		return [
			{
				source: "/:path*",
				headers: [
					{ key: "Cross-Origin-Opener-Policy", value: "same-origin" },
					{ key: "Cross-Origin-Embedder-Policy", value: "credentialless" },
				],
			},
		];
	},
	turbopack: {
		rules: {
			"*.css": {
				loaders: ["@tailwindcss/turbopack"],
				as: "*.css",
			},
		},
	},
};

export default nextConfig;
