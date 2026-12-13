import { formatRelation, type Op, parseRelation } from '../shared/ops.ts';
import { RELATION_ERROR, RELATION_HINT, type Row, targetOf } from '../shared/rows.ts';
import type { State } from './state.ts';

export interface Prompt {
  title: string;
  description?: string;
  placeholder?: string;
  value?: string;
}

/** What the dialog's actions need from the dialog: its rows, the selection, and how to ask and apply. */
export interface ActionDeps {
  app: State;
  rows: () => Row[];
  selected: () => number;
  current: () => Row | undefined;
  /** Applies one change on the server, shows problems, and selects `at` afterwards. */
  mutate: (op: Op, at: number) => Promise<void>;
  /** Runs a sub-dialog (prompt, confirm): the dialog's keys are ignored while it is open. */
  sub: <T>(work: () => Promise<T>) => Promise<T>;
  ask: (prompt: Prompt) => Promise<string | undefined>;
}

/** The edit actions of the browse dialog: delete, edit, add. */
export function createMemoryActions({ app, rows, selected, current, mutate, sub, ask }: ActionDeps) {
  const { ctx, toast } = app;

  const remove = async () => {
    const row = current();
    const target = targetOf(row);
    if (!target || row?.kind === 'relations') return;
    if (row?.kind === 'entity') {
      const ok = await sub(() =>
        ctx.dialogs.confirm({
          title: `Delete ${row.entity.name}?`,
          description: `Removes the entity, its ${row.entity.observations.length} observations and its relations.`,
          confirm: 'Delete',
          cancel: 'Cancel',
          danger: true,
        }),
      );
      if (!ok) return;
    }
    await mutate({ type: 'remove', target }, selected());
  };

  const edit = async () => {
    const row = current();
    const at = selected();
    const target = targetOf(row);
    if (!target) return;
    if (row?.kind === 'observation') {
      const value = await ask({ title: `Edit observation of ${row.entity.name}`, value: row.text });
      if (value) await mutate({ type: 'edit', target, value }, at);
    } else if (row?.kind === 'entity') {
      const value = await ask({
        title: 'Rename entity',
        description: 'Its relations follow the new name.',
        value: row.entity.name,
      });
      if (value) await mutate({ type: 'edit', target, value }, at);
    } else if (row?.kind === 'relation') {
      const value = await ask({
        title: 'Edit relation',
        description: RELATION_HINT,
        value: formatRelation({ ...row.relation, relationType: row.relation.type }),
      });
      const relation = value ? parseRelation(value) : undefined;
      if (value && !relation) toast(RELATION_ERROR);
      if (relation) await mutate({ type: 'edit', target, value: relation }, at);
    }
  };

  const addNewEntity = async () => {
    const name = await ask({ title: 'New entity', placeholder: 'name' });
    if (!name) return;
    const type = await ask({ title: `Type of ${name}`, placeholder: 'person, project, tool, …' });
    if (!type) return;
    const index = rows().findIndex((r) => r.kind === 'relations');
    await mutate({ type: 'addEntity', name, entityType: type }, index === -1 ? rows().length : index);
  };

  /** On an entity or observation: a new observation. On relations: a new relation. Elsewhere: a new entity. */
  const add = async () => {
    const row = current();
    if (row?.kind === 'entity' || row?.kind === 'observation') {
      const value = await ask({ title: `New observation for ${row.entity.name}` });
      const end =
        rows().findIndex((r) => r.kind === 'entity' && r.entity === row.entity) + row.entity.observations.length + 1;
      if (value) await mutate({ type: 'addObservation', name: row.entity.name, text: value }, end);
    } else if (row?.kind === 'relations' || row?.kind === 'relation') {
      const value = await ask({
        title: 'New relation',
        description: RELATION_HINT,
        placeholder: 'peter --develops--> opencode',
      });
      const relation = value ? parseRelation(value) : undefined;
      if (value && !relation) toast(RELATION_ERROR);
      if (relation) await mutate({ type: 'addRelation', relation }, rows().length);
    } else await addNewEntity();
  };

  return { remove, edit, add, addNewEntity };
}
