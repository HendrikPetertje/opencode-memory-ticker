import type { Plugin } from '@opencode/plugin';

export type Ctx = Plugin.Context;

/** What the windows send. The RPC schemas are loose objects, so every field is checked where it is used. */
export interface WindowInput {
  directory?: string;
  scope?: string;
  op?: unknown;
}
