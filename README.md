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

- OpenCode V2
- `npx` (Node.js) or `pnpm`, used to launch the MCP server. `npx` is tried
  first, `pnpm dlx` is the fallback.

## Installation

Clone it (or add it as a git submodule) somewhere your OpenCode config can reach:

```bash
cd ~/.config/opencode
git submodule add https://github.com/HendrikPetertje/opencode-memory-ticker.git configured-plugins/memory-ticker
# or, without submodules:
git clone https://github.com/HendrikPetertje/opencode-memory-ticker.git configured-plugins/memory-ticker
```

Don't put it in `plugins/`. OpenCode auto-loads every directory there
**without options**, so you'd get a second, unconfigured copy next to the one
you register below. Use a different folder such as `configured-plugins/`.

There is no build step and no npm package: OpenCode loads the TypeScript
directly. Add the plugin to `~/.config/opencode/opencode.jsonc`:

```jsonc
"plugins": [
  {
    "package": "./configured-plugins/memory-ticker",
    "options": {
      "globalPath": "~/.config/.aim"
    }
  }
]
```

Restart OpenCode. To update later, run `git pull` in the plugin folder (or
`git submodule update --remote configured-plugins/memory-ticker`).

## Options

| Option | Default | |
|---|---|---|
| `globalPath` | `~/.aim` | where the global memory lives |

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

The package also exports `./gui-experimental`, built from `gui.tsx`. It is a prebuilt file, so build it once
(`dist/` is not committed): `vite build` with the `@opencode/plugin/gui/vite` preset (needs `vite`,
`vite-plugin-solid`, `solid-js`). Restart OpenCode after adding the export so the service offers it to the desktop app.

### Desktop keys

`<leader>k` (project) and `<leader>shift+k` (global) work in the desktop app too. The leader chord is `ctrl+o`;
override it, or either key, with the plugin options `leader`, `projectKeybind` and `globalKeybind`.

## How it works

- `index.ts` (server part) registers the `memory` MCP server and exposes the
  resolved global path over RPC.
- `tui.tsx` (TUI part) and `gui.tsx` (desktop part) have no filesystem access and do not receive plugin options.
  Both use the same RPC (`rpc.ts`: `summary`, `graph`, `mutate`, event `changed`). `store.ts` (server) reads and
  edits the files and watches the memory folders.
- `memory.ts` edits the memory file for the dialog (`memory.test.ts`, run
  with `bun test`). It keeps every line it doesn't know, keeps the server's
  `_aim` marker first, and writes atomically.

## License

MIT
