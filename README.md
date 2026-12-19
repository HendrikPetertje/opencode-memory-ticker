# memory-ticker

An OpenCode V2 plugin that owns everything about `.aim` memory:

- registers the `memory` MCP server
  ([mcp-knowledge-graph](https://www.npmjs.com/package/mcp-knowledge-graph)),
- adds a footer widget with entity, observation and relation counts for global
  and project memory,
- lets you browse and edit the memories: click a segment, or use the keybinds below,
- has a desktop part (OpenCode Desktop): global and project memory buttons in the session header
  (titlebar on the start screen) that open the same browse/edit dialog.

## Requirements

- OpenCode 2.6.4 or newer (see [Compatibility](#compatibility))
- `npx` (Node.js) or `pnpm`, used to launch the MCP server. `npx` is tried
  first, `pnpm dlx` is the fallback.

## Compatibility

Version 2.0 needs **OpenCode 2.6.4 or newer**. Check yours with `opencode --version`.

- The server and terminal parts use `@opencode/plugin` 2.6 (`peerDependencies` says `^2.6.4`).
- The desktop part is written for the Rust desktop app (plugin contract 1.22, OpenCode 2.6.x). OpenCode dropped the
  Electron `@opencode/plugin/gui` API in 2.6, and the desktop app no longer loads Electron GUI bundles, so the
  desktop part of version 1.x does nothing there.
- On an older OpenCode, stay on version 1.x (git tag `v1.0.0`, or `@hendrikpeter/opencode-memory-ticker@1`).

## Installation

Pick one of the two ways, then register it as described below and restart OpenCode.

### From npm

The package is published as
[`@hendrikpeter/opencode-memory-ticker`](https://www.npmjs.com/package/@hendrikpeter/opencode-memory-ticker) and
ships with the desktop part already built. OpenCode installs npm plugins natively: list the package in the `plugins`
field of `opencode.jsonc`. To pin a version, use `@hendrikpeter/opencode-memory-ticker@x.y.z` as the package name.

### From git (clone or submodule)

```bash
cd ~/.config/opencode
git submodule add https://github.com/HendrikPetertje/opencode-memory-ticker.git configured-plugins/memory-ticker
# or, without submodules:
git clone https://github.com/HendrikPetertje/opencode-memory-ticker.git configured-plugins/memory-ticker
```

Don't put it in `plugins/`. OpenCode auto-loads every directory there
**without options**, so you'd get a second, unconfigured copy next to the one
you register below. Use a different folder such as `configured-plugins/`.

OpenCode loads the TypeScript of the server and terminal parts directly, so they need no build; only the desktop
part does (see [Desktop](#desktop)). To update later, run `git pull` in the plugin folder (or
`git submodule update --remote configured-plugins/memory-ticker`).

### Configuration

Add the plugin to `~/.config/opencode/opencode.jsonc`:

```jsonc
"plugins": [
  {
    // from git: "./configured-plugins/memory-ticker"
    "package": "@hendrikpeter/opencode-memory-ticker",
    "options": {
      "globalPath": "~/.config/.aim"
    }
  }
]
```

## Options

| Option | Default | |
|---|---|---|
| `globalPath` | `~/.aim` | where the global memory lives |
| `iconOnly` | `false` | desktop: the start screen's top bar buttons show only their icons (the text moves into the tooltip) |

Project memory needs no configuration: the server uses a `.aim/` folder in the
project when one exists.

## Keybinds

| Default | Command id | Does |
|---|---|---|
| `<leader>k` | `memory-ticker.project` | browse project memory |
| `<leader>shift+k` | `memory-ticker.global` | browse global memory |

Override them in `cli.json` under `keybinds`, by command id:

```jsonc
"keybinds": {
  "memory-ticker.project": "<leader>m",
  "memory-ticker.global": "<leader>shift+m"
}
```

### In the memory dialog

| Key | Does |
|---|---|
| `j` / `k` | move |
| `g` / `G` | top / bottom |
| `e` | edit the selected observation, rename the selected entity (its relations follow), or rewrite the selected relation |
| `a` | on an entity or observation: add an observation to that entity. On the relations: add a relation. |
| `A` | add an entity (name, then type) |
| `dd` | delete the selected observation or relation; an entity (with its observations and relations) after a confirmation |
| `esc` | close |

Relations are written as `from --type--> to` (`from type to` works for a
one-word type). Edits go straight to the memory file; the memory MCP server
reads it fresh on every call, so the agent sees them right away.

## Desktop

The package also exports `./gui-experimental` (`gui/plugin.toml`, with `gui/init.js` built from `src/gui`). From npm it
is included. From git, build it once (`gui/init.js` is not committed): `bun install && bun run build` in the plugin
folder. Restart OpenCode after adding the export so the service offers it to the desktop app.

The global and project memory buttons open one dialog each. Hover a line for its buttons: edit or delete an observation or
relation, rename or delete an entity, add an observation to it. "Add entity" and "Add relation" are at the bottom. On
the start screen the project memory dialog has a "Project" row to pick one of your recent projects.

### Desktop keys

The desktop app has no leader key. Give `projectKeybind` and `globalKeybind` (plugin options) a key chord such as
`mod+shift+k` to open the dialogs with a key; `/memory` and `/memory-global` always work.

## How it works

- `index.ts` (server part) registers the `memory` MCP server and answers the RPC (`src/server`).
- `tui.tsx` (TUI part) and `src/gui/entry.ts` (desktop part) have no filesystem access and do not receive plugin options.
  Both use the same RPC (`src/rpc.ts`: `globalDir`, `summary`, `graph`, `mutate`, event `changed`). The server reads
  and edits the files and watches the memory folders.
- The edits keep every line they don't know, keep the server's `_aim` marker first, and write atomically
  (`src/server/services/lines.ts`, `src/server/repositories/memory-file.ts`; tests in `src/tests`, run with
  `bun test`).

The layout, the commands (`bun run verify`) and how releases work are in [OUTLINE.md](OUTLINE.md).

## License

MIT
