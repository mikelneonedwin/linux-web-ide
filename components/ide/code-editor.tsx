"use client";

import Editor from "@monaco-editor/react";
import { languageFor, type WorkspaceFile } from "@/lib/sandbox/workspace-files";

export function CodeEditor({
	file,
	onChange,
}: {
	file: WorkspaceFile;
	onChange: (content: string) => void;
}) {
	return (
		<Editor
			height="100%"
			path={file.name}
			language={languageFor(file.name)}
			value={file.content}
			theme="vs-dark"
			onChange={(value) => onChange(value ?? "")}
			loading={<div className="m-4 h-40 animate-pulse rounded bg-white/5" />}
			options={{
				fontSize: 13,
				minimap: { enabled: false },
				scrollBeyondLastLine: false,
				padding: { top: 12 },
				tabSize: 2,
				automaticLayout: true,
			}}
		/>
	);
}
