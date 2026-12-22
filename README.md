# linux-web-ide

A Linux development environment running inside a browser tab.

This is an experiment: a real Linux kernel, compiled to WebAssembly, with an
IDE around it. The terminal is a real shell, the package manager is the
distro's own, and code runs on the actual kernel instead of a JavaScript
emulation of one.

Built on [unkernel](https://unkernel.dev/), the Linux kernel compiled to a
single wasm module with a real MMU. User programs are unmodified aarch64
Linux binaries, so the Alpine userland and its packages run as they are.

## What it does

- **Terminal**: an interactive Alpine Linux shell on a pty.
- **Packages**: `apk add <pkg>` works. Installs are persisted on a data disk.
- **Run**: executes the open file with Node, Python or the shell, in the VM.
- **Editor**: Monaco with syntax highlighting, files written into the guest.
- **Persistence**: the workspace and installed packages live in the browser's
  origin private file system, so they survive a reload.

## How it works

The page boots `unkernel.wasm` with an Alpine root image and runs it in a Web
Worker. The kernel is real Linux; only the aarch64 user instructions are
emulated (by kwemu, linked into the kernel). The IDE talks to it through the
`unkernel` TypeScript SDK: `spawn()` for the terminal, `exec()` for writing
files, and a Wisp network spec for the guest's TCP.

Package installs need no external proxy. The guest's `apk` talks plain HTTP
to the Alpine mirror, and the sandbox network answers that host with
`fetch()` from a small Next.js route (`app/api/sandbox/mirror`) that proxies
the real mirror server-side. General guest networking can be pointed at a
Wisp server with `NEXT_PUBLIC_WISP_URL`.

## What's not wired in yet

- General internet access from the guest (`curl`, `npm install` from the
  registry, `git clone`) needs a Wisp proxy; without one only the routed
  package mirror works.
- Bun: the guest has unkernel's bun download shim, but it fetches Bun over
  HTTPS, so it needs the same proxy. Node covers JS and TS today.

## Requirements

unkernel needs [JSPI](https://github.com/WebAssembly/js-promise-integration):
Chrome / Edge 137+, Firefox 153+, or Safari 27+.

## Run it locally

```sh
bun install
bun run sandbox:assets   # copies the kernel wasm and downloads the Alpine image
bun run dev
```

Then open http://localhost:3000.

## Assets

The kernel wasm ships inside the `unkernel` npm package, and the Alpine image
is fetched once from its GitHub release. `bun run sandbox:assets` puts both in
`public/sandbox/`; they are not committed.

## Credits

- [unkernel](https://github.com/pithings/unkernel) by Pooya Parsa (MIT SDK,
  GPL-2.0 kernel)
- [Alpine Linux](https://alpinelinux.org/)
- [xterm.js](https://xtermjs.org/) and [Monaco](https://microsoft.github.io/monaco-editor/)
