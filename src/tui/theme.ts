import { RGBA } from '@opentui/core';

export type TuiColor = RGBA | string;

export const ICON = { globe: '\uF0AC', folder: '\uF07B', folderOpen: '\uF115' };
// Below this terminal width the footer widget shows icons only.
export const COMPACT_BELOW = 100;
export const MODAL_MARGIN = 2;
/** OpenCode's dialog adds one row of top padding around the plugin's content. */
export const DIALOG_CHROME = 1;
export const MODAL_MIN = 6;

// Accent colours are terminal palette slots, so Ghostty's theme supplies them
// and they follow its light/dark switch: 4 foam, 3 gold, 5 iris, 6 rose. The
// hex values (Peva Rose Pine) are only used when the palette is unknown.
// Text colours follow the OpenCode theme.
function ansi(index: number, fallback: string): TuiColor {
  // An older host's OpenTUI has no `fromIndex`.
  if (typeof RGBA?.fromIndex === 'function') {
    try {
      return RGBA.fromIndex(index, fallback);
    } catch {}
  }
  return fallback;
}

export const ACCENT = {
  global: ansi(4, '#9ccfd8'),
  project: ansi(3, '#f6c177'),
  entity: ansi(5, '#c4a7e7'),
  relation: ansi(6, '#ebbcba'),
  /** Background of the selected row. */
  surface: ansi(0, '#26233a'),
};

/** The accents plus the text colours of the OpenCode theme. */
export const palette = (theme: { text: { muted: TuiColor; base: TuiColor } }) => ({
  ...ACCENT,
  muted: theme.text.muted,
  text: theme.text.base,
});
