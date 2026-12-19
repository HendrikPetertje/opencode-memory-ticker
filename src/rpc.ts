import { Rpc } from '@opencode/plugin/rpc';

/** Lets the TUI part ask the server part which global .aim directory it configured. */
export const MemoryConfig = Rpc.define({
  id: 'memory-ticker',
  methods: {
    globalDir: {
      input: { type: 'object', additionalProperties: false },
      output: {
        type: 'object',
        properties: { path: { type: 'string' } },
        required: ['path'],
        additionalProperties: false,
      },
    },
    // Used by both windows: the desktop can't read the memory files itself, and the TUI goes through the server too.
    summary: { input: { type: 'object' }, output: { type: 'object' } },
    graph: { input: { type: 'object' }, output: { type: 'object' } },
    mutate: { input: { type: 'object' }, output: { type: 'object' } },
    configFile: { input: { type: 'object' }, output: { type: 'object' } },
  },
  events: { changed: { schema: { type: 'object' } } },
});
