// Proxy for the package mirrors the guest talks to over plain HTTP.
//
// The sandbox network answers each host in MIRROR_HOSTS with fetch() from
// this route (see lib/sandbox/sandbox.ts). Fetching the real mirror here, on
// the server, avoids CORS entirely, so apk and npm work with no external
// proxy.

import { isMirrorHost } from "@/lib/sandbox/mirror";

const FORWARD_REQUEST = ["if-none-match", "if-modified-since", "range", "accept"];
// content-length is left out on purpose: fetch decodes a compressed upstream
// body, so the upstream length would no longer match what we pass on.
const FORWARD_RESPONSE = [
	"content-type",
	"content-range",
	"accept-ranges",
	"etag",
	"last-modified",
	"location",
];

export async function GET(
	request: Request,
	context: RouteContext<"/api/sandbox/mirror/[upstream]/[...path]">,
) {
	const { upstream, path } = await context.params;
	if (!isMirrorHost(upstream)) {
		return new Response("unknown upstream", { status: 404 });
	}
	const url = new URL(request.url);
	const target = `https://${upstream}/${path.join("/")}${url.search}`;

	const headers = new Headers();
	for (const name of FORWARD_REQUEST) {
		const value = request.headers.get(name);
		if (value) headers.set(name, value);
	}

	const response = await fetchWithRetry(target, headers);
	const out = new Headers();
	for (const name of FORWARD_RESPONSE) {
		const value = response.headers.get(name);
		if (value) out.set(name, value);
	}
	return new Response(response.body, { status: response.status, headers: out });
}

/** The mirror drops connections now and then; a retry beats an apk 500. */
const FETCH_ATTEMPTS = 3;

async function fetchWithRetry(target: string, headers: Headers): Promise<Response> {
	let lastError: unknown = new Error("fetch failed");
	for (let attempt = 0; attempt < FETCH_ATTEMPTS; attempt++) {
		try {
			return await fetch(target, { headers, cache: "no-store" });
		} catch (error) {
			lastError = error;
			if (attempt < FETCH_ATTEMPTS - 1) {
				await new Promise((resolve) => setTimeout(resolve, 300 * (attempt + 1)));
			}
		}
	}
	throw lastError;
}
