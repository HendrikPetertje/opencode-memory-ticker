/** Helpers for values that come from files and RPC replies: all `unknown` until checked. */

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `value[key]` when `value` is an object, else `undefined`. */
export const field = (value: unknown, key: string): unknown => (isRecord(value) ? value[key] : undefined);

/** The strings of an array, or none when `value` isn't an array. */
export const stringList = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

export const errorText = (error: unknown): string => (error instanceof Error ? error.message : String(error));
