/**
 * Registers the `memory` MCP server (mcp-knowledge-graph) so the plugin owns
 * everything `.aim`: the server here, the footer widget in ./tui.tsx.
 *
 * Configure the global store once, in opencode.jsonc:
 *
 *   "plugins": [
 *     { "package": "./configured-plugins/memory-ticker", "options": { "globalPath": "~/.config/.aim" } }
 *   ]
 *
 * Without `globalPath` it falls back to ~/.aim. Project memory needs no config:
 * the server uses a `.aim/` directory in the project when one exists.
 * The TUI part does not receive plugin options, so it asks this server part
 * for the path over RPC (see rpc.ts).
 */
import { Plugin } from "@opencode/plugin";
import { resolveGlobalDir } from "./config.ts";
import { MemoryConfig } from "./rpc.ts";
import { watch, type FSWatcher } from "node:fs";
import { apply, counts, fileOf, load, projectDir, type Op } from "./store.ts";

// The path arrives as $1, so it never needs shell quoting. Falls back to pnpm when npx fails.
const SCRIPT =
  'npx -y mcp-knowledge-graph --memory-path "$1" || pnpm --pm-on-fail=ignore --reporter=silent dlx mcp-knowledge-graph --memory-path "$1"';

export default Plugin.define({
  id: "memory-ticker",
  async setup(ctx) {
    const globalDir = resolveGlobalDir(ctx.options);
    const dirOf = (input: any): string | undefined => (typeof input?.directory === "string" ? input.directory : undefined);
    const scopeOf = (input: any) => (input?.scope === "project" ? "project" : "global");
    // One watcher per memory folder that was asked about; any change tells the TUI and the desktop to refresh.
    const watchers = new Map<string, FSWatcher>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let notify = () => {};
    const watchDir = (dir: string | undefined) => {
      if (!dir || watchers.has(dir)) return;
      try {
        watchers.set(dir, watch(dir, () => {
          clearTimeout(timer);
          timer = setTimeout(() => notify(), 150);
        }));
      } catch {}
    };
    const watchFor = (directory: string | undefined) => {
      watchDir(globalDir);
      watchDir(projectDir(directory, globalDir));
    };
    const registration = await ctx.rpc.register(MemoryConfig, {
      globalDir: async () => ({ path: globalDir }),
      summary: async (input: any) => (watchFor(dirOf(input)), {
        global: counts(load(fileOf("global", dirOf(input), globalDir))),
        project: counts(load(fileOf("project", dirOf(input), globalDir))),
        hasProject: !!projectDir(dirOf(input), globalDir),
        globalPath: globalDir,
      }),
      graph: async (input: any) => {
        watchFor(dirOf(input));
        const graph = load(fileOf(scopeOf(input), dirOf(input), globalDir));
        return { exists: !!graph, graph: graph ?? { entities: [], relations: [] } };
      },
      mutate: async (input: any) => {
        const file = fileOf(scopeOf(input), dirOf(input), globalDir);
        try {
          apply(file, input?.op as Op);
        } catch (error) {
          return { ok: false, error: String((error as Error)?.message ?? error), graph: load(file) ?? { entities: [], relations: [] } };
        }
        return { ok: true, graph: load(file) ?? { entities: [], relations: [] } };
      },
    });
    notify = () => void registration.events.emit("changed", {});
    await ctx.mcp.transform((editor) => {
      editor.set("memory", {
        type: "local",
        command: ["sh", "-c", SCRIPT, "sh", globalDir],
      });
    });
    return () => {
      clearTimeout(timer);
      for (const watcher of watchers.values()) watcher.close();
      watchers.clear();
    };
  },
});
