export interface WorkspaceFile {
	name: string;
	content: string;
}

interface FileType {
	/** The Monaco language id. */
	language: string;
	/** The shell command that runs a file of this type, given a quoted path. */
	run: (quotedPath: string) => string;
}

const SHELL = (quotedPath: string) => `sh ${quotedPath}`;
const NODE = (quotedPath: string) => `node ${quotedPath}`;

const FILE_TYPES: Record<string, FileType> = {
	js: { language: "javascript", run: NODE },
	mjs: { language: "javascript", run: NODE },
	cjs: { language: "javascript", run: NODE },
	ts: { language: "typescript", run: (path) => `node --experimental-strip-types ${path}` },
	mts: { language: "typescript", run: (path) => `node --experimental-strip-types ${path}` },
	py: { language: "python", run: (path) => `python3 ${path}` },
	sh: { language: "shell", run: SHELL },
	md: { language: "markdown", run: (path) => `cat ${path}` },
	json: { language: "json", run: (path) => `cat ${path}` },
	html: { language: "html", run: (path) => `cat ${path}` },
	css: { language: "css", run: (path) => `cat ${path}` },
};

const DEFAULT_TYPE: FileType = { language: "plaintext", run: (path) => `cat ${path}` };

function typeFor(name: string): FileType {
	const ext = name.split(".").pop()?.toLowerCase() ?? "";
	return FILE_TYPES[ext] ?? DEFAULT_TYPE;
}

/** The Monaco language id for a file name. */
export function languageFor(name: string): string {
	return typeFor(name).language;
}

/** The shell command that runs a file, by its extension. */
export function runnerFor(path: string): string {
	const quoted = `'${path.replaceAll("'", `'\\''`)}'`;
	return typeFor(path).run(quoted);
}

/** The tool group a file needs to run, when it needs one. */
export function runtimeFor(name: string): "node" | "python" | null {
	const ext = name.split(".").pop()?.toLowerCase();
	if (ext === "py") return "python";
	if (ext === "js" || ext === "mjs" || ext === "cjs" || ext === "ts" || ext === "mts") {
		return "node";
	}
	return null;
}

export const DEFAULT_FILES: WorkspaceFile[] = [
	{
		name: "main.js",
		content: `// Runs on the Linux machine in your browser.
const os = require("node:os");

console.log("Hello from", os.hostname());
console.log("platform:", os.platform(), os.arch());
console.log("node:", process.version);
`,
	},
	{
		name: "main.py",
		content: `# Runs on the Linux machine in your browser.
import platform, sys

print("Hello from", platform.node())
print("python:", sys.version.split()[0])
`,
	},
	{
		name: "main.ts",
		content: `// TypeScript runs through Node's type stripping.
const where: string = "Linux in a browser tab";
console.log(\`Hello from \${where}\`);
`,
	},
	{
		name: "notes.md",
		content: `# linux-web-ide

A whole Linux machine, compiled to WebAssembly, running inside this tab.

- **Terminal**: a real shell (Alpine Linux). \`apk add <pkg>\` installs packages.
- **Run**: executes the open file with Node, Python or the shell.
- **Files**: everything under \`~/work\` is kept on a persistent disk.

Try in the terminal:

\`\`\`sh
uname -a
apk add htop && htop
node -e "console.log(process.versions.v8)"
\`\`\`
`,
	},
];
