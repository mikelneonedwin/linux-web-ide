import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	// The VM boots once per mount; strict mode's double effect in dev would boot two.
	reactStrictMode: false,
	cacheComponents: true,
	partialPrefetching: true,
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
