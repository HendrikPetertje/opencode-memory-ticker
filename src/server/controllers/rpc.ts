import { MemoryConfig } from '../../rpc.ts';
import { configFile } from '../../utils/config-file.ts';
import type { Server } from '../context.ts';
import type { WindowInput } from '../types.ts';

/**
 * Registers the RPC the TUI and the desktop window talk to. The TUI part does not receive plugin options, so it
 * asks for the global path here; the desktop window can't read the files, so it reads and edits through this too.
 */
export async function registerRpc({ ctx, memory, watchers }: Server) {
  // The RPC schemas are loose objects (src/rpc.ts), so each handler reads its input as the shape its window sends.
  const registration = await ctx.rpc.register(MemoryConfig, {
    globalDir: async () => memory.globalDir(),
    summary: async (input) => memory.summary(input as WindowInput),
    graph: async (input) => memory.graph(input as WindowInput),
    mutate: async (input) => memory.mutate(input as WindowInput),
    configFile: async () => ({ path: configFile() }),
  });
  watchers.onChange(() => void registration.events.emit('changed', {}));
  return registration;
}
