import { usePlugin } from '@opencode/plugin/tui';
import { type ScrollBoxRenderable, TextAttributes } from '@opentui/core';
import { useTerminalDimensions } from '@opentui/solid';
import { createSignal } from 'solid-js';
import type { Graph, Scope } from '../../shared/graph.ts';
import type { Op } from '../../shared/ops.ts';
import { DOUBLE_TAP_MS, rowsOf } from '../../shared/rows.ts';
import { createMemoryActions, type Prompt } from '../memory-actions.ts';
import type { State } from '../state.ts';
import { ACCENT, DIALOG_CHROME, MODAL_MARGIN, MODAL_MIN, palette } from '../theme.ts';
import { RowView } from './RowView.tsx';

/** The scrollable list of one memory with vim motions and the edit keys. */
export const MemoryDialog = (props: {
  app: State;
  scope: Scope;
  title: string;
  icon: string;
  graph: Graph | undefined;
  start: number;
  change: (at: number, op: Op) => Promise<void>;
  reopen: (at: number) => void;
  ask: (prompt: Prompt) => Promise<string | undefined>;
}) => {
  const { graph, scope } = props;
  const ctx = usePlugin();
  const pal = () => palette(ctx.theme);
  const dims = useTerminalDimensions();
  // Shrink to keep MODAL_MARGIN rows free above and below the dialog's background.
  const height = () => Math.max(MODAL_MIN, Math.min(26, dims().height - 2 * MODAL_MARGIN - DIALOG_CHROME));
  const rows = rowsOf(graph);
  const obsCount = graph?.entities.reduce((n, e) => n + e.observations.length, 0) ?? 0;
  const [selected, setSelected] = createSignal(Math.max(0, Math.min(props.start, rows.length - 1)));
  let scroll: ScrollBoxRenderable | undefined;
  let pendingD = 0;
  let pendingG = 0;

  const move = (delta: number) => {
    const next = Math.max(0, Math.min(rows.length - 1, selected() + delta));
    setSelected(next);
    scroll?.scrollTo(Math.max(0, next - Math.floor(height() / 3)));
  };
  queueMicrotask(() => move(0));
  const current = () => rows[selected()];
  const { remove, edit, add, addNewEntity } = createMemoryActions({
    app: props.app,
    rows,
    selected,
    current,
    change: props.change,
    reopen: props.reopen,
    ask: props.ask,
  });

  // Vim motions; the scrollbox stays unfocused so only these keys move it (the wheel still scrolls).
  ctx.keymap.layer(() => ({
    mode: 'global',
    priority: 10,
    commands: [
      { bind: 'j', run: () => move(1) },
      { bind: 'k', run: () => move(-1) },
      { bind: 'down', run: () => move(1) },
      { bind: 'up', run: () => move(-1) },
      { bind: 'ctrl+d', run: () => move(10) },
      { bind: 'ctrl+u', run: () => move(-10) },
      { bind: 'pagedown', run: () => move(10) },
      { bind: 'pageup', run: () => move(-10) },
      {
        bind: 'g',
        run: () => {
          const now = Date.now();
          if (now - pendingG < DOUBLE_TAP_MS) {
            pendingG = 0;
            move(-100000);
          } else pendingG = now;
        },
      },
      { bind: 'shift+g', run: () => move(100000) },
      { bind: 'home', run: () => move(-100000) },
      { bind: 'end', run: () => move(100000) },
      {
        bind: 'd',
        run: () => {
          const now = Date.now();
          if (now - pendingD < DOUBLE_TAP_MS) {
            pendingD = 0;
            void remove();
          } else pendingD = now;
        },
      },
      { bind: 'e', run: () => void edit() },
      { bind: 'a', run: () => void add() },
      { bind: 'shift+a', run: () => void addNewEntity() },
    ],
  }));

  const marked = (index: number) => (index === selected() ? ACCENT.surface : undefined);
  return (
    <box flexDirection="column" paddingLeft={2} paddingRight={2} height={height()}>
      <box flexDirection="row" flexShrink={0} gap={1}>
        <text fg={pal()[scope]} attributes={TextAttributes.BOLD}>{`${props.icon} ${props.title} memory`}</text>
        <text fg={pal().muted}>
          {graph
            ? `${graph.entities.length} entities · ${obsCount} observations · ${graph.relations.length} relations`
            : 'no memory file'}
        </text>
      </box>
      <box height={1} flexShrink={0} border={['top']} borderColor={pal().muted} />
      <scrollbox ref={(el: ScrollBoxRenderable) => (scroll = el)} flexGrow={1} flexBasis={0} minHeight={0}>
        {rows.map((row, index) => (
          <RowView
            row={row}
            index={index}
            scope={scope}
            pal={pal()}
            background={marked(index)}
            select={() => setSelected(index)}
          />
        ))}
        {!graph && <text fg={pal().muted}>No memory file found.</text>}
        {graph && graph.entities.length === 0 && <text fg={pal().muted}>Empty. Press shift+a to add an entity.</text>}
      </scrollbox>
      <text fg={pal().muted} flexShrink={0} wrapMode="word">
        {'esc close · ↑/↓ move · PgUp/PgDn page · Home/End · e edit · a add · A new entity · dd delete'}
      </text>
    </box>
  );
};
