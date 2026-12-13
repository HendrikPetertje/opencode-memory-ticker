import type { Graph, Scope } from '../shared/graph.ts';
import { parseGraphReply, parseMutateReply } from '../shared/graph.ts';
import type { Op } from '../shared/ops.ts';
import { errorText } from '../shared/values.ts';
import { MemoryDialog } from './components/MemoryDialog.tsx';
import type { Prompt } from './memory-actions.ts';
import type { State } from './state.ts';

/** Loads one memory and shows the browse and edit dialog on it, with `start` selected. Every change reopens it. */
export async function openMemory(app: State, scope: Scope, title: string, icon: string, start = 0): Promise<void> {
  const { context, rpc, directory, toast, refresh } = app;
  const reopen = (at: number) => void openMemory(app, scope, title, icon, at);

  let graph: Graph | undefined;
  try {
    const reply = parseGraphReply(await rpc().graph({ scope, directory: directory() }));
    graph = reply.exists ? reply.graph : undefined;
  } catch (error) {
    toast(errorText(error));
    return;
  }

  /** Applies one change on the server, reports problems, and reopens the dialog on `at`. */
  const change = async (at: number, op: Op) => {
    try {
      const reply = parseMutateReply(await rpc().mutate({ scope, directory: directory(), op }));
      if (!reply.ok) toast(reply.error ?? 'Nothing changed.');
      void refresh();
    } catch (error) {
      toast(errorText(error));
    }
    reopen(at);
  };
  const ask = (prompt: Prompt) => context.ui.dialog.prompt(prompt).then((value) => value?.trim() || undefined);

  context.ui.dialog.show(() => (
    <MemoryDialog
      app={app}
      scope={scope}
      title={title}
      icon={icon}
      graph={graph}
      start={start}
      change={change}
      reopen={reopen}
      ask={ask}
    />
  ));
  context.ui.dialog.set({ size: 'xlarge', centered: true });
}
