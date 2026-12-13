import { Plugin } from '@opencode/plugin/gui';

/** The plugin's declarations, apart from the setup, so the files in src/gui can type `ctx` from them. */
export const declarations = Plugin.define({});
export type Ctx = Parameters<Plugin.Setup<typeof declarations>>[0];
