import { checkSupport, createKernel, type KernelHandle, type Pty } from "unkernel/web";
import { MIRROR_HOST } from "./mirror";

export type SandboxState = "booting" | "ready" | "exited" | "error";

/** The workspace directory inside the guest (persisted on the data disk). */
export const WORKSPACE_DIR = "/home/user/work";

const KERNEL_URL = "/sandbox/unkernel.wasm";
const DISTRO_URL = "/sandbox/alpine.erofs";
/**
 * Where general guest TCP goes. This demo has no Wisp proxy deployed, so only
 * the Alpine mirror (routed below to our own HTTP proxy) is reachable.
 */
const WISP_URL = "wss://wisp.invalid/wisp";

/**
 * A Linux VM in the browser, booted from the Alpine image over the unkernel
 * kernel. Console and shell output are fanned out to listeners so the
 * terminal can attach (and re-attach) at any time.
 */
export class Sandbox {
	#vm: KernelHandle;
	#shell: Pty | null = null;
	#cols = 100;
	#rows = 30;
	#listeners = new Set<(chunk: Uint8Array) => void>();
	#replay: Uint8Array[] = [];
	#replayBytes = 0;
	#disposed = false;

	private constructor(vm: KernelHandle) {
		this.#vm = vm;
	}

	static async boot(): Promise<Sandbox> {
		const support = await checkSupport();
		if (!support.ok) {
			throw new Error(
				`This browser cannot run the Linux VM yet: ${support.problems.join("; ")}`,
			);
		}

		const origin = window.location.origin;
		const vm = await createKernel({
			kernel: KERNEL_URL,
			distro: DISTRO_URL,
			memoryMiB: 1024,
			worker: true,
			// Persistent disk: installed packages and the workspace survive a reload.
			disks: [{ kind: "data", template: "bundled", backend: "opfs" }],
			net: {
				kind: "net",
				backend: {
					kind: "wisp",
					servers: WISP_URL,
					// Plain HTTP to the Alpine mirror is answered by our own proxy route,
					// so package installs need no external Wisp server.
					routes: { [MIRROR_HOST]: `${origin}/api/sandbox/mirror` },
				},
			},
		});

		const sandbox = new Sandbox(vm);
		void sandbox.#pump(vm.output);
		vm.exited.then(() => sandbox.#emitText("\r\n[vm] the guest has exited\r\n"));
		await sandbox.#prepare();
		return sandbox;
	}

	/** Boot-time guest setup: the workspace and the package repositories. */
	async #prepare(): Promise<void> {
		const setup = [
			`mkdir -p ${WORKSPACE_DIR}`,
			`chown 1000:1000 ${WORKSPACE_DIR} 2>/dev/null || true`,
			'ver=$(cut -d. -f1,2 /etc/alpine-release 2>/dev/null || echo 3.24)',
			"{",
			`  echo "http://${MIRROR_HOST}/alpine/v$ver/main"`,
			`  echo "http://${MIRROR_HOST}/alpine/v$ver/community"`,
			"} > /etc/apk/repositories",
		].join("\n");
		const res = await this.#vm.exec("sh", ["-c", setup], { user: "root" });
		if (res.exitCode !== 0) {
			throw new Error(`guest setup failed: ${res.stderr}`);
		}
	}

	/** Starts the interactive shell, or resizes the running one. */
	async startShell(cols = this.#cols, rows = this.#rows): Promise<void> {
		this.#cols = cols;
		this.#rows = rows;
		if (this.#shell) {
			this.#shell.resize(cols, rows);
			return;
		}
		const shell = await this.#vm.spawn(undefined, undefined, {
			cols,
			rows,
			cwd: WORKSPACE_DIR,
		});
		this.#shell = shell;
		void this.#pump(shell.output);
		void shell.ended
			.then((end) => {
				if (this.#shell !== shell) return;
				this.#shell = null;
				const why = end.type === "exit" ? `exit ${end.code}` : "session closed";
				this.#emitText(`\r\n[shell ended: ${why}] type anything to start a new one\r\n`);
			})
			.catch(() => {
				if (this.#shell === shell) this.#shell = null;
			});
	}

	/** Console and shell output, replayed from the start for each new listener. */
	onOutput(listener: (chunk: Uint8Array) => void): () => void {
		for (const chunk of this.#replay) listener(chunk);
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	}

	async write(data: string): Promise<void> {
		if (!this.#shell) await this.startShell();
		await this.#shell?.write(data);
	}

	resizeShell(cols: number, rows: number): void {
		this.#cols = cols;
		this.#rows = rows;
		this.#shell?.resize(cols, rows);
	}

	/** Writes text straight to the terminal, outside the shell. */
	print(text: string): void {
		this.#emitText(text);
	}

	/** Types a command into the shell, as a user would. */
	async run(command: string): Promise<void> {
		await this.write(command.replace(/\r?\n$/, "") + "\n");
	}

	/** Creates or replaces a file in the guest. */
	async writeFile(path: string, content: string): Promise<void> {
		const res = await this.#vm.exec(
			"sh",
			["-c", 'mkdir -p -- "$(dirname -- "$1")" && cat > "$1"', "sh", path],
			{ input: content },
		);
		if (res.exitCode !== 0) {
			throw new Error(res.stderr || `could not write ${path}`);
		}
	}

	/** Whether every given apk package is installed. */
	async hasPackages(names: string[]): Promise<boolean> {
		const res = await this.#vm.exec("sh", [
			"-c",
			'for p in "$@"; do apk info -e "$p" >/dev/null || exit 1; done',
			"sh",
			...names,
		]);
		return res.exitCode === 0;
	}

	/** Polls until the guest has every named package (used after an install). */
	async waitForPackages(names: string[], timeoutMs = 10 * 60_000): Promise<boolean> {
		const start = Date.now();
		while (Date.now() - start < timeoutMs) {
			if (await this.hasPackages(names)) return true;
			await new Promise((resolve) => setTimeout(resolve, 3000));
		}
		return false;
	}

	dispose(): void {
		if (this.#disposed) return;
		this.#disposed = true;
		this.#listeners.clear();
		try {
			this.#shell?.kill();
		} catch {
			// the session may already be gone
		}
		this.#vm.stop();
	}

	async #pump(stream: ReadableStream<Uint8Array>): Promise<void> {
		const reader = stream.getReader();
		try {
			for (;;) {
				const { done, value } = await reader.read();
				if (done) break;
				if (value) this.#emit(value);
			}
		} catch {
			// stream error: the VM has exited or the session closed
		}
	}

	#emit(chunk: Uint8Array): void {
		// Copy: the VM may hand out views it reuses for the next read, and the
		// replay buffer outlives this tick. Listeners get the original now.
		this.#replay.push(chunk.slice());
		this.#replayBytes += chunk.byteLength;
		while (this.#replayBytes > 256_000 && this.#replay.length > 1) {
			this.#replayBytes -= this.#replay.shift()!.byteLength;
		}
		for (const listener of this.#listeners) listener(chunk);
	}

	#emitText(text: string): void {
		this.#emit(new TextEncoder().encode(text));
	}
}
