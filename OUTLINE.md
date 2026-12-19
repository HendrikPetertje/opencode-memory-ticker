# OUTLINE (for AI agents)

Read this before changing the plugin. User-facing docs are in `README.md`.

## What it is

An OpenCode **V2** plugin (`@opencode/plugin` 2.6.4+) with three halves from one package (`package.json` `exports`: `.` ->
`index.ts`, `./tui` -> `tui.tsx`, `./gui-experimental` -> `gui/plugin.toml`, whose `init.js` is built from `src/gui/entry.ts`):

- **Server half** (`index.ts` + `src/server`): registers the `memory` MCP server (mcp-knowledge-graph) with the global
  store as its memory path, reads and edits the `.aim` memory files, watches their folders, serves the RPC.
- **TUI half** (`tui.tsx` + `src/tui`): footer widget with the counts, and the browse/edit dialog. No filesystem
  access and no plugin options: everything goes through the RPC in `src/rpc.ts`.
- **GUI half** (`gui/` + `src/gui`, OpenCode Desktop): header buttons, start-screen titlebar buttons and the browse/edit dialog, written with the desktop's `@opencode/ui` node builders. See "GUI model" under "Things to keep".

Registered in `~/.config/opencode/opencode.jsonc` as `{ "package": "./configured-plugins/memory-ticker", "options": { "globalPath": "..." } }`
(or the npm name). It lives in `configured-plugins/`, not `plugins/`: OpenCode auto-loads every directory under
`plugins/` **without options**. It's a git submodule (`HendrikPetertje/opencode-memory-ticker`); the user commits and
pushes himself (GPG signing), agents never commit.

## Local development

`bun install` once (the host-provided packages are dev dependencies for type checks and the build; at runtime the host
provides them, so they are `peerDependencies`). Then: `bun test`, `bun run typecheck` (`tsc` twice: `tsconfig.json` for
server, shared, TUI; `tsconfig.gui.json` for the GUI), `bun run check` / `format` (Biome: spaces, single quotes,
lineWidth 120; markdown is left alone; `noExplicitAny` and `noNonNullAssertion` are **errors**, so type unknowns with
`unknown` and the helpers in `src/shared/values.ts`), `bun run build` (`scripts/build-gui.ts` -> `gui/init.js`, git-ignored), and
`bun run verify` (all of it plus `check:deps`) before committing.

A file belongs to exactly one half: `src/tui` imports `@opentui/*` (Solid), `src/gui` imports `@opencode/ui` (plain node
builders, no JSX). `src/shared` must stay free of Node APIs (the GUI bundle imports it).

## File map

| Path | Role |
|---|---|
| `index.ts`, `tui.tsx`, `src/gui/entry.ts` | Entries; no logic. `gui/plugin.toml` is the desktop manifest (`server-rpc` capability); `gui/init.js` is the built bundle. |
| `src/rpc.ts` | `Rpc.define`: methods `globalDir`, `summary`, `graph`, `mutate`; event `changed`. Loose `{type:"object"}` schemas. |
| `src/shared/` | Pure, used by the server and both windows. `graph.ts` (`Graph`, `Counts`, `Summary`, `countsOf`, `formatCounts`, and parsers for the `summary`, `graph` and `mutate` replies), `ops.ts` (`Target`, `Op`, `parseRelation`, `formatRelation`), `rows.ts` (`Row`, `rowsOf`, `targetOf`, `DOUBLE_TAP_MS`), `values.ts` (`field`, `isRecord`, `stringList`, `errorText`). |
| `src/server/` | `config.ts` (`resolveGlobalDir`), `context.ts` (`createServer`), `types.ts`; `repositories/memory-file.ts` (the JSONL files: `projectDir`, `fileOf`, `readLines`, `writeLines`, `load`) and `watchers.ts` (one `fs.watch` per folder asked about, debounced `changed`); `services/lines.ts` (pure edits on the lines) and `memory.ts` (`summary`, `graph`, `mutate`); `controllers/rpc.ts`, `controllers/mcp.ts`. |
| `src/tui/` | `app.tsx` (footer slots, commands), `state.ts` (counts store, RPC, poll), `open.tsx` (loads a memory and shows the dialog), `memory-actions.ts` (delete/edit/add flows), `theme.ts`, `components/` (`Ticker`, `MemoryDialog`, `RowView`). |
| `src/gui/` | `entry.ts`, `app.ts` (registrations), `state.ts` (summaries, project picked on the start screen, RPC glue, poll), `modal.ts` (the browse/edit dialog), `projects.ts` (recent projects), `theme.ts`. |
| `src/tests/memory.test.ts` | `bun test`: the line edits, reading, the service. No OpenCode imports. |

Dependency direction: entries -> controllers / `app.tsx` -> services / components -> repositories / state -> `shared`.

## Things to keep

- **The memory file stays intact.** Every line the plugin doesn't know is written back as it was (a line that isn't
  JSON as `__raw`), the `_aim` marker stays first (the MCP server refuses the file otherwise), a file without the
  marker is never written, and writes are atomic (tmp + rename).
- **RPC replies are `unknown`** in the windows: read them with the parsers in `src/shared/graph.ts`.
- **The dialog reopens after every change** in the TUI (the dialog API has no live update); the GUI updates in place.
- **GUI model:** each row is a hover group whose edit / delete / add icon buttons are `revealOnHover`; host prompts and confirms may close
  the plugin's dialog, so `over()` reopens it. The project is the routed session's, else the one picked in the dialog
  (`Store.Value('project')`; the default is the last active project, and a pick only holds while that stays the last active one). RPC replies are unwrapped defensively (`unwrap`). No
  document key listener exists on desktop, so `<leader>` keybinds only work as key chords there.
- **No `find`** in tooling or docs (user rule); use `fd`/`rg`.

## Releasing

Published as `@hendrikpeter/opencode-memory-ticker` on npm. Releases are signed git tags: `scripts/release.sh
<patch|minor|major>` (on `main`, clean, in sync) runs `bun run verify`, bumps `package.json`, makes a GPG-signed commit
and tag `vX.Y.Z` and never pushes. `git push --atomic origin main vX.Y.Z` starts `.github/workflows/publish.yml`: job 1
checks that the tag and its commit are signed by the key in the repository variables `RELEASE_GPG_FINGERPRINT` /
`RELEASE_GPG_PUBLIC_KEY`, that the commit is on `main` and that the version matches the tag; job 2 (environment
`npm-publish`, needs your approval) builds and runs `npm stage publish` through npm trusted publishing; the staged
package is approved with 2FA on npmjs.com. Then bump the submodule pointer in the opencode config repo.
