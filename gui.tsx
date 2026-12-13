/**
 * Memory desktop part: a global and a project memory button in the session header (and the titlebar on the start
 * screen), each opening a dialog to browse and edit that memory. The window has no filesystem access, so it reads and
 * edits through the RPC in src/rpc.ts. The parts live in src/gui; this file is only the entry the vite build bundles.
 */
import { Plugin } from '@opencode/plugin/gui';
import { setupApp } from './src/gui/app.tsx';
import { declarations } from './src/gui/declarations.ts';

export default Plugin.define({ ...declarations, setup: setupApp });
