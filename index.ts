/**
 * Registers the `memory` MCP server (mcp-knowledge-graph) so the plugin owns everything `.aim`: the server here, the
 * footer widget in ./tui.tsx and the desktop buttons in ./gui.tsx. See README.md.
 *
 * Configure the global store once, in opencode.jsonc:
 *
 *   "plugins": [
 *     { "package": "@hendrikpeter/opencode-memory-ticker", "options": { "globalPath": "~/.config/.aim" } }
 *   ]
 *
 * Without `globalPath` it falls back to ~/.aim. Project memory needs no config: the server uses a `.aim/` directory in
 * the project when one exists.
 *
 * This file only wires the parts in src/server together: controllers (the entry points OpenCode and the windows
 * call), services (what the windows ask), repositories (the memory files and their watchers).
 */
import { Plugin } from '@opencode/plugin';
import { createServer } from './src/server/context.ts';
import { registerMcp } from './src/server/controllers/mcp.ts';
import { registerRpc } from './src/server/controllers/rpc.ts';

export default Plugin.define({
  id: 'memory-ticker',
  async setup(ctx) {
    const server = createServer(ctx);
    const rpc = await registerRpc(server);
    const mcp = await registerMcp(server);

    return async () => {
      server.watchers.close();
      await Promise.allSettled([mcp.dispose(), rpc.dispose()]);
    };
  },
});
