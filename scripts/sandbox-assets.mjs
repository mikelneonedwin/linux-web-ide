// Copies the browser sandbox assets into public/sandbox/:
//   unkernel.wasm  the Linux kernel (from the unkernel package)
//   alpine.erofs   the Alpine root image (downloaded once, then cached)
//
// Run with `bun run sandbox:assets`. The files are not committed.
import { copyFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { fetchDistro } from "unkernel/node";

const out = new URL("../public/sandbox/", import.meta.url);
await mkdir(out, { recursive: true });

// The package's documented export, not a path into its dist/ layout.
const kernel = fileURLToPath(import.meta.resolve("unkernel/unkernel.wasm"));
await copyFile(kernel, new URL("unkernel.wasm", out));
console.log("copied unkernel.wasm");

const distro = await fetchDistro("alpine");
await copyFile(distro, new URL("alpine.erofs", out));
console.log("copied alpine.erofs from", distro);

console.log("sandbox assets ready in", fileURLToPath(out));
