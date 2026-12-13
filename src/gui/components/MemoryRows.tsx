import { createSignal, For, type JSX, Show } from 'solid-js';
import type { Scope } from '../../shared/graph.ts';
import type { Row } from '../../shared/rows.ts';
import type { Ctx } from '../declarations.ts';
import { COLOR, SELECTED } from '../theme.ts';

const muted = { color: COLOR.muted } as const;

/** The lines of the browse dialog, with edit and delete buttons that show on the selected or hovered line. */
export const MemoryRows = (props: {
  ui: Ctx['ui'];
  rows: () => Row[];
  scope: Scope;
  selected: () => number;
  select: (index: number) => void;
  edit: () => Promise<void>;
  remove: () => Promise<void>;
}) => {
  const { ui } = props;
  const accent = props.scope === 'global' ? COLOR.global : COLOR.project;
  const rowStyle = (index: number): JSX.CSSProperties => ({
    display: 'flex',
    gap: '8px',
    padding: '3px 4px',
    cursor: 'pointer',
    background: index === props.selected() ? SELECTED : 'none',
  });
  // The action column is always laid out (hidden when not selected or hovered), so rows never change height or width.
  const [hovered, setHovered] = createSignal(-1);
  const actions = (index: number) => (
    <span
      style={{
        'margin-left': 'auto',
        display: 'flex',
        gap: '2px',
        'flex-shrink': 0,
        width: '60px',
        'justify-content': 'flex-end',
        visibility: index === props.selected() || index === hovered() ? 'visible' : 'hidden',
      }}
    >
      <Show when={props.rows()[index]?.kind !== 'relations'}>
        <ui.Tooltip value="Edit" keys={['e']}>
          <ui.IconButton
            icon="edit"
            label="Edit"
            variant="ghost"
            size="small"
            onClick={() => {
              props.select(index);
              void props.edit();
            }}
          />
        </ui.Tooltip>
        <ui.Tooltip value="Delete" keys={['d', 'd']}>
          <ui.IconButton
            icon="trash"
            label="Delete"
            variant="ghost"
            size="small"
            onClick={() => {
              props.select(index);
              void props.remove();
            }}
          />
        </ui.Tooltip>
      </Show>
    </span>
  );
  const rowProps = (index: number) => ({
    'data-selected': index === props.selected(),
    onClick: () => props.select(index),
    onMouseEnter: () => setHovered(index),
    onMouseLeave: () => setHovered(-1),
  });

  return (
    <For each={props.rows()}>
      {(row, index) => {
        if (row.kind === 'entity') {
          return (
            <div {...rowProps(index())} style={{ ...rowStyle(index()), 'margin-top': index() === 0 ? '0' : '10px' }}>
              <b style={{ color: COLOR.entity }}>{`◆ ${row.entity.name}`}</b>
              <span style={muted}>{`[${row.entity.type}]`}</span>
              {actions(index())}
            </div>
          );
        }
        if (row.kind === 'observation') {
          return (
            <div {...rowProps(index())} style={{ ...rowStyle(index()), 'padding-left': '20px' }}>
              <span style={{ color: accent, 'flex-shrink': 0 }}>›</span>
              <span style={{ 'white-space': 'pre-wrap', 'word-break': 'break-word' }}>{row.text}</span>
              {actions(index())}
            </div>
          );
        }
        if (row.kind === 'relations') {
          return (
            <div {...rowProps(index())} style={{ ...rowStyle(index()), 'margin-top': '10px' }}>
              <b style={{ color: COLOR.relation }}>⇄ Relations</b>
            </div>
          );
        }
        return (
          <div {...rowProps(index())} style={{ ...rowStyle(index()), 'padding-left': '20px' }}>
            <span style={{ color: COLOR.entity }}>{row.relation.from}</span>
            <span style={muted}>──</span>
            <span style={{ color: COLOR.relation }}>{row.relation.type}</span>
            <span style={muted}>──▶</span>
            <span style={{ color: COLOR.entity }}>{row.relation.to}</span>
            {actions(index())}
          </div>
        );
      }}
    </For>
  );
};
