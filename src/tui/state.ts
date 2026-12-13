import type { Plugin } from '@opencode/plugin/tui';
import { MemoryConfig } from '../rpc.ts';
import { formatCounts, parseSummary } from '../shared/graph.ts';

export type Context = Plugin.Context;

const POLL_MS = 30_000;

/** The footer counts, the RPC glue and the server's `changed` events. `dispose` stops the poll and the subscription. */
export function createState(context: Context) {
  const [store, update] = context.storage.memory('memory-ticker', { initial: { g: '…', p: '…' } });
  const rpc = () => context.client.rpc(MemoryConfig);
  const directory = () => context.location?.directory ?? context.data.location.default()?.directory;

  const toast = (message: string) => context.ui.toast.show({ variant: 'error', title: 'Memory', message });

  const refresh = async () => {
    try {
      const summary = parseSummary(await rpc().summary({ directory: directory() }));
      const g = formatCounts(summary.global, '');
      const p = summary.hasProject ? formatCounts(summary.project, '') : '';
      if (g !== store.g || p !== store.p) {
        update((draft) => {
          draft.g = g;
          draft.p = p;
        });
      }
    } catch {
      // The server registers its RPC a moment after the TUI starts; the next event or poll retries.
    }
  };

  let unsubscribe: (() => void) | undefined;
  try {
    unsubscribe = rpc().events.on('changed', () => void refresh());
  } catch {}
  // Catches stores created after startup and a server that restarted.
  const poll = setInterval(() => void refresh(), POLL_MS);
  void refresh();

  const dispose = () => {
    clearInterval(poll);
    unsubscribe?.();
  };
  return { context, store, rpc, directory, toast, refresh, dispose };
}

export type State = ReturnType<typeof createState>;
