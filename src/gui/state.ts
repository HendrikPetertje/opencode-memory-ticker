import { parseSummary, type Summary } from '../shared/graph.ts';
import { field } from '../shared/values.ts';
import { recentProjects } from './projects.ts';

/** The id of the server half's RPC (src/rpc.ts). */
export const RPC_ID = 'memory-ticker';
export type RpcMethod = 'summary' | 'graph' | 'mutate';

const POLL_SECONDS = 5;

/** The RPC wraps a reply or an event's payload; read the first of the places it may sit in that has one of `keys`. */
export const unwrap = (reply: unknown, keys: string[]): unknown =>
  [reply, field(reply, 'output'), field(reply, 'data'), field(reply, 'result')].find((candidate) =>
    keys.some((key) => field(candidate, key) !== undefined),
  ) ?? reply;

/** The summaries (counts) per project folder, the project the start screen works on, and the RPC glue. */
export function createState(ctx: WindowContext) {
  const Server = ctx.GetService('Server');
  const Sessions = ctx.GetService('Sessions');
  const Toast = ctx.GetService('Toast');
  const Store = ctx.GetService('Store');
  const changed = ctx.CreateSignal();
  const picked = Store.Value('project', '');
  const summaries: Record<string, Summary> = {};
  const requested = new Set<string>();

  const routed = () => Sessions.Routed() ?? undefined;
  const recent = () => recentProjects(Sessions.List());
  /** The last active project (the newest recent one), unless the user picked another while it was the last active. */
  const project = (): string | undefined => {
    const list = recent();
    const latest = list[0]?.directory;
    try {
      const saved: unknown = JSON.parse(picked.Get() || 'null');
      const choice = field(saved, 'choice');
      if (field(saved, 'latest') === latest && typeof choice === 'string' && list.some((p) => p.directory === choice))
        return choice;
    } catch {
      // An old or broken value: fall back to the last active project.
    }
    return latest;
  };
  /** The project on screen: the routed session's, else the picked one. */
  const directory = (): string | undefined => routed()?.directory ?? project();
  const key = (dir: string | undefined) => dir ?? 'home';

  const toast = (description: string) => void Toast.Show({ title: 'Memory', description, variant: 'error' });

  const rpc = async (method: RpcMethod, input: Record<string, unknown>) => {
    const reply = await Server.RpcAsync(RPC_ID, method, input);
    if (!reply.ok) throw new Error(reply.error ?? `HTTP ${reply.status}`);
    return reply.json;
  };
  const refresh = async (dir: string | undefined) => {
    try {
      summaries[key(dir)] = parseSummary(unwrap(await rpc('summary', { directory: dir }), ['global', 'hasProject']));
      changed.Fire();
    } catch {
      // The server registers its RPC a moment after start; the poll retries.
    }
  };
  /** Fetches what is on screen once, from a render. */
  const ensure = (dir: string | undefined) => {
    if (requested.has(key(dir))) return;
    requested.add(key(dir));
    task.spawn(() => refresh(dir));
  };
  const poll = () => {
    void refresh(directory());
    task.delay(POLL_SECONDS, poll);
  };
  task.delay(POLL_SECONDS, poll);
  Server.OnEvent(`rpc.${RPC_ID}.changed`).Connect(() => void refresh(directory()));
  Sessions.RoutedChanged.Connect(() => ensure(directory()));

  return {
    ctx,
    rpc,
    toast,
    refresh,
    ensure,
    summary: (dir: string | undefined) => summaries[key(dir)],
    version: () => changed.Version(),
    redraw: () => changed.Fire(),
    routed,
    recent,
    project,
    directory,
    setProject: (dir: string) => {
      picked.Set(JSON.stringify({ choice: dir, latest: recent()[0]?.directory }));
      changed.Fire();
      void refresh(dir);
    },
  };
}

export type App = ReturnType<typeof createState>;
