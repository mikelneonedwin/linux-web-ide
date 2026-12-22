"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CodeEditor } from "./code-editor";
import { FileExplorer } from "./file-explorer";
import { TerminalPane } from "./terminal-pane";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useSandbox } from "@/lib/sandbox/use-sandbox";
import { WORKSPACE_DIR, type SandboxState } from "@/lib/sandbox/sandbox";
import { DEFAULT_FILES, runnerFor, type WorkspaceFile } from "@/lib/sandbox/workspace-files";

const STORAGE_KEY = "linux-web-ide:files";

/** Packages the IDE needs in the guest: Node (JS/TS) and Python. */
const REQUIRED_TOOLS = ["nodejs", "python3"];

type ToolsState = "unknown" | "missing" | "installing" | "installed";

/** The new-file dialog: closed, or open with its draft and validation error. */
type NewFileState = { open: false } | { open: true; name: string; error: string | null };

const STATUS: Record<SandboxState, { label: string; className: string }> = {
	booting: { label: "booting", className: "bg-amber-400/15 text-amber-300" },
	ready: { label: "vm running", className: "bg-emerald-400/15 text-emerald-300" },
	exited: { label: "vm exited", className: "bg-zinc-400/15 text-zinc-300" },
	error: { label: "vm failed", className: "bg-red-400/15 text-red-300" },
};

function StatusPill({ state }: { state: SandboxState }) {
	const status = STATUS[state];
	return (
		<span className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${status.className}`}>
			{status.label}
		</span>
	);
}

const isWorkspaceFile = (value: unknown): value is WorkspaceFile =>
	typeof value === "object" &&
	value !== null &&
	"name" in value &&
	typeof value.name === "string" &&
	"content" in value &&
	typeof value.content === "string";

export function Ide() {
	const { sandbox, state, error } = useSandbox();
	const [files, setFiles] = useState<WorkspaceFile[]>(DEFAULT_FILES);
	const [activeName, setActiveName] = useState(DEFAULT_FILES[0]!.name);
	const [tools, setTools] = useState<ToolsState>("unknown");
	const [hydrated, setHydrated] = useState(false);
	const [newFile, setNewFile] = useState<NewFileState>({ open: false });
	const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

	const active = files.find((file) => file.name === activeName) ?? files[0]!;

	useEffect(() => {
		try {
			const raw = localStorage.getItem(STORAGE_KEY);
			if (raw) {
				const parsed: unknown = JSON.parse(raw);
				const restored = Array.isArray(parsed) ? parsed.filter(isWorkspaceFile) : [];
				if (restored.length > 0) {
					setFiles(restored);
					setActiveName(restored[0]!.name);
				}
			}
		} catch {
			// ignore a corrupt draft
		}
		setHydrated(true);
	}, []);

	useEffect(() => {
		if (!hydrated) return;
		localStorage.setItem(STORAGE_KEY, JSON.stringify(files));
	}, [files, hydrated]);

	// Keep the latest files readable from effects without re-running them.
	const filesRef = useRef(files);
	useEffect(() => {
		filesRef.current = files;
	}, [files]);

	const syncedRef = useRef(false);
	useEffect(() => {
		if (!sandbox || syncedRef.current) return;
		syncedRef.current = true;
		void (async () => {
			for (const file of filesRef.current) {
				await sandbox.writeFile(`${WORKSPACE_DIR}/${file.name}`, file.content);
			}
			sandbox.print(`[ide] synced ${filesRef.current.length} file(s) to ~/work\r\n`);
		})();
	}, [sandbox]);

	const updateContent = useCallback(
		(content: string) => {
			setFiles((prev) =>
				prev.map((file) => (file.name === active.name ? { ...file, content } : file)),
			);
		},
		[active.name],
	);

	const runActive = useCallback(async () => {
		if (!sandbox) return;
		if (tools === "installing") {
			sandbox.print(
				"\r\n[ide] the VM is still installing tools; this command runs when it is done\r\n",
			);
		}
		const path = `${WORKSPACE_DIR}/${active.name}`;
		try {
			await sandbox.writeFile(path, active.content);
		} catch (cause) {
			sandbox.print(`\r\n[ide] could not write ${path}: ${String(cause)}\r\n`);
			return;
		}
		await sandbox.run(`cd ${WORKSPACE_DIR} && ${runnerFor(path)}`);
	}, [sandbox, active, tools]);

	const saveActive = useCallback(async () => {
		if (!sandbox) return;
		await sandbox.writeFile(`${WORKSPACE_DIR}/${active.name}`, active.content);
		sandbox.print(`[ide] saved ${active.name}\r\n`);
	}, [sandbox, active]);

	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
				event.preventDefault();
				void saveActive();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [saveActive]);

	const installTools = useCallback(async () => {
		if (!sandbox) return;
		setTools("installing");
		sandbox.print("\r\n[ide] installing Node, Python and git in the VM (first boot only)...\r\n");
		// `hash -r` drops the shell's cached path to unkernel's node download shim.
		await sandbox.run("sudo apk add --no-cache nodejs npm python3 git; hash -r");
		const ok = await sandbox.waitForPackages(REQUIRED_TOOLS);
		if (ok) sandbox.print("[ide] Node and Python are ready\r\n");
		setTools(ok ? "installed" : "missing");
	}, [sandbox]);

	// First boot: bring the tools in by itself, once the VM is ready.
	const attemptedInstall = useRef(false);
	useEffect(() => {
		if (!sandbox) return;
		let cancelled = false;
		void (async () => {
			if (await sandbox.hasPackages(REQUIRED_TOOLS)) {
				if (!cancelled) setTools("installed");
				return;
			}
			if (cancelled || attemptedInstall.current) return;
			attemptedInstall.current = true;
			await installTools();
		})();
		return () => {
			cancelled = true;
		};
	}, [sandbox, installTools]);

	const createFile = useCallback(() => {
		setNewFile({ open: true, name: "", error: null });
	}, []);

	const submitNewFile = useCallback(() => {
		if (!newFile.open) return;
		const name = newFile.name.trim();
		if (!name) {
			setNewFile({ open: true, name: newFile.name, error: "Give the file a name." });
			return;
		}
		if (name === "." || name === ".." || /[\\/]/.test(name)) {
			setNewFile({ open: true, name: newFile.name, error: "A file name cannot be a path." });
			return;
		}
		if (files.some((file) => file.name === name)) {
			setNewFile({ open: true, name: newFile.name, error: "A file with that name already exists." });
			return;
		}
		setFiles((prev) => [...prev, { name, content: "" }]);
		setActiveName(name);
		setNewFile({ open: false });
	}, [newFile, files]);

	const confirmDelete = useCallback(async () => {
		const name = deleteTarget;
		if (!name) return;
		setDeleteTarget(null);
		const remaining = files.filter((file) => file.name !== name);
		const result = remaining.length > 0 ? remaining : DEFAULT_FILES;
		setFiles(result);
		if (name === activeName) setActiveName(result[0]!.name);
		try {
			await sandbox?.removeFile(`${WORKSPACE_DIR}/${name}`);
		} catch (cause) {
			sandbox?.print(`\r\n[ide] could not delete ${name} from ~/work: ${String(cause)}\r\n`);
		}
	}, [deleteTarget, files, activeName, sandbox]);

	return (
		<div className="flex h-dvh flex-col bg-ide-bg text-zinc-300">
			<header className="flex h-11 shrink-0 items-center gap-3 border-b border-white/10 px-3">
				<div className="flex items-center gap-2 font-semibold tracking-tight text-zinc-100">
					<span className="inline-block size-2 rounded-full bg-emerald-400" />
					linux-web-ide
				</div>
				<span className="hidden text-xs text-zinc-500 sm:inline">
					Linux on WebAssembly, in a tab
				</span>
				<div className="ml-auto flex items-center gap-2">
					<StatusPill state={state} />
					<button
						type="button"
						onClick={() => void installTools()}
						disabled={!sandbox || tools === "installing" || tools === "installed"}
						className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
					>
						{tools === "installing" ? "Preparing..." : tools === "installed" ? "Tools ready" : "Install tools"}
					</button>
					<button
						type="button"
						onClick={() => void runActive()}
						disabled={!sandbox}
						className="rounded-md bg-emerald-500/90 px-3 py-1 text-xs font-medium text-emerald-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
					>
						Run
					</button>
					<button
						type="button"
						onClick={() => void saveActive()}
						disabled={!sandbox}
						title="Write the open file to ~/work (Ctrl/Cmd+S)"
						className="rounded-md border border-white/10 px-2.5 py-1 text-xs text-zinc-300 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
					>
						Save
					</button>
				</div>
			</header>

			{state === "error" && (
				<div className="border-b border-red-400/20 bg-red-400/10 px-3 py-2 text-xs text-red-300">
					{error?.message ?? "the VM failed to boot"}
				</div>
			)}

			<div className="flex min-h-0 flex-1">
				<FileExplorer
					files={files}
					activeName={active.name}
					onSelect={setActiveName}
					onCreate={createFile}
					onDelete={setDeleteTarget}
				/>

				<div className="flex min-w-0 flex-1 flex-col">
					{tools === "missing" && (
						<div className="flex items-center gap-2 border-b border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-200">
							Node and Python could not be installed in this VM.
							<button
								type="button"
								onClick={() => void installTools()}
								className="rounded border border-amber-300/30 px-2 py-0.5 hover:bg-amber-300/10"
							>
								Try again
							</button>
							<span className="text-amber-200/60">
								or run <code>apk add nodejs python3</code> in the terminal
							</span>
						</div>
					)}

					<div className="min-h-0 flex-1">
						<CodeEditor file={active} onChange={updateContent} />
					</div>

					<div className="flex h-[38%] min-h-36 shrink-0 flex-col border-t border-white/10">
						<div className="flex h-8 shrink-0 items-center gap-2 px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
							Terminal
							<span className="font-normal normal-case tracking-normal text-zinc-600">
								{sandbox ? "interactive shell, try uname -a" : "starting the machine..."}
							</span>
						</div>
						<div className="min-h-0 flex-1">
							{sandbox ? (
								<TerminalPane sandbox={sandbox} />
							) : (
								<div className="px-3 py-2 text-xs text-zinc-600">
									{state === "error" ? "The VM could not start." : "Booting Linux..."}
								</div>
							)}
						</div>
					</div>
				</div>
			</div>

			<Dialog
				open={newFile.open}
				onOpenChange={(open) => {
					setNewFile(open ? { open: true, name: "", error: null } : { open: false });
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>New file</DialogTitle>
						<DialogDescription>It is added to the editor, and written to ~/work when you save or run it.</DialogDescription>
					</DialogHeader>
					<form
						className="mt-4 space-y-3"
						onSubmit={(event) => {
							event.preventDefault();
							submitNewFile();
						}}
					>
						<Input
							autoFocus
							placeholder="app.js, script.py, notes.md"
							value={newFile.open ? newFile.name : ""}
							aria-invalid={newFile.open && newFile.error !== null}
							aria-describedby={newFile.open && newFile.error ? "new-file-error" : undefined}
							onChange={(event) => {
								const name = event.target.value;
								setNewFile((prev) => (prev.open ? { ...prev, name, error: null } : prev));
							}}
						/>
						{newFile.open && newFile.error && (
							<p id="new-file-error" className="text-xs text-red-400">
								{newFile.error}
							</p>
						)}
						<DialogFooter>
							<DialogClose asChild>
								<Button variant="outline">Cancel</Button>
							</DialogClose>
							<Button type="submit">Create file</Button>
						</DialogFooter>
					</form>
				</DialogContent>
			</Dialog>

			<Dialog
				open={deleteTarget !== null}
				onOpenChange={(open) => {
					if (!open) setDeleteTarget(null);
				}}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>Delete {deleteTarget}?</DialogTitle>
						<DialogDescription>
							It is removed from the file list and from ~/work on the guest disk.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter className="mt-5">
						<DialogClose asChild>
							<Button variant="outline">Cancel</Button>
						</DialogClose>
						<Button variant="destructive" onClick={() => void confirmDelete()}>
							Delete
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
