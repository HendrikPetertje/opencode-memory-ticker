import { createEffect, createSignal, Show, on as track } from 'solid-js';
import { emptyGraph, type Graph, parseGraphReply, parseMutateReply, type Scope } from '../../shared/graph.ts';
import type { Op } from '../../shared/ops.ts';
import { rowsOf } from '../../shared/rows.ts';
import { errorText } from '../../shared/values.ts';
import type { Ctx } from '../declarations.ts';
import { createMemoryActions, type Prompt } from '../memory-actions.ts';
import type { Session, State } from '../state.ts';
import { COLOR, HEIGHT } from '../theme.ts';
import { installKeys } from './keys.ts';
import { MemoryRows } from './MemoryRows.tsx';

type MenuEntry = Parameters<Ctx['ui']['Menu']>[0]['items'][number];

/** The dialog that browses and edits one memory (global or the project's). */
export const Modal = (props: { app: State; scope: Scope; session: Session; close: () => void }) => {
  const { app } = props;
  const { ctx, rpc, dirOf, toast, refreshSummary } = app;
  const ui = ctx.ui;
  const [graph, setGraph] = createSignal<Graph | undefined>();
  const [exists, setExists] = createSignal(true);
  const [selected, setSelected] = createSignal(0);
  const rows = () => rowsOf(graph());
  const current = () => rows()[selected()];
  let body: HTMLDivElement | undefined;
  let subOpen = 0;
  const sub = async <T,>(work: () => Promise<T>): Promise<T> => {
    subOpen++;
    try {
      return await work();
    } finally {
      subOpen--;
    }
  };
  const title = props.scope === 'global' ? 'Global memory' : 'Project memory';
  const obsCount = () => graph()?.entities.reduce((n, e) => n + e.observations.length, 0) ?? 0;

  const load = async () => {
    try {
      const reply = parseGraphReply(await rpc().graph({ scope: props.scope, directory: dirOf(props.session) }));
      setExists(reply.exists);
      setGraph(reply.graph);
    } catch (error) {
      toast(errorText(error));
    }
  };
  void load();

  createEffect(
    track(selected, () =>
      queueMicrotask(() => body?.querySelector('[data-selected="true"]')?.scrollIntoView({ block: 'nearest' })),
    ),
  );
  const move = (delta: number) =>
    setSelected(Math.max(0, Math.min(Math.max(0, rows().length - 1), selected() + delta)));

  /** Applies one change on the server, shows problems, and selects `at` afterwards. */
  const mutate = async (op: Op, at: number) => {
    try {
      const reply = parseMutateReply(await rpc().mutate({ scope: props.scope, directory: dirOf(props.session), op }));
      if (reply.graph) setGraph(reply.graph);
      if (!reply.ok) toast(reply.error ?? 'Nothing changed.');
      setSelected(Math.max(0, Math.min(at, rows().length - 1)));
      void refreshSummary(props.session);
    } catch (error) {
      toast(errorText(error));
    }
  };
  const ask = (prompt: Prompt) => sub(() => ctx.dialogs.prompt(prompt)).then((value) => value?.trim() || undefined);

  const { remove, edit, add, addNewEntity } = createMemoryActions({ app, rows, selected, current, mutate, sub, ask });
  installKeys({ subOpen: () => subOpen > 0, move, remove, edit, add, addNewEntity });

  const items: MenuEntry[] = [
    { label: 'Close', keys: ['esc'], onSelect: () => props.close() },
    { label: 'Edit selected', keys: ['e'], onSelect: () => void edit() },
    { label: 'Add (observation, relation or entity)', keys: ['a'], onSelect: () => void add() },
    { label: 'Add entity', keys: ['A'], onSelect: () => void addNewEntity() },
    { label: 'Delete selected', keys: ['d', 'd'], onSelect: () => void remove() },
    { type: 'separator' },
    { label: 'Move down / up', keys: ['j', 'k'], disabled: true, onSelect: () => {} },
    { label: 'Top / bottom', keys: ['g', 'g', 'G'], disabled: true, onSelect: () => {} },
    { label: 'Page down / up', keys: ['PgDn', 'PgUp'], disabled: true, onSelect: () => {} },
  ];

  const description = () => {
    const loaded = graph() ?? emptyGraph();
    return exists() && graph()
      ? `${loaded.entities.length} entities · ${obsCount()} observations · ${loaded.relations.length} relations`
      : 'no memory file';
  };

  return (
    <ui.Dialog
      size="x-large"
      title={title}
      description={description()}
      footer={
        <div
          style={{
            display: 'flex',
            gap: '8px',
            'justify-content': 'flex-end',
            'align-items': 'center',
            width: '100%',
          }}
        >
          <ui.Button variant="ghost" size="normal" onClick={() => void addNewEntity()}>
            add entity (A)
          </ui.Button>
          <ui.Button variant="ghost" size="normal" onClick={() => void add()}>
            add (a)
          </ui.Button>
          <ui.Menu label="more" trigger="button" icon="menu" placement="top-end" items={items} />
        </div>
      }
    >
      <div ref={(el) => (body = el)} style={{ height: HEIGHT, 'overflow-y': 'auto', outline: 'none' }}>
        <MemoryRows
          ui={ui}
          rows={rows}
          scope={props.scope}
          selected={selected}
          select={setSelected}
          edit={edit}
          remove={remove}
        />
        <Show when={!exists()}>
          <div style={{ color: COLOR.muted }}>No memory file found.</div>
        </Show>
        <Show when={exists() && (graph()?.entities.length ?? 1) === 0}>
          <div style={{ color: COLOR.muted }}>Empty. Press A to add an entity.</div>
        </Show>
      </div>
    </ui.Dialog>
  );
};
