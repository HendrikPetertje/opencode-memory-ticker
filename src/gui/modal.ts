import ui from '@opencode/ui';
import { emptyGraph, type Graph, parseGraphReply, parseMutateReply, type Scope } from '../shared/graph.ts';
import { formatRelation, type Op, parseRelation } from '../shared/ops.ts';
import { RELATION_ERROR, RELATION_HINT, type Row, rowsOf, targetOf } from '../shared/rows.ts';
import { errorText } from '../shared/values.ts';
import { createConfigFile } from './config-file.ts';
import { baseName } from './projects.ts';
import { type App, RPC_ID, unwrap } from './state.ts';
import { TONE } from './theme.ts';

export const DIALOG_ID = 'memory';

/** The dialog that browses and edits one memory (global or the project's), the rows in a virtual list. */
export function createModal(app: App) {
  const Dialog = app.ctx.GetService('Dialog');
  const Menu = app.ctx.GetService('Menu');
  let scope: Scope = 'global';
  let graph: Graph | undefined;
  let exists = true;
  let tick = 0;
  /** The entity (or the Relations heading) the first visible row belongs to, while its own row is scrolled out. */
  let sticky: number | undefined;
  const touch = () => {
    tick++;
    app.redraw();
  };

  const rows = () => rowsOf(graph);
  const accent = (): SemanticToken => (scope === 'global' ? TONE.foam : TONE.gold);

  const load = async () => {
    try {
      const reply = parseGraphReply(
        unwrap(await app.rpc('graph', { scope, directory: app.directory() }), ['exists', 'graph']),
      );
      exists = reply.exists;
      graph = reply.graph;
      touch();
    } catch (error) {
      app.toast(errorText(error));
    }
  };
  const open = (next: Scope) => {
    scope = next;
    graph = undefined;
    exists = true;
    sticky = undefined;
    Dialog.Open(DIALOG_ID);
    touch();
    void load();
  };

  /** Host dialogs (prompt, confirm) may close this one: bring it back, as it was. */
  const over = async <T>(work: () => Promise<T>): Promise<T> => {
    try {
      return await work();
    } finally {
      if (!Dialog.IsOpen(DIALOG_ID)) Dialog.Open(DIALOG_ID);
    }
  };
  const configFile = createConfigFile(app.ctx, RPC_ID, over);
  const ask = async (title: string, options: { body?: string; initial?: string; placeholder?: string } = {}) =>
    (await over(() => Dialog.PromptAsync({ title, ...options })))?.trim() || undefined;

  /** Applies one change on the server and shows problems. */
  const mutate = async (op: Op) => {
    try {
      const reply = parseMutateReply(
        unwrap(await app.rpc('mutate', { scope, directory: app.directory(), op }), ['ok', 'graph']),
      );
      if (reply.graph) graph = reply.graph;
      sticky = undefined;
      if (!reply.ok) app.toast(reply.error ?? 'Nothing changed.');
      touch();
      void app.refresh(app.directory());
    } catch (error) {
      app.toast(errorText(error));
    }
  };

  const remove = async (row: Row) => {
    const target = targetOf(row);
    if (!target) return;
    if (row.kind === 'entity') {
      const ok = await over(() =>
        Dialog.ConfirmAsync({
          title: `Delete ${row.entity.name}?`,
          body: `Removes the entity, its ${row.entity.observations.length} observations and its relations.`,
          confirmLabel: 'Delete',
          destructive: true,
        }),
      );
      if (!ok) return;
    }
    await mutate({ type: 'remove', target });
  };
  const edit = async (row: Row) => {
    const target = targetOf(row);
    if (!target) return;
    if (row.kind === 'observation') {
      const value = await ask(`Edit observation of ${row.entity.name}`, { initial: row.text });
      if (value) await mutate({ type: 'edit', target, value });
    } else if (row.kind === 'entity') {
      const value = await ask('Rename entity', {
        body: 'Its relations follow the new name.',
        initial: row.entity.name,
      });
      if (value) await mutate({ type: 'edit', target, value });
    } else if (row.kind === 'relation') {
      const value = await ask('Edit relation', {
        body: RELATION_HINT,
        initial: formatRelation({ ...row.relation, relationType: row.relation.type }),
      });
      const relation = value ? parseRelation(value) : undefined;
      if (value && !relation) app.toast(RELATION_ERROR);
      if (relation) await mutate({ type: 'edit', target, value: relation });
    }
  };
  const addObservation = async (name: string) => {
    const text = await ask(`New observation for ${name}`);
    if (text) await mutate({ type: 'addObservation', name, text });
  };
  const addRelation = async () => {
    const value = await ask('New relation', { body: RELATION_HINT, placeholder: 'peter --develops--> opencode' });
    const relation = value ? parseRelation(value) : undefined;
    if (value && !relation) app.toast(RELATION_ERROR);
    if (relation) await mutate({ type: 'addRelation', relation });
  };
  const addEntity = async () => {
    const name = await ask('New entity', { placeholder: 'name' });
    if (!name) return;
    const entityType = await ask(`Type of ${name}`, { placeholder: 'person, project, tool, …' });
    if (entityType) await mutate({ type: 'addEntity', name, entityType });
  };

  const pickProject = async () => {
    const current = app.project();
    const picked = await Menu.OpenAsync({
      anchorKey: 'mem-project',
      side: 'bottom',
      align: 'end',
      items: app.recent().map((p) => ({
        id: p.directory,
        title: `${baseName(p.directory)}  ·  ${p.directory}`,
        checked: p.directory === current,
      })),
    });
    if (picked) {
      app.setProject(picked);
      void load();
    }
  };

  const isHeader = (row: Row | undefined) => row?.kind === 'entity' || row?.kind === 'relations';
  /** The header row at or above `first`, when `first` is not itself that header. */
  const stickyFor = (all: Row[], first: number): number | undefined => {
    for (let i = Math.min(first, all.length - 1); i >= 0; i--) {
      if (isHeader(all[i])) return i === first ? undefined : i;
    }
    return undefined;
  };

  const rowNode = (all: Row[], index: number, pinned = false): UiNode => {
    const row = all[index];
    const id = `${pinned ? 'sticky' : 'row'}-${index}`;
    const button = (name: string, icon: IconName, label: string, run: () => void) =>
      ui.iconButton({
        key: `mem-${id}-${name}`,
        icon,
        label,
        help: label,
        variant: 'ghost',
        w: 32,
        h: 32,
        onPress: run,
      });
    const actions =
      row.kind === 'entity'
        ? [
            button('add', 'plus', 'Add observation', () => void addObservation(row.entity.name)),
            button('edit', 'edit', 'Rename', () => void edit(row)),
            button('remove', 'trash', 'Delete', () => void remove(row)),
          ]
        : row.kind === 'relations'
          ? [button('add', 'plus', 'Add relation', () => void addRelation())]
          : [
              button('edit', 'edit', 'Edit', () => void edit(row)),
              button('remove', 'trash', 'Delete', () => void remove(row)),
            ];
    const content =
      row.kind === 'entity'
        ? [
            ui.text(`◆ ${row.entity.name}`, { weight: 'bold', color: TONE.iris }),
            ui.text(`[${row.entity.type}]`, { color: TONE.muted }),
          ]
        : row.kind === 'observation'
          ? [ui.text('›', { color: accent() }), ui.text(row.text, { wrap: true, grow: 1, shrink: true, minW: 0 })]
          : row.kind === 'relations'
            ? [ui.text('⇄ Relations', { weight: 'bold', color: TONE.love })]
            : [
                ui.text(row.relation.from, { color: TONE.iris }),
                ui.text('──', { color: TONE.muted }),
                ui.text(row.relation.type, { color: TONE.love }),
                ui.text('──▶', { color: TONE.muted }),
                ui.text(row.relation.to, { color: TONE.iris }),
              ];
    return ui.frame(
      {
        direction: 'row',
        key: `mem-${id}`,
        pl: row.kind === 'observation' || row.kind === 'relation' ? 24 : 8,
        pr: 8,
        py: 10,
        gap: 6,
        align: 'center',
        hover: 'surface-hover',
        hoverGroup: true,
        fill: row.kind === 'entity' || row.kind === 'relations' ? 'surface-1' : undefined,
        border: 'border-weak',
        borderSides: [pinned ? 0 : index === 0 ? 0 : 1, 0, pinned ? 1 : 0, 0],
      },
      [
        ui.frame(
          { direction: 'row', grow: 1, shrink: true, minW: 0, gap: 6, align: 'start', wrap: row.kind === 'relation' },
          content,
        ),
        ui.frame({ direction: 'row', gap: 4, align: 'center', revealOnHover: true }, actions),
      ],
    );
  };

  const render = (view: View) => {
    app.ensure(app.directory());
    return view.Memo('memory', `${app.version()}:${tick}:${scope}:${app.project()}`, () => {
      const all = rows();
      const loaded = graph ?? emptyGraph();
      const observations = loaded.entities.reduce((n, e) => n + e.observations.length, 0);
      const description =
        exists && graph
          ? `${loaded.entities.length} entities · ${observations} observations · ${loaded.relations.length} relations`
          : 'no memory file';
      const empty = !exists
        ? 'No memory file found.'
        : graph && loaded.entities.length === 0
          ? 'Empty. Use Add entity below.'
          : undefined;
      const directory = app.project();
      const picker = scope === 'project' && !app.routed();
      return ui.col({ w: 'full', h: 'full', minH: 0 }, [
        ui.col({ px: 8, pt: 6, pb: 8, gap: 2 }, [
          ui.text(scope === 'global' ? 'Global memory' : 'Project memory', { weight: 'bold', size: 18 }),
          ui.text(description, { color: TONE.muted, size: 12, wrap: true }),
        ]),
        ...(picker
          ? [
              ui.col({ px: 8, pb: 8 }, [
                ui.frame(
                  {
                    direction: 'row',
                    key: 'mem-project',
                    px: 8,
                    py: 6,
                    gap: 8,
                    align: 'center',
                    border: 'border-weak',
                    radius: 6,
                    hover: 'surface-hover',
                    onPress: directory ? () => void pickProject() : undefined,
                  },
                  [
                    ui.col({ grow: 1, shrink: true, minW: 0 }, [
                      ui.text('Project'),
                      ui.text(directory ?? 'No recent projects', {
                        color: TONE.muted,
                        size: 12,
                        wrap: true,
                        w: 'full',
                      }),
                    ]),
                    ui.text('›', { color: TONE.iris }),
                  ],
                ),
              ]),
            ]
          : []),
        ui.col({ grow: 1, minH: 0, px: 8, pb: 12 }, [
          ui.frame({ direction: 'col', grow: 1, minH: 0, border: 'border-weak', radius: 6, clip: true }, [
            empty
              ? ui.col({ px: 8, py: 8 }, [ui.text(empty, { color: TONE.muted })])
              : ui.virtualList({
                  grow: 1,
                  minH: 0,
                  count: all.length,
                  estimatedRowHeight: 30,
                  version: `${tick}`,
                  rowKey: (i) => `row-${i}`,
                  renderRow: (i) => rowNode(all, i),
                  onVisibleRows: (event) => {
                    const next = stickyFor(all, event.first ?? 0);
                    if (next === sticky) return;
                    sticky = next;
                    app.redraw();
                  },
                }),
            ...(sticky !== undefined && all[sticky]
              ? [ui.col({ pin: { top: 0, left: 0, right: 0 } }, [rowNode(all, sticky, true)])]
              : []),
          ]),
        ]),
        ui.frame(
          { direction: 'row', px: 8, py: 6, gap: 4, align: 'center', border: 'border-weak', borderSides: [1, 0, 0, 0] },
          [
            ui.button({
              key: 'mem-config',
              icon: 'edit',
              text: 'opencode.jsonc',
              size: 'small',
              variant: 'ghost',
              help: 'Open opencode.jsonc, where the plugin options are',
              onPress: () => void configFile.open(app.routed()),
            }),
            ui.spacer({ grow: 1 }),
            ui.button({
              key: 'mem-add-relation',
              text: 'Add relation',
              size: 'small',
              variant: 'ghost',
              onPress: () => void addRelation(),
            }),
            ui.button({
              key: 'mem-add-entity',
              text: 'Add entity',
              size: 'small',
              variant: 'ghost',
              onPress: () => void addEntity(),
            }),
          ],
        ),
      ]);
    });
  };

  return { open, render };
}
