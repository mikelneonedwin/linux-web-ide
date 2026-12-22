/**
 * Hosts the guest reaches over plain HTTP, proxied by the mirror route
 * (app/api/sandbox/mirror). The sandbox network maps each one to the route,
 * so no external Wisp proxy is needed for package installs.
 */
export const ALPINE_MIRROR = "dl-cdn.alpinelinux.org";
export const NPM_REGISTRY = "registry.npmjs.org";

export const MIRROR_HOSTS = [ALPINE_MIRROR, NPM_REGISTRY] as const;

export type MirrorHost = (typeof MIRROR_HOSTS)[number];

export const isMirrorHost = (value: string): value is MirrorHost =>
	MIRROR_HOSTS.some((host) => host === value);
