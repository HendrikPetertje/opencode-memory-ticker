import { resolveGlobalDir } from './config.ts';
import { createWatchers } from './repositories/watchers.ts';
import { createMemory } from './services/memory.ts';
import type { Ctx } from './types.ts';

/** Everything the controllers share, built once in `setup`. */
export function createServer(ctx: Ctx) {
  const globalDir = resolveGlobalDir(ctx.options);
  const watchers = createWatchers(globalDir);
  return { ctx, globalDir, watchers, memory: createMemory(globalDir, watchers.watchFor) };
}

export type Server = ReturnType<typeof createServer>;
