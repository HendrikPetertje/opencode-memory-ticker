import ui from '@opencode/ui';
import { formatCounts } from '../shared/graph.ts';
import { field } from '../shared/values.ts';
import { createModal, DIALOG_ID } from './modal.ts';
import { createState } from './state.ts';

const fmt = (counts: Parameters<typeof formatCounts>[0]) => formatCounts(counts, 'none');

/** Registers the dialog, the header buttons, the start-screen titlebar buttons and the commands. */
export function setupApp(ctx: WindowContext) {
  const app = createState(ctx);
  const Sessions = ctx.GetService('Sessions');
  const modal = createModal(app);

  ctx.AddDialog({ id: DIALOG_ID, size: 'x-large', render: modal.render });

  // In a session: two buttons in the header, next to the context and details buttons.
  ctx.AddSlot({
    id: 'header',
    at: 'session.header',
    order: -8,
    render: (view, props) => {
      app.ensure(props.directory);
      return view.Memo('header', `${app.version()}:${props.sessionId}`, () => {
        const summary = app.summary(props.directory);
        return ui.row({ gap: 0, align: 'center' }, [
          ui.iconButton({
            key: 'mem-global',
            icon: 'globe',
            label: 'Global memory',
            help: `Global memory · ${fmt(summary?.global)}`,
            variant: 'ghost',
            onPress: () => modal.open('global'),
          }),
          ui.iconButton({
            key: 'mem-project-btn',
            icon: summary?.hasProject ? 'folder' : 'folder-add-left',
            label: 'Project memory',
            help: `Project memory · ${summary?.hasProject ? fmt(summary.project) : 'no .aim folder'}`,
            variant: 'ghost',
            onPress: () => modal.open('project'),
          }),
        ]);
      });
    },
  });

  // On the start screen, where there is no session: the project memory is the picked project's.
  // The `iconOnly` option: the start screen's top bar shows only the icons (the text moves into the tooltip).
  const iconOnly = ctx.options.iconOnly === true;
  ctx.AddSlot({
    id: 'home',
    at: 'titlebar.end',
    render: (view, props) => {
      if (props.sessionId || Sessions.Routed()) return null;
      const directory = app.directory();
      app.ensure(directory);
      return view.Memo('home', `${app.version()}:${directory}`, () => {
        const summary = app.summary(directory);
        const button = (
          key: string,
          icon: 'globe' | 'folder',
          label: string,
          short: string,
          count: string,
          scope: 'global' | 'project',
        ) => {
          const common = { key, icon, size: 'small', variant: 'ghost', onPress: () => modal.open(scope) } as const;
          return iconOnly
            ? ui.iconButton({ ...common, label, help: `${label} · ${count}` })
            : ui.button({ ...common, text: `${short} ${count}` });
        };
        return ui.row({ gap: 4, align: 'center' }, [
          button('mem-home-global', 'globe', 'Global memory', 'Memory', fmt(summary?.global), 'global'),
          ...(summary?.hasProject
            ? [button('mem-home-project', 'folder', 'Project memory', 'Project', fmt(summary.project), 'project')]
            : []),
        ]);
      });
    },
  });

  // Key chords from the `projectKeybind` / `globalKeybind` options; the TUI's `<leader>` forms have no desktop equivalent.
  const chord = (name: string) => {
    const value = field(ctx.options, name);
    return typeof value === 'string' && !value.includes('<leader>') && value !== 'none' ? value : undefined;
  };
  ctx.AddCommand({
    id: 'project',
    title: 'Show project memory',
    group: 'Memory',
    slash: { name: 'memory' },
    bind: chord('projectKeybind'),
    run: () => modal.open('project'),
  });
  ctx.AddCommand({
    id: 'global',
    title: 'Show global memory',
    group: 'Memory',
    slash: { name: 'memory-global' },
    bind: chord('globalKeybind'),
    run: () => modal.open('global'),
  });
}
