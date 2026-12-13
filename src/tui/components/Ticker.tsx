import { usePlugin } from '@opencode/plugin/tui';
import type { BoxRenderable } from '@opentui/core';
import { useTerminalDimensions } from '@opentui/solid';
import { createSignal } from 'solid-js';
import type { State } from '../state.ts';
import { COMPACT_BELOW, ICON, palette } from '../theme.ts';

/** The footer widget: a globe and a folder with the counts of the global and the project memory. */
export const Ticker = (props: { state: State; openGlobal: () => void; openProject: () => void; compact?: boolean }) => {
  const { store } = props.state;
  const ctx = usePlugin();
  const dims = useTerminalDimensions();
  const pal = () => palette(ctx.theme);
  const hasProject = () => store.p !== '';
  const forced = () => props.compact === true || dims().width < COMPACT_BELOW;

  // Cells needed for the full widget (icon + " counts" per segment + gap) vs icons only.
  const label = (text: string) => text || 'None';
  const seg = (counts: string) => 1 + 1 + label(counts).length;
  const fullWidth = () => seg(store.g) + 2 + seg(store.p);
  // Nerd Font glyphs can render two cells wide, so leave slack for two icons plus a gap.
  const iconsWidth = 2 + 1 + 2;

  // The box may shrink below fullWidth like other footer items do. When the
  // host leaves it less room than it needs, fall back to icons only; when
  // the room comes back, the measured width grows again and counts return.
  const [laidOut, setLaidOut] = createSignal(Number.POSITIVE_INFINITY);
  let box: BoxRenderable | undefined;
  const squeezed = () => !forced() && laidOut() < fullWidth();
  const compact = () => forced() || squeezed();
  const counts = (text: string) => (compact() ? '' : ` ${label(text)}`);

  return (
    <box
      ref={(el: BoxRenderable) => (box = el)}
      onSizeChange={() => box && setLaidOut(box.width)}
      flexDirection="row"
      flexShrink={forced() ? 0 : 1}
      overflow={forced() ? 'visible' : 'hidden'}
      gap={compact() ? 1 : 2}
      width={forced() ? undefined : fullWidth()}
      minWidth={forced() ? undefined : iconsWidth}
    >
      <box flexDirection="row" flexShrink={0} onMouseUp={props.openGlobal}>
        <text fg={pal().global}>{ICON.globe}</text>
        <text fg={pal().muted}>{counts(store.g)}</text>
      </box>
      <box flexDirection="row" flexShrink={0} onMouseUp={props.openProject}>
        <text fg={pal().project}>{hasProject() ? ICON.folder : ICON.folderOpen}</text>
        <text fg={pal().muted}>{counts(store.p)}</text>
      </box>
    </box>
  );
};
