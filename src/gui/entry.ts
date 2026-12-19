/**
 * Memory desktop part: a global and a project memory button in the session header (and the titlebar on the start
 * screen), each opening a dialog to browse and edit that memory. The window has no filesystem access, so it reads and
 * edits through the RPC in src/rpc.ts. `bun run build` bundles this file into gui/init.js, the entry named by
 * gui/plugin.toml.
 */
import plugin from '@opencode/plugin';
import { setupApp } from './app.ts';

declare const module: { exports: unknown };

module.exports = plugin.defineWindow(setupApp);
