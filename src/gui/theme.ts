/** The Rosé Pine names of the old dialog, as the desktop's semantic color tokens. */
export const TONE = {
  love: 'status-danger',
  gold: 'status-warning',
  foam: 'status-success',
  iris: 'status-info',
  muted: 'text-weak',
} as const satisfies Record<string, SemanticToken>;
