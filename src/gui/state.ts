import type { MountedSession } from '@opencode/plugin/gui';
import { MemoryConfig } from '../rpc.ts';
import { parseSummary, type Summary } from '../shared/graph.ts';
import type { Ctx } from './declarations.ts';

/** A session as far as the state needs it: a mounted one has a directory, the others in the list only an ID. */
export type Session = MountedSession | undefined;

const POLL_MS = 5000;

/** The project folder for a window without a session (start screen, draft): from the route, else the latest session's. */
const decodeDir = (segment: string | undefined): string | undefined => {
  if (!segment) return undefined;
  try {
    const text = atob(decodeURIComponent(segment).replace(/-/g, '+').replace(/_/g, '/'));
    const decoded = new TextDecoder().decode(Uint8Array.from(text, (c) => c.charCodeAt(0)));
    return decoded.startsWith('/') ? decoded : undefined;
  } catch {
    return undefined;
  }
};

/** The summaries (counts) per session, the RPC glue and the poll. `dispose` stops the poll. */
export function createState(ctx: Ctx) {
  const [store, update] = ctx.storage.memory('memory-ticker', {
    initial: { summaries: {} as Record<string, Summary> },
  });
  const rpc = () => ctx.client.rpc(MemoryConfig);
  const key = (session: Session) => session?.id ?? 'home';
  const dirOf = (session: Session): string | undefined =>
    session?.directory ??
    decodeDir(ctx.router.path().split('?')[0]?.split('/').filter(Boolean)[0]) ??
    ctx.sessions.list()[0]?.location?.directory;

  const toast = (description: string) => ctx.toast.show({ variant: 'error', title: 'Memory', description });

  const refreshSummary = async (session: Session) => {
    try {
      const summary = parseSummary(await rpc().summary({ directory: dirOf(session) }));
      update((d) => void (d.summaries[key(session)] = summary));
    } catch {
      // The server registers its RPC a moment after start; the poll retries.
    }
  };
  const poll = setInterval(() => void refreshSummary(ctx.sessions.current()), POLL_MS);
  void refreshSummary(ctx.sessions.current());

  return { ctx, store, rpc, key, dirOf, toast, refreshSummary, dispose: () => clearInterval(poll) };
}

export type State = ReturnType<typeof createState>;
