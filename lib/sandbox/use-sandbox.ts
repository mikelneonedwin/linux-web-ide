"use client";

import { useEffect, useState } from "react";
import { Sandbox, type SandboxState } from "./sandbox";

export interface SandboxSession {
	sandbox: Sandbox | null;
	state: SandboxState;
	error: Error | null;
}

/** Boots one VM for the lifetime of the component. */
export function useSandbox(): SandboxSession {
	const [sandbox, setSandbox] = useState<Sandbox | null>(null);
	const [state, setState] = useState<SandboxState>("booting");
	const [error, setError] = useState<Error | null>(null);

	useEffect(() => {
		let cancelled = false;
		let started: Sandbox | null = null;

		Sandbox.boot()
			.then(async (instance) => {
				started = instance;
				if (cancelled) {
					instance.dispose();
					return;
				}
				await instance.startShell();
				if (cancelled) return;
				setSandbox(instance);
				setState("ready");
			})
			.catch((cause: unknown) => {
				if (cancelled) return;
				setError(cause instanceof Error ? cause : new Error(String(cause)));
				setState("error");
			});

		return () => {
			cancelled = true;
			started?.dispose();
		};
	}, []);

	useEffect(() => {
		if (!sandbox || process.env.NODE_ENV === "production") return;
		window.__sandbox = sandbox;
		return () => {
			delete window.__sandbox;
		};
	}, [sandbox]);

	return { sandbox, state, error };
}

// Dev-only handle for automated checks (removed from production builds).
declare global {
	interface Window {
		__sandbox?: Sandbox;
	}
}
