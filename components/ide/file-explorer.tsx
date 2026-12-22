"use client";

import type { WorkspaceFile } from "@/lib/sandbox/workspace-files";

export function FileExplorer({
	files,
	activeName,
	onSelect,
	onCreate,
	onDelete,
}: {
	files: WorkspaceFile[];
	activeName: string;
	onSelect: (name: string) => void;
	onCreate: () => void;
	onDelete: (name: string) => void;
}) {
	return (
		<aside className="flex w-56 shrink-0 flex-col border-r border-white/10 bg-ide-panel">
			<div className="flex h-8 items-center justify-between px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
				Explorer
				<button
					type="button"
					onClick={onCreate}
					title="New file"
					className="rounded px-1.5 text-base leading-none text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
				>
					+
				</button>
			</div>
			<ul className="min-h-0 flex-1 overflow-y-auto py-1">
				{files.map((file) => (
					<li key={file.name} className="group relative">
						<button
							type="button"
							onClick={() => onSelect(file.name)}
							className={`flex w-full items-center px-3 py-1 pr-8 text-left text-[13px] ${
								file.name === activeName
									? "bg-white/10 text-zinc-100"
									: "text-zinc-400 hover:bg-white/5 hover:text-zinc-200"
							}`}
						>
							<span className="truncate">{file.name}</span>
						</button>
						<button
							type="button"
							title={`Delete ${file.name}`}
							onClick={() => onDelete(file.name)}
							className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded px-1 text-zinc-500 hover:bg-white/10 hover:text-red-400 group-hover:block focus:block"
						>
							x
						</button>
					</li>
				))}
			</ul>
			<div className="border-t border-white/10 px-3 py-2 text-[11px] leading-relaxed text-zinc-600">
				Files are synced to <code className="text-zinc-400">~/work</code> on the guest disk at
				boot and on run. <kbd className="text-zinc-400">Ctrl/Cmd+S</kbd> saves the open file.
			</div>
		</aside>
	);
}
