/**
 * Footer counter for the `memory` MCP knowledge graph (mcp-knowledge-graph): entities, observations and relations of
 * the global and project stores, and a scrollable dialog to browse and edit them. It never touches the files:
 * everything goes through the RPC in src/rpc.ts (shared with the desktop part). The logic is in src/tui.
 */
import { Plugin } from '@opencode/plugin/tui';
import { setupApp } from './src/tui/app.tsx';

export default Plugin.define({ id: 'memory-ticker.tui', setup: setupApp });
