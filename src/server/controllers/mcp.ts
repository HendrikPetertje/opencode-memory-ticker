import type { Server } from '../context.ts';

// The path arrives as $1, so it never needs shell quoting. Falls back to pnpm when npx fails.
const SCRIPT =
  'npx -y mcp-knowledge-graph --memory-path "$1" || pnpm --pm-on-fail=ignore --reporter=silent dlx mcp-knowledge-graph --memory-path "$1"';

/** Registers the `memory` MCP server (mcp-knowledge-graph) with the global store as its memory path. */
export const registerMcp = ({ ctx, globalDir }: Server) =>
  ctx.mcp.transform((editor) => {
    editor.set('memory', {
      type: 'local',
      command: ['sh', '-c', SCRIPT, 'sh', globalDir],
    });
  });
