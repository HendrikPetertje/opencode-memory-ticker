import { Command, Slot, TitlebarItem } from '@opencode/plugin/gui';
import { createEffect, on as track } from 'solid-js';
import { formatCounts, type Scope } from '../shared/graph.ts';
import { field } from '../shared/values.ts';
import { Modal } from './components/Modal.tsx';
import type { Ctx } from './declarations.ts';
import { installLeader } from './leader.ts';
import { createState, type Session } from './state.ts';

const fmt = (counts: Parameters<typeof formatCounts>[0]) => formatCounts(counts, 'none');

/** Registers the header buttons, the titlebar items, the commands and the leader keys. Returns the cleanup. */
export function setupApp(ctx: Ctx) {
  const state = createState(ctx);
  const { store, key, refreshSummary } = state;

  const openModal = (scope: Scope, session: Session) => {
    ctx.dialogs.open((dialog) => <Modal app={state} scope={scope} session={session} close={dialog.close} />);
  };

  // In a session: two buttons in the header, next to the context and details buttons.
  ctx.add(Slot, {
    at: 'session.header',
    order: -8,
    render: (input) => {
      createEffect(
        track(
          () => input.session.id,
          () => void refreshSummary(input.session),
        ),
      );
      const summary = () => store.summaries[key(input.session)];
      return (
        <>
          <ctx.ui.Tooltip value={`Global memory · ${fmt(summary()?.global)}`}>
            <ctx.ui.IconButton
              icon="globe"
              label="Global memory"
              variant="ghost"
              onClick={() => openModal('global', input.session)}
            />
          </ctx.ui.Tooltip>
          <ctx.ui.Tooltip
            value={`Project memory · ${summary()?.hasProject ? fmt(summary()?.project) : 'no .aim folder'}`}
          >
            <ctx.ui.IconButton
              icon={summary()?.hasProject ? 'folder' : 'folder-add-left'}
              label="Project memory"
              variant="ghost"
              onClick={() => openModal('project', input.session)}
            />
          </ctx.ui.Tooltip>
        </>
      );
    },
  });

  // On the start screen, where there is no session.
  ctx.add(TitlebarItem, (): TitlebarItem | undefined => {
    if (ctx.sessions.current()) return undefined;
    return {
      id: 'global',
      label: `Memory ${fmt(store.summaries.home?.global)}`,
      icon: 'globe',
      run: () => openModal('global', undefined),
    };
  });
  ctx.add(TitlebarItem, (): TitlebarItem | undefined => {
    if (ctx.sessions.current() || !store.summaries.home?.hasProject) return undefined;
    return {
      id: 'project',
      label: `Project ${fmt(store.summaries.home?.project)}`,
      icon: 'folder',
      run: () => openModal('project', undefined),
    };
  });

  ctx.add(Command, () => ({
    id: 'project',
    title: 'Show project memory',
    group: 'Memory',
    slash: { name: 'memory' },
    run: () => openModal('project', ctx.sessions.current()),
  }));
  ctx.add(Command, () => ({
    id: 'global',
    title: 'Show global memory',
    group: 'Memory',
    slash: { name: 'memory-global' },
    run: () => openModal('global', ctx.sessions.current()),
  }));

  // The TUI's `<leader>k` and `<leader>shift+k` (options `projectKeybind` / `globalKeybind`, `leader` for the chord).
  const option = (name: string, fallback: string) => {
    const value = field(ctx.options, name);
    return typeof value === 'string' ? value : fallback;
  };
  const leader = field(ctx.options, 'leader');
  const offKeys = installLeader(typeof leader === 'string' ? leader : undefined, [
    { bind: option('projectKeybind', '<leader>k'), run: () => openModal('project', ctx.sessions.current()) },
    { bind: option('globalKeybind', '<leader>shift+k'), run: () => openModal('global', ctx.sessions.current()) },
  ]);

  return () => {
    state.dispose();
    offKeys();
  };
}
