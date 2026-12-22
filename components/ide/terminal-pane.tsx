"use client";

import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type { Sandbox } from "@/lib/sandbox/sandbox";

const THEME = {
	// Keep the background in sync with --color-ide-bg in app/globals.css.
	background: "#0b0e14",
	foreground: "#d5dae3",
	cursor: "#7ee787",
	selectionBackground: "#2d4b73",
	black: "#1c2128",
	red: "#f47067",
	green: "#7ee787",
	yellow: "#e3b341",
	blue: "#6cb6ff",
	magenta: "#dcbdfb",
	cyan: "#39c5cf",
	white: "#d5dae3",
	brightBlack: "#768390",
	brightRed: "#ff938a",
	brightGreen: "#aff5b4",
	brightYellow: "#f2cc60",
	brightBlue: "#96d0ff",
	brightMagenta: "#ecd4ff",
	brightCyan: "#56d4dd",
	brightWhite: "#f0f3f6",
} as const;

/** The xterm terminal attached to the VM's shell and console. */
export function TerminalPane({ sandbox }: { sandbox: Sandbox }) {
	const hostRef = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const host = hostRef.current;
		if (!host) return;

		const term = new Terminal({
			cursorBlink: true,
			fontSize: 13,
			fontFamily:
				'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace',
			scrollback: 5000,
			theme: THEME,
		});
		const fit = new FitAddon();
		term.loadAddon(fit);
		term.open(host);

		const doFit = () => {
			if (host.clientWidth === 0 || host.clientHeight === 0) return;
			try {
				fit.fit();
				sandbox.resizeShell(term.cols, term.rows);
			} catch {
				// container not measurable yet
			}
		};
		doFit();

		const observer = new ResizeObserver(doFit);
		observer.observe(host);

		const unsubscribe = sandbox.onOutput((chunk) => term.write(chunk));
		const data = term.onData((input) => {
			void sandbox.write(input);
		});

		term.focus();

		return () => {
			observer.disconnect();
			data.dispose();
			unsubscribe();
			term.dispose();
		};
	}, [sandbox]);

	return <div ref={hostRef} className="h-full w-full overflow-hidden px-2 py-1" />;
}
