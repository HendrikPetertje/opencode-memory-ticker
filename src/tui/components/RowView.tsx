import { TextAttributes } from '@opentui/core';
import type { Scope } from '../../shared/graph.ts';
import type { Row } from '../../shared/rows.ts';
import type { ACCENT, TuiColor } from '../theme.ts';

/** The look of the dialog: the accents plus the text colours of the OpenCode theme. */
export type Palette = typeof ACCENT & { muted: TuiColor; text: TuiColor };

/** One line of the browse dialog. */
export const RowView = (props: {
  row: Row;
  index: number;
  scope: Scope;
  pal: Palette;
  background: TuiColor | undefined;
  select: () => void;
}) => {
  const { row, pal } = props;
  if (row.kind === 'entity') {
    return (
      <box
        flexDirection="row"
        gap={1}
        flexShrink={0}
        marginTop={props.index === 0 ? 0 : 1}
        backgroundColor={props.background}
        onMouseUp={props.select}
      >
        <text fg={pal.entity} attributes={TextAttributes.BOLD}>{`◆ ${row.entity.name}`}</text>
        <text fg={pal.muted}>{`[${row.entity.type}]`}</text>
      </box>
    );
  }
  if (row.kind === 'observation') {
    return (
      <box
        flexDirection="row"
        paddingLeft={2}
        flexShrink={0}
        backgroundColor={props.background}
        onMouseUp={props.select}
      >
        <text fg={pal[props.scope]} flexShrink={0}>
          {'› '}
        </text>
        <text fg={pal.text}>{row.text}</text>
      </box>
    );
  }
  if (row.kind === 'relations') {
    return (
      <box flexShrink={0} marginTop={1} backgroundColor={props.background} onMouseUp={props.select}>
        <text fg={pal.relation} attributes={TextAttributes.BOLD}>
          {'⇄ Relations'}
        </text>
      </box>
    );
  }
  return (
    <box flexDirection="row" paddingLeft={2} flexShrink={0} backgroundColor={props.background} onMouseUp={props.select}>
      <text fg={pal.entity}>{row.relation.from}</text>
      <text fg={pal.muted}>{' ──'}</text>
      <text fg={pal.relation}>{` ${row.relation.type} `}</text>
      <text fg={pal.muted}>{'──▶ '}</text>
      <text fg={pal.entity}>{row.relation.to}</text>
    </box>
  );
};
