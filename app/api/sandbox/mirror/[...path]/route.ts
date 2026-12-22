// Proxy for the Alpine package mirror.
//
// The guest's apk talks plain HTTP to the mirror, which the sandbox network
// answers with fetch() from this route (see lib/sandbox/sandbox.ts). Fetching
// the mirror here, on the server, avoids CORS entirely, so package installs
// work with no external proxy.

import { MIRROR_UPSTREAM } from "@/lib/sandbox/mirror";

const FORWARD_REQUEST = ["if-none-match", "if-modified-since", "range", "accept"];
const FORWARD_RESPONSE = [
	"content-type",
	"content-length",
	"content-range",
	"accept-ranges",
	"etag",
	"last-modified",
];

export async function GET(request: Request, context: RouteContext<"/api/sandbox/mirror/[...path]">) {
	const { path } = await context.params;
	const url = new URL(request.url);
	const target = `${MIRROR_UPSTREAM}/${path.join("/")}${url.search}`;

	const headers = new Headers();
	for (const name of FORWARD_REQUEST) {
		const value = request.headers.get(name);
		if (value) headers.set(name, value);
	}

	const upstream = await fetch(target, { headers, cache: "no-store" });
	const out = new Headers();
	for (const name of FORWARD_RESPONSE) {
		const value = upstream.headers.get(name);
		if (value) out.set(name, value);
	}
	return new Response(upstream.body, { status: upstream.status, headers: out });
}
