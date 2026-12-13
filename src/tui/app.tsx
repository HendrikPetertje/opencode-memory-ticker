import { Ticker } from './components/Ticker.tsx';
import { openMemory } from './open.tsx';
import { type Context, createState } from './state.ts';
import { ICON } from './theme.ts';

/** Builds the state, registers the footer widget and the commands. Returns the cleanup. */
export function setupApp(context: Context) {
  const state = createState(context);

  const openGlobal = () => void openMemory(state, 'global', 'Global', ICON.globe);
  const openProject = () => void openMemory(state, 'project', 'Project', ICON.folder);

  // `bind` is the default; override it in cli.json under keybinds by command id.
  context.keymap.layer(() => ({
    mode: 'global',
    commands: [
      {
        id: 'memory-ticker.project',
        title: 'Show project memory',
        group: 'Memory',
        bind: '<leader>k',
        palette: true,
        slash: { name: 'memory' },
        run: openProject,
      },
      {
        id: 'memory-ticker.global',
        title: 'Show global memory',
        group: 'Memory',
        bind: '<leader>shift+k',
        palette: true,
        slash: { name: 'memory-global' },
        run: openGlobal,
      },
    ],
    // Activates the bindings configured for these ids (cli.json overrides `bind`).
    bindings: ['memory-ticker.project', 'memory-ticker.global'],
  }));

  const stopHome = context.ui.slot({
    append: 'home.footer.status',
    render: () => <Ticker state={state} openGlobal={openGlobal} openProject={openProject} />,
  });
  // The prompt footer also appears under the big input on the home screen,
  // where home.footer already shows the widget, so only render it in sessions.
  const stopPrompt = context.ui.slot({
    append: 'prompt.footer.status',
    render: (input) =>
      context.ui.router.current()?.type === 'session' ? (
        <Ticker state={state} openGlobal={openGlobal} openProject={openProject} compact={input.mode === 'shell'} />
      ) : null,
  });

  return () => {
    state.dispose();
    stopHome?.();
    stopPrompt?.();
  };
}
