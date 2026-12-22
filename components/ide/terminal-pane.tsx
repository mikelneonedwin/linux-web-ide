"use client";

import { useEffect, useRef } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { WebglAddon } from "@xterm/addon-webgl";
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

		// WebGL renderer for throughput on heavy output; the DOM renderer stays
		// when WebGL is unavailable (or is lost later).
		let webgl: WebglAddon | null = null;
		try {
			webgl = new WebglAddon();
			webgl.onContextLoss(() => {
				webgl?.dispose();
				webgl = null;
			});
			term.loadAddon(webgl);
		} catch {
			webgl = null;
		}

		// Copy/paste shortcuts belong to the page, not the browser or the shell:
		// Ctrl+Shift+C / Ctrl+Insert copy the selection, Ctrl+Shift+V / Shift+Insert paste.
		term.attachCustomKeyEventHandler((event) => {
			if (event.type !== "keydown") return true;
			const key = event.key.toLowerCase();

			const isCopy =
				(event.ctrlKey && event.shiftKey && key === "c") ||
				(event.ctrlKey && key === "insert") ||
				(event.metaKey && key === "c" && term.hasSelection());
			if (isCopy) {
				event.preventDefault();
				const selection = term.getSelection();
				if (selection) {
					void navigator.clipboard.writeText(selection).catch(() => undefined);
				}
				return false;
			}

			const isPaste =
				(event.ctrlKey && event.shiftKey && key === "v") ||
				(event.shiftKey && key === "insert") ||
				(event.metaKey && key === "v");
			if (isPaste) {
				event.preventDefault();
				void navigator.clipboard
					.readText()
					.then((text) => sandbox.write(text))
					.catch(() => undefined);
				return false;
			}

			return true;
		});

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
			webgl?.dispose();
			term.dispose();
		};
	}, [sandbox]);

	return <div ref={hostRef} className="h-full w-full overflow-hidden px-2 py-1" />;
}
